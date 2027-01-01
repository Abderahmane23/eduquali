import type { CoursDeMatiere, IndexDesCours, NiveauDesCours } from './types'

/**
 * Les cours écrits, lus depuis `public/lecons/<niveau>/` (28/12 ; tous les
 * niveaux depuis le 31/12).
 *
 * Un fichier par matière, chargé à l'ouverture du chapitre ; l'index, à
 * l'ouverture de l'onglet. Rien de tout cela n'entre dans le paquet du site.
 * La 10e reste le niveau par défaut : ses adresses d'avant (`/lecons/maths/…`)
 * marchent toujours ; les autres niveaux ajoutent `?niveau=`.
 */
export const NIVEAU_PAR_DEFAUT = '10e'

const memoire = new Map<string, Promise<unknown>>()

function lire<T>(fichier: string): Promise<T> {
  const deja = memoire.get(fichier)
  if (deja) return deja as Promise<T>
  const promesse = fetch(`/lecons/${fichier}`).then((r) => {
    if (!r.ok) throw new Error('Ce cours n’a pas pu être chargé. Vérifiez votre connexion, puis réessayez.')
    return r.json() as Promise<T>
  })
  // Un échec ne reste pas en mémoire : le prochain essai repart.
  promesse.catch(() => memoire.delete(fichier))
  memoire.set(fichier, promesse)
  return promesse
}

const dossierSur = (niveau: string) => (/^[a-z0-9-]+$/.test(niveau) ? niveau : NIVEAU_PAR_DEFAUT)

export const chargerNiveaux = () => lire<{ niveaux: NiveauDesCours[] }>('niveaux.json')

export const chargerIndex = (niveau: string = NIVEAU_PAR_DEFAUT) =>
  lire<IndexDesCours>(`${dossierSur(niveau)}/index.json`)

export const chargerMatiere = (id: string, niveau: string = NIVEAU_PAR_DEFAUT, dossier?: string) =>
  lire<CoursDeMatiere>(`${dossierSur(dossier ?? niveau)}/${encodeURIComponent(id)}.json`)

/** La suite d'une adresse de chapitre : rien pour la 10e, `?niveau=` sinon. */
export const suiteDuNiveau = (niveau: string) => (niveau === NIVEAU_PAR_DEFAUT ? '' : `?niveau=${encodeURIComponent(niveau)}`)

const CLE_DU_NIVEAU = 'lecons-niveau'

/** Le dernier niveau ouvert, pour revenir au même à la prochaine visite. */
export function niveauRetenu(): string {
  try {
    return localStorage.getItem(CLE_DU_NIVEAU) || NIVEAU_PAR_DEFAUT
  } catch {
    return NIVEAU_PAR_DEFAUT
  }
}

export function retenirNiveau(niveau: string): void {
  try {
    localStorage.setItem(CLE_DU_NIVEAU, niveau)
  } catch {
    // Sans stockage, on repart de la 10e à la prochaine visite.
  }
}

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
  philosophie: 'francais',
  economie: 'autre',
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

/**
 * La clé d'un chapitre : celle d'avant pour la 10e (les progrès déjà notés
 * restent), le niveau devant pour les autres — deux niveaux peuvent avoir un
 * chapitre au même nom.
 */
const cleDuChapitre = (niveau: string, matiere: string, chapitre: string) =>
  niveau === NIVEAU_PAR_DEFAUT ? `${matiere}/${chapitre}` : `${niveau}/${matiere}/${chapitre}`

export const progresDe = (matiere: string, chapitre: string, niveau: string = NIVEAU_PAR_DEFAUT): Progres =>
  tout()[cleDuChapitre(niveau, matiere, chapitre)] ?? {}

export function noter(matiere: string, chapitre: string, suite: Progres, niveau: string = NIVEAU_PAR_DEFAUT) {
  const toutes = tout()
  const cle = cleDuChapitre(niveau, matiere, chapitre)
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

/* --- Les noms, pour les cours ajoutés par les professeurs (31/12) ------------ */

/** Les matières d'un cours écrit ajouté ; l'identifiant donne la couleur. */
export const NOMS_DES_MATIERES: Record<string, string> = {
  maths: 'Mathématiques',
  physique: 'Physique',
  chimie: 'Chimie',
  svt: 'SVT',
  francais: 'Français',
  anglais: 'Anglais',
  histoire: 'Histoire',
  geographie: 'Géographie',
  philosophie: 'Philosophie',
  economie: 'Économie',
  ecm: 'Éducation civique et morale',
  autre: 'Autre matière',
}

/** Les niveaux où un professeur peut ajouter un cours (la 12e comprise). */
export const NIVEAUX_DES_COURS: { id: string; nom: string }[] = [
  { id: '7e', nom: '7e année' },
  { id: '8e', nom: '8e année' },
  { id: '9e', nom: '9e année' },
  { id: '10e', nom: '10e année' },
  { id: '11e', nom: '11e année' },
  { id: '12e', nom: '12e année' },
  { id: 'terminale-se', nom: 'Terminale SE' },
  { id: 'terminale-sm', nom: 'Terminale SM' },
  { id: 'terminale-ss', nom: 'Terminale SS' },
]

export const nomDuNiveau = (id: string) => NIVEAUX_DES_COURS.find((n) => n.id === id)?.nom ?? id
export const nomDeLaMatiere = (id: string) => NOMS_DES_MATIERES[id] ?? id
