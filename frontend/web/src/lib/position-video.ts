/**
 * Une vidéo reprend à la seconde où on l'a laissée (lot 2, 25/12).
 *
 * Le lecteur est celui de Cloudflare Stream, dans un cadre. Deux pièces de sa
 * documentation suffisent (lue le 25/12) :
 *
 *   * `?startTime=123` sur l'adresse du cadre : la lecture part de la 123e
 *     seconde ;
 *   * le script `sdk.latest.js` : `Stream(iframe)` rend un lecteur qui a
 *     `currentTime` et les événements `timeupdate`, `pause` et `ended`.
 *
 * La position est gardée dans ce navigateur, vidéo par vidéo : toutes les cinq
 * secondes de lecture, à chaque pause. Une vidéo finie repart du début. Un
 * script qui ne se charge pas (réseau, bloqueur) ne casse rien : la vidéo se
 * lit, elle ne se reprend simplement pas.
 */

const CLE = (id: string) => `video-position:${id}`
/** En deçà, ce n'est pas une reprise : on vient de commencer. */
const SECONDES_MIN = 5
/** À moins de quinze secondes de la fin, la vidéo est vue. */
const FIN = 15

export function positionDe(id: string): number {
  try {
    const brut = Number(window.localStorage.getItem(CLE(id)))
    return Number.isFinite(brut) && brut >= SECONDES_MIN ? Math.floor(brut) : 0
  } catch {
    return 0
  }
}

export function noterPosition(id: string, secondes: number, duree?: number): void {
  try {
    if (!Number.isFinite(secondes) || secondes < SECONDES_MIN || (duree && duree - secondes < FIN)) {
      window.localStorage.removeItem(CLE(id))
      return
    }
    window.localStorage.setItem(CLE(id), String(Math.floor(secondes)))
  } catch {
    /* sans stockage, la vidéo repartira du début */
  }
}

export function oublierPosition(id: string): void {
  try {
    window.localStorage.removeItem(CLE(id))
  } catch {
    /* rien à oublier */
  }
}

/** L'adresse du cadre, qui part de la seconde gardée. */
export function adresseQuiReprend(iframe: string, secondes: number): string {
  if (secondes <= 0) return iframe
  try {
    const url = new URL(iframe)
    url.searchParams.set('startTime', String(secondes))
    return url.toString()
  } catch {
    return iframe
  }
}

/**
 * L'affiche du lecteur : l'image de la vidéo au point de reprise, montrée
 * pendant que le lecteur se charge (revue de performance, 29/12). Sans elle,
 * un cadre noir restait quatre à dix secondes en 3G.
 */
export function avecAffiche(iframe: string, miniature: string | undefined, secondes: number): string {
  if (!miniature) return iframe
  try {
    const image = new URL(miniature)
    image.searchParams.set('height', '480')
    if (secondes > 0) image.searchParams.set('time', `${secondes}s`)
    const url = new URL(iframe)
    url.searchParams.set('poster', image.toString())
    return url.toString()
  } catch {
    return iframe
  }
}

/** « 4 min 12 s », « 1 h 03 min ». */
export function ecrirePosition(secondes: number): string {
  const h = Math.floor(secondes / 3600)
  const m = Math.floor((secondes % 3600) / 60)
  const s = secondes % 60
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`
  return m > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`
}

/* --- Le lecteur de Cloudflare ---------------------------------------------- */

interface LecteurStream {
  currentTime: number
  duration: number
  addEventListener(nom: 'timeupdate' | 'pause' | 'ended', f: () => void): void
  removeEventListener(nom: 'timeupdate' | 'pause' | 'ended', f: () => void): void
}

type Stream = (cadre: HTMLIFrameElement) => LecteurStream

const SDK = 'https://embed.cloudflarestream.com/embed/sdk.latest.js'
let chargement: Promise<Stream | null> | null = null

/** Le script du lecteur, chargé une fois pour toute la visite. */
export function chargerStream(): Promise<Stream | null> {
  const deja = (window as unknown as { Stream?: Stream }).Stream
  if (deja) return Promise.resolve(deja)
  chargement ??= new Promise((resoudre) => {
    const script = document.createElement('script')
    script.src = SDK
    script.async = true
    script.onload = () => resoudre((window as unknown as { Stream?: Stream }).Stream ?? null)
    script.onerror = () => {
      chargement = null
      resoudre(null)
    }
    document.head.appendChild(script)
  })
  return chargement
}

/**
 * Suit la lecture d'une vidéo et garde sa position. Rend de quoi arrêter.
 */
export function suivreLaLecture(id: string, lecteur: LecteurStream): () => void {
  let derniere = 0
  const noter = () => noterPosition(id, lecteur.currentTime, lecteur.duration)
  const avance = () => {
    // Toutes les cinq secondes de lecture : assez pour ne perdre presque rien.
    if (Math.abs(lecteur.currentTime - derniere) < 5) return
    derniere = lecteur.currentTime
    noter()
  }
  const finie = () => oublierPosition(id)
  lecteur.addEventListener('timeupdate', avance)
  lecteur.addEventListener('pause', noter)
  lecteur.addEventListener('ended', finie)
  return () => {
    lecteur.removeEventListener('timeupdate', avance)
    lecteur.removeEventListener('pause', noter)
    lecteur.removeEventListener('ended', finie)
  }
}
