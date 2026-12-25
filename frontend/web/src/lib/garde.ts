/**
 * Les écrans déjà vus, gardés pour un réseau qui tombe (lot 1, 25/12).
 *
 * Chaque lecture réussie (GET) du serveur est gardée dans ce navigateur, pour
 * le compte connecté. Quand le réseau manque, ou traîne plus de douze
 * secondes, la dernière copie est rendue à sa place : l'écran s'affiche, et
 * le bandeau « Hors ligne » dit de quand elle date. Sans copie, rien ne
 * change : l'erreur d'avant, avec son « Réessayer ».
 *
 * --- Ce qui n'est jamais gardé ------------------------------------------
 *
 *   * une écriture (POST, PUT, PATCH, DELETE) : elle doit partir, ou échouer ;
 *   * l'authentification (`/auth/`) et les fichiers (`/storage/`) ;
 *   * une réponse de plus de 200 ko, ou qui n'est pas du JSON ;
 *   * rien pour un visiteur : il n'y a pas de compte à qui rattacher la copie.
 *
 * Un téléphone se prête : la déconnexion efface toutes les copies.
 *
 * --- Pourquoi au niveau de `fetch` --------------------------------------
 *
 * Le site lit par trois chemins (le serveur EduQuali, Supabase, l'ancien
 * client REST). Garder écran par écran aurait demandé de toucher les
 * soixante écrans ; ici, un seul module, passé aux trois.
 */

const PREFIXE = 'garde:'
const OCTETS_MAX = 200_000
const ENTREES_MAX = 80
/** Au-delà, une copie gardée vaut mieux qu'une roue qui tourne. */
const ATTENTE_MAX_MS = 12_000

let compte: string | null = null

/** Le compte connecté : les copies lui appartiennent. `null` : on ne garde rien. */
export function garderPourLeCompte(id: string | null): void {
  compte = id
}

function stockage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Efface toutes les copies : à la déconnexion. */
export function oublierLesEcrans(): void {
  const s = stockage()
  if (!s) return
  for (const cle of Object.keys(s)) if (cle.startsWith(PREFIXE)) s.removeItem(cle)
  signaler({ horsLigne: false, depuis: null })
}

/* --- L'état du réseau, pour le bandeau ----------------------------------- */

export interface EtatDuReseau {
  /** Vrai dès qu'une copie a été servie à la place du serveur. */
  horsLigne: boolean
  /** La date de la plus ancienne copie servie depuis la coupure. */
  depuis: number | null
}

let etat: EtatDuReseau = { horsLigne: false, depuis: null }
const ecoutes = new Set<(e: EtatDuReseau) => void>()

function signaler(suite: EtatDuReseau) {
  if (suite.horsLigne === etat.horsLigne && suite.depuis === etat.depuis) return
  etat = suite
  for (const f of ecoutes) f(etat)
}

export const etatDuReseau = (): EtatDuReseau => etat
export function ecouterLeReseau(f: (e: EtatDuReseau) => void): () => void {
  ecoutes.add(f)
  return () => ecoutes.delete(f)
}

/* --- Ce qui se garde ------------------------------------------------------ */

interface Copie {
  /** Quand elle a été reçue. */
  t: number
  s: number
  /** Les deux en-têtes qu'un lecteur peut lire : le type, et le total de PostgREST. */
  h: Record<string, string>
  b: string
}

const methode = (init?: RequestInit, req?: Request) => (init?.method ?? req?.method ?? 'GET').toUpperCase()

export function seGarde(url: string, verbe: string): boolean {
  return verbe === 'GET' && !/\/auth\/|\/storage\/|\/realtime\//.test(url)
}

const cleDe = (url: string) => `${PREFIXE}${compte}:${url}`

function lire(url: string): Copie | null {
  const s = stockage()
  if (!s || !compte) return null
  try {
    const brut = s.getItem(cleDe(url))
    return brut ? (JSON.parse(brut) as Copie) : null
  } catch {
    return null
  }
}

function ecrire(url: string, copie: Copie) {
  const s = stockage()
  if (!s || !compte) return
  const cles = Object.keys(s).filter((c) => c.startsWith(PREFIXE))
  // Au-delà de quatre-vingts écrans, les plus anciens s'en vont.
  if (cles.length >= ENTREES_MAX) {
    const datees = cles
      .map((c) => {
        try {
          return { c, t: (JSON.parse(s.getItem(c) ?? '{}') as Copie).t ?? 0 }
        } catch {
          return { c, t: 0 }
        }
      })
      .sort((a, b) => a.t - b.t)
    for (const { c } of datees.slice(0, cles.length - ENTREES_MAX + 1)) s.removeItem(c)
  }
  try {
    s.setItem(cleDe(url), JSON.stringify(copie))
  } catch {
    // Plein : on fait de la place une fois, puis on renonce.
    for (const c of cles.slice(0, 20)) s.removeItem(c)
    try {
      s.setItem(cleDe(url), JSON.stringify(copie))
    } catch {
      /* tant pis : l'écran marche, il ne sera simplement pas gardé */
    }
  }
}

function rendre(copie: Copie): Response {
  // Plus ancienne copie servie : c'est d'elle que le bandeau parle.
  signaler({ horsLigne: true, depuis: etat.depuis === null ? copie.t : Math.min(etat.depuis, copie.t) })
  return new Response(copie.b, { status: copie.s, headers: { ...copie.h, 'x-eduquali-garde': String(copie.t) } })
}

async function garder(url: string, reponse: Response): Promise<void> {
  if (!reponse.ok || !(reponse.headers.get('content-type') ?? '').includes('json')) return
  const texte = await reponse.clone().text()
  if (texte.length > OCTETS_MAX) return
  const h: Record<string, string> = {}
  for (const nom of ['content-type', 'content-range']) {
    const v = reponse.headers.get(nom)
    if (v) h[nom] = v
  }
  ecrire(url, { t: Date.now(), s: reponse.status, h, b: texte })
}

/**
 * `fetch`, qui garde les lectures réussies et les rend quand le réseau manque.
 *
 * Elle appelle le `fetch` du moment, et non une copie prise au chargement :
 * le banc d'essai le remplace après coup.
 */
export async function fetchGarde(entree: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const req = entree instanceof Request ? entree : undefined
  const url = req ? req.url : String(entree)
  const verbe = methode(init, req)
  if (!compte || !seGarde(url, verbe)) return globalThis.fetch(entree, init)

  const copie = lire(url)
  const reseau = globalThis.fetch(entree, init).then(async (reponse) => {
    await garder(url, reponse).catch(() => undefined)
    // Le serveur répond : le bandeau s'efface.
    if (etat.horsLigne) signaler({ horsLigne: false, depuis: null })
    return reponse
  })

  if (!copie) return reseau
  let minuterie: ReturnType<typeof setTimeout> | undefined
  const tropLong = new Promise<'trop-long'>((r) => {
    minuterie = setTimeout(() => r('trop-long'), ATTENTE_MAX_MS)
  })
  try {
    const premier = await Promise.race([reseau, tropLong])
    if (premier === 'trop-long') {
      // La vraie réponse arrivera peut-être : elle mettra la copie à jour.
      reseau.catch(() => undefined)
      return rendre(copie)
    }
    return premier
  } catch (erreur) {
    // Une coupure (`TypeError`), pas une réponse d'erreur du serveur : celle-là
    // est un vrai message, qu'on ne cache pas derrière une vieille copie.
    if (erreur instanceof TypeError || (erreur instanceof DOMException && erreur.name !== 'AbortError')) return rendre(copie)
    throw erreur
  } finally {
    clearTimeout(minuterie)
  }
}
