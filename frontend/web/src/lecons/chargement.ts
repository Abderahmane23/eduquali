import type { CoursDeMatiere, IndexDesCours } from './types'

/**
 * Les cours de 10e, lus depuis `public/lecons/10e/` (28/12).
 *
 * Un fichier par matière, chargé à l'ouverture du chapitre ; l'index, à
 * l'ouverture de l'onglet. Rien de tout cela n'entre dans le paquet du site.
 */
const DOSSIER = '/lecons/10e'

const memoire = new Map<string, Promise<unknown>>()

function lire<T>(fichier: string): Promise<T> {
  const deja = memoire.get(fichier)
  if (deja) return deja as Promise<T>
  const promesse = fetch(`${DOSSIER}/${fichier}`).then((r) => {
    if (!r.ok) throw new Error('Ce cours n’a pas pu être chargé. Vérifiez votre connexion, puis réessayez.')
    return r.json() as Promise<T>
  })
  // Un échec ne reste pas en mémoire : le prochain essai repart.
  promesse.catch(() => memoire.delete(fichier))
  memoire.set(fichier, promesse)
  return promesse
}

export const chargerIndex = () => lire<IndexDesCours>('index.json')

export const chargerMatiere = (id: string) => lire<CoursDeMatiere>(`${encodeURIComponent(id)}.json`)

/**
 * La couleur d'une matière (lot 7) : le bord des cartes et l'étiquette du
 * chapitre. La géographie prend celle de l'histoire, l'anglais celle des
 * langues.
 */
export const COULEUR_DE_LA_MATIERE: Record<string, string> = {
  maths: 'maths',
  physique: 'physique',
  chimie: 'chimie',
  svt: 'svt',
  francais: 'francais',
  anglais: 'langues',
  histoire: 'histoire',
  geographie: 'histoire',
  ecm: 'autre',
}

/* --- Ce que l'élève a lu, et ses scores -------------------------------------- */

const CLE = 'lecons-progres'

export interface Progres {
  lu?: boolean
  /** Le meilleur score aux exercices, sur leur nombre. */
  score?: number
  sur?: number
}

function tout(): Record<string, Progres> {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? '{}') as Record<string, Progres>
  } catch {
    return {}
  }
}

export const progresDe = (matiere: string, chapitre: string): Progres => tout()[`${matiere}/${chapitre}`] ?? {}

export function noter(matiere: string, chapitre: string, suite: Progres) {
  const toutes = tout()
  const cle = `${matiere}/${chapitre}`
  const avant = toutes[cle] ?? {}
  // On garde le meilleur score : refaire les exercices ne fait rien perdre.
  const score = suite.score === undefined ? avant.score : Math.max(avant.score ?? 0, suite.score)
  toutes[cle] = { ...avant, ...suite, score }
  try {
    localStorage.setItem(CLE, JSON.stringify(toutes))
  } catch {
    // Sans stockage, la lecture marche ; seule la coche « lu » se perd.
  }
}
