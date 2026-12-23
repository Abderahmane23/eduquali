import { createHash } from 'node:crypto'

/**
 * Journal d'audit (§5 du code_skill, §51 du cahier des charges).
 *
 * Une plateforme qui delivre des certifications et manipule des pieces
 * d'identite doit pouvoir repondre a « qui a fait quoi, quand, depuis ou ».
 * Sans ce journal, une certification contestee est indefendable.
 *
 * Deux regles tiennent tout le fichier :
 *  1. On journalise la forme de la charge utile, jamais son contenu sensible.
 *     Les mots de passe, jetons et reponses de test sont remplaces avant
 *     toute ecriture — et avant meme le calcul de l'empreinte, sinon
 *     l'empreinte devient elle-meme un oracle.
 *  2. Une panne du journal ne fait jamais echouer la requete metier. Un audit
 *     qui casse la production finit desactive.
 */

/** Cles dont la valeur ne doit jamais atteindre le journal. */
const REDACTED_KEYS = [
  'password',
  'motdepasse',
  'mot_de_passe',
  // « Changer mon mot de passe » les nomme ainsi. Ajoutes le 15/12, AVANT
  // qu'un seul ait ete ecrit : la route datait de la veille.
  'actuel',
  'nouveau',
  // L'adresse de secours : elle peut changer le mot de passe.
  'adresse',
  'pin',
  'token',
  'access_token',
  'accessToken',
  'refresh_token',
  'refreshToken',
  'api_key',
  'apiKey',
  'authorization',
  'secret',
  'otp',
  'code',
  'answers', // les reponses d'un test : les journaliser, c'est publier le corrige
  'correct_key',
  'signature',
]

const REDACTED = '[redacted]'
const MAX_DEPTH = 6
const MAX_STRING = 512

const isRedacted = (key: string): boolean =>
  REDACTED_KEYS.some((k) => key.toLowerCase() === k.toLowerCase())

/**
 * Copie assainie d'une charge utile.
 *
 * Les valeurs sensibles disparaissent ; les chaines trop longues sont
 * tronquees pour qu'un client ne puisse pas faire grossir la table d'audit a
 * volonte.
 */
export function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value
  if (depth >= MAX_DEPTH) return '[profond]'

  if (typeof value === 'string') {
    return value.length > MAX_STRING
      ? `${value.slice(0, MAX_STRING)}…[${value.length} car.]`
      : value
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value

  if (Array.isArray(value)) {
    // Un tableau long n'apprend rien de plus : on garde la tete et la taille.
    const head = value.slice(0, 20).map((v) => sanitize(v, depth + 1))
    return value.length > 20 ? [...head, `…${value.length - 20} de plus`] : head
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(value as object)) {
      out[key] = isRedacted(key) ? REDACTED : sanitize(child, depth + 1)
    }
    return out
  }

  return '[non serialisable]'
}

/** Empreinte de la charge utile assainie — comparable, non reversible. */
export function digest(payload: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(payload ?? null))
    .digest('hex')
}

export interface AuditEntry {
  method: string
  path: string
  status: number
  /** Identifiant de l'appelant, quand il est connu. */
  userId?: string
  ip?: string
  userAgent?: string
  durationMs: number
  payload?: unknown
}

export interface AuditRow {
  method: string
  path: string
  status: number
  user_id: string | null
  ip: string | null
  user_agent: string | null
  duration_ms: number
  payload: unknown
  payload_sha256: string
  created_at: string
}

/** Transforme une requete observee en ligne prete a inserer. */
export function toRow(entry: AuditEntry): AuditRow {
  const payload = sanitize(entry.payload)
  return {
    method: entry.method,
    path: entry.path,
    status: entry.status,
    user_id: entry.userId ?? null,
    ip: entry.ip ?? null,
    // Un user-agent est declaratif et peut etre enorme : on le borne.
    user_agent: entry.userAgent ? entry.userAgent.slice(0, 256) : null,
    duration_ms: Math.round(entry.durationMs),
    payload,
    payload_sha256: digest(payload),
    created_at: new Date().toISOString(),
  }
}

/**
 * Les requetes qui ne meritent pas une ligne.
 *
 * `/health` est appele par les sondes toutes les minutes : le journaliser
 * noierait les evenements reels et ferait grossir la table pour rien.
 */
export function isAuditable(method: string, path: string): boolean {
  if (path === '/health') return false

  /*
   * La vue d'une video n'est pas une decision.
   *
   * Le client appelle `/courses/:id/view` a intervalles reguliers pendant la
   * lecture, et la plupart de ces appels ne comptent rien — ils disent « pas
   * encore trente secondes » ou « deja vue aujourd'hui ». Les journaliser
   * ferait une ligne d'audit toutes les trente secondes et par spectateur,
   * et un journal qui se remplit a ce rythme noie les lignes qui comptent.
   *
   * C'est le meme raisonnement que `/supervision/totaux` plus bas, pour la
   * meme raison : une trace qui se remplit a chaque coup d'oeil ne prouve
   * plus rien.
   *
   * Le j'aime et le partage, eux, restent journalises : ce sont des gestes,
   * ils sont rares, et ils nourrissent le classement — donc l'argent du lot
   * 6. Une contestation sur un paiement doit pouvoir se lire.
   */
  if (method === 'POST' && /^\/courses\/[^/]+\/view$/.test(path)) return false

  // Toute mutation, et les lectures de donnees personnelles.
  if (method !== 'GET' && method !== 'HEAD') return true
  /*
   * Les lectures qui portent des donnees personnelles.
   *
   * `/teachers` rend des fiches. `/operations` rend la file des retraits —
   * qui attend combien d'argent, et sur quel numero l'envoyer. C'est la
   * seule partie du produit qui rend un numero de telephone complet, et une
   * consultation doit y laisser la meme trace qu'une decision.
   */
  /*
   * La supervision rend des LISTES nominatives — des enfants, leurs
   * classes, leurs ecoles. C'est l'ecran ou l'on regarde des personnes, et
   * il faut pouvoir dire qui l'a fait.
   *
   * `/supervision/totaux` en est exclu : compter n'est pas consulter, un
   * ecran de supervision se rafraichit, et une trace qui se remplit a
   * chaque coup d'oeil noie celles qui comptent.
   */
  if (path === '/supervision/totaux') return false
  // Le tableau de bord de l'equipe (23/12) : des comptages, aucun nom, et un
  // ecran qu'on ouvre a chaque connexion. Meme raison que les totaux.
  if (path === '/operations/tableau') return false
  if (path.startsWith('/supervision')) return true

  return path.startsWith('/teachers') || path.startsWith('/operations')
}

type Insert = (row: AuditRow) => Promise<unknown>

/**
 * Ecrit une entree sans jamais faire echouer l'appelant.
 *
 * Le journal est une preuve, pas une dependance : si la base d'audit tombe,
 * la candidature part quand meme et l'incident part dans les logs.
 */
export async function writeEvent(
  insert: Insert,
  entry: AuditEntry,
): Promise<void> {
  try {
    await insert(toRow(entry))
  } catch (error) {
    console.error('[audit] ecriture impossible', error)
  }
}
