/**
 * Limitation de debit (§5 du code_skill).
 *
 * ⚠ Compteur en memoire du processus.
 *
 * Sur Vercel, chaque instance de fonction a sa propre memoire : avec N
 * instances chaudes, la limite reelle vaut N fois la limite configuree. Cela
 * reste tres au-dessus de rien — un script qui enumere les offres depuis une
 * seule machine est arrete — mais ce n'est pas une defense contre un attaquant
 * distribue.
 *
 * Le jour ou cela compte, une seule fonction change : `hit()`. La remplacer
 * par un `INCR` Redis avec expiration, ou par une table Postgres a fenetre
 * glissante, ne touche aucun appelant.
 */

export interface RateLimitRule {
  /** Nombre de requetes autorisees dans la fenetre. */
  limit: number
  /** Largeur de la fenetre, en secondes. */
  windowSeconds: number
}

export interface RateLimitVerdict {
  allowed: boolean
  limit: number
  remaining: number
  /** Date de remise a zero, en secondes epoch. */
  resetAt: number
  /** Secondes a attendre — seulement quand la requete est refusee. */
  retryAfter: number
}

/**
 * Baremes par famille de routes.
 *
 * `auth` est volontairement severe : c'est la seule surface ou une tentative
 * ratee coute quelque chose (un SMS OTP est facture, et un numero enumere est
 * une fuite). `submit` protege la correction des tests — sans plafond, un
 * candidat peut rejouer ses reponses jusqu'a passer.
 */
export const RULES = {
  auth: { limit: 5, windowSeconds: 60 },
  submit: { limit: 10, windowSeconds: 60 },
  write: { limit: 30, windowSeconds: 60 },
  read: { limit: 100, windowSeconds: 60 },
  /*
   * Les webhooks d'un fournisseur.
   *
   * Plafond haut, et ce n'est pas un relachement : ces routes **verifient une
   * signature avant de regarder le corps**, donc un flot non signe est rejete
   * en amont de la base de toute facon. Ce qui les distingue, c'est leur forme :
   * une classe de seize eleves qui entrent a 18 h produit seize evenements de
   * presence dans la meme minute, et plusieurs classes commencent au meme
   * creneau. Au barome `write`, la limitation de debit aurait mange la presence
   * — et un evenement de presence perdu, c'est un temps de cours faux chez le
   * parent, sans aucune trace de la cause.
   *
   * L'identite n'etant pas un jeton ici mais une adresse IP, tous les webhooks
   * d'un meme fournisseur partagent ce compteur. Le plafond est dimensionne
   * pour cela.
   */
  webhook: { limit: 300, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitRule>

export type RuleName = keyof typeof RULES

interface Window {
  count: number
  /** Fin de fenetre, en millisecondes epoch. */
  expiresAt: number
}

const windows = new Map<string, Window>()

/** Empeche la table de grossir indefiniment sur une instance longue duree. */
const MAX_TRACKED_KEYS = 10_000

function sweep(now: number): void {
  for (const [key, window] of windows) {
    if (window.expiresAt <= now) windows.delete(key)
  }
}

/**
 * Enregistre une requete et dit si elle passe.
 *
 * Fenetre fixe : simple, previsible, et son defaut connu (deux fois la limite
 * a cheval sur deux fenetres) est sans consequence aux ordres de grandeur
 * utilises ici.
 */
export function hit(
  identity: string,
  rule: RuleName,
  now: number = Date.now(),
): RateLimitVerdict {
  const { limit, windowSeconds } = RULES[rule]
  const key = `${rule}:${identity}`

  if (windows.size > MAX_TRACKED_KEYS) sweep(now)

  let window = windows.get(key)
  if (!window || window.expiresAt <= now) {
    window = { count: 0, expiresAt: now + windowSeconds * 1000 }
    windows.set(key, window)
  }

  window.count++

  const remaining = Math.max(0, limit - window.count)
  const resetAt = Math.ceil(window.expiresAt / 1000)

  return {
    allowed: window.count <= limit,
    limit,
    remaining,
    resetAt,
    retryAfter: Math.max(1, Math.ceil((window.expiresAt - now) / 1000)),
  }
}

/** Remet les compteurs a zero. Reserve aux tests. */
export function reset(): void {
  windows.clear()
}

/**
 * Le plafond partage de Cloudflare, tel que la plateforme le presente.
 *
 * On decrit la forme qu'on appelle plutot que d'importer un type du runtime :
 * le binding n'existe pas en test, et une interface locale permet de le
 * remplacer par un double.
 */
export interface PlafondPartage {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

/** Ce que le Worker recoit. Le binding est absent en local et en test. */
export interface PlafondEnv {
  PLAFOND_AUTH?: PlafondPartage
}

/**
 * Le verdict, compteur partage compris.
 *
 * =========================================================================
 * Pourquoi le compteur en memoire ne suffisait pas (06/11)
 * =========================================================================
 *
 * Le commentaire en tete de ce fichier raisonne sur Vercel. Ce code tourne
 * sur Cloudflare Workers depuis, et la difference compte : une instance
 * Vercel chaude sert des milliers de requetes, un isolate Workers est
 * nombreux et bref. `auth: 5/60s` comptait donc 5 tentatives **par
 * isolate**, et le plafond reel valait 5 x un nombre qu'on ne choisit pas.
 *
 * Ce que cela ouvrait : `/auth` declenche un SMS **facture** et une tentative
 * dit si un numero existe. C'est la seule famille de routes ou l'abus coute
 * de l'argent, et la seule qui recoive ici un compteur partage.
 *
 * --- Ce que ce plafond est, et ce qu'il n'est pas -----------------------
 *
 * Le binding de Cloudflare compte **par lieu**, pas globalement, et sa
 * documentation le dit permissif et eventuellement coherent — ce n'est pas
 * une comptabilite exacte. Pour la Guinee, dont le trafic se concentre sur
 * une poignee de points de presence, c'est tres au-dessus d'un compte par
 * isolate, et tres en-dessous d'un verrou global. Un Durable Object
 * donnerait l'exactitude, au prix d'un aller-retour vers un seul lieu sur
 * le chemin de la connexion — cher ici, ou la latence est deja le probleme.
 *
 * Les quatre autres familles restent comptees en memoire : elles protegent
 * des ressources, pas une facture, et Cloudflare arrete deja un flot brut en
 * amont du Worker.
 *
 * --- Le compteur local reste, pour les en-tetes ------------------------
 *
 * Le binding ne rend qu'un booleen. `X-RateLimit-Remaining` et
 * `X-RateLimit-Reset` viennent donc toujours du compteur local : ils sont
 * indicatifs, et ils l'etaient deja.
 */
export async function hitPartage(
  env: PlafondEnv | undefined,
  identity: string,
  rule: RuleName,
  now: number = Date.now(),
): Promise<RateLimitVerdict> {
  const local = hit(identity, rule, now)

  const plafond = rule === 'auth' ? env?.PLAFOND_AUTH : undefined
  if (!plafond || !local.allowed) return local

  const { success } = await plafond.limit({ key: `${rule}:${identity}` })
  if (success) return local

  return { ...local, allowed: false, remaining: 0 }
}

/**
 * Identite de l'appelant pour le comptage.
 *
 * Le jeton prime sur l'IP : derriere un operateur mobile guineen, des milliers
 * d'abonnes partagent une poignee d'adresses publiques (CGNAT). Compter par IP
 * seule ferait tomber une ville entiere sur la limite d'un seul utilisateur
 * bavard.
 */
export function identify(
  token: string | undefined,
  headers: { get(name: string): string | null | undefined },
): string {
  if (token) {
    // On ne garde jamais le jeton entier : une empreinte courte suffit a
    // compter, et ne reconstitue pas un identifiant de session.
    return `t:${fingerprint(token)}`
  }
  return `ip:${adresseDe(headers)}`
}

/**
 * L'adresse de l'appelant, telle que Cloudflare l'a vue (revue de sécurité,
 * 29/12). `cf-connecting-ip` est posé par Cloudflare et le client ne peut pas
 * le forger ; le premier élément de `x-forwarded-for`, si — il ne sert plus
 * qu'en local, où l'en-tête de Cloudflare n'existe pas.
 */
export function adresseDe(headers: { get(name: string): string | null | undefined }): string {
  const cloudflare = headers.get('cf-connecting-ip')?.trim()
  if (cloudflare) return cloudflare
  const forwarded = headers.get('x-forwarded-for') ?? ''
  return forwarded.split(',')[0]?.trim() || 'inconnu'
}

/** Empreinte non reversible et compacte (FNV-1a 32 bits). */
function fingerprint(value: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

/** Choisit le bareme applicable a une requete. */
export function ruleFor(method: string, path: string): RuleName {
  if (path.startsWith('/auth')) return 'auth'
  if (path.includes('/webhook')) return 'webhook'
  if (path.includes('/submit')) return 'submit'
  return method === 'GET' || method === 'HEAD' ? 'read' : 'write'
}
