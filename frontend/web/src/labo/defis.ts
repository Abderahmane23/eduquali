import {
  discriminant,
  dureeDeChute,
  estEquilibree,
  intensiteMilliamperes,
  REACTIONS,
  type EtatFonction,
  type EtatOhm,
} from './calculs'

/**
 * Les labos et leurs défis guidés (21/12).
 *
 * Trois défis par labo, du plus simple au plus fin. Un défi réussi rapporte
 * des points une fois (le serveur garde la liste des identifiants dans
 * `backend/api/_lib/labo.ts` : une épreuve vérifie que les deux concordent).
 */
export type IdDeLabo = 'ohm' | 'fonctions' | 'chimie' | 'chute'

export interface Defi<E> {
  id: string
  consigne: string
  /** Ce que dit la chouette : un indice, pas la réponse. */
  indice: string
  reussi: (etat: E) => boolean
}

export interface EtatChimie {
  reaction: string
  coefs: number[]
}

export interface EtatChute {
  hauteur: number
  astre: 'terre' | 'lune' | 'mars'
  /** La bille est arrivée en bas, pour ces réglages-là. */
  arrivee: boolean
}

export const LABOS: { id: IdDeLabo; matiere: string; sujet: string }[] = [
  { id: 'ohm', matiere: 'Électricité', sujet: 'La loi d’Ohm' },
  { id: 'fonctions', matiere: 'Maths', sujet: 'Les fonctions' },
  { id: 'chimie', matiere: 'Chimie', sujet: 'Équilibrer une équation' },
  { id: 'chute', matiere: 'Physique', sujet: 'La chute libre' },
]

export const DEFIS_OHM: Defi<EtatOhm>[] = [
  {
    id: 'allumer',
    consigne: 'Fermez l’interrupteur pour allumer la lampe.',
    indice: 'Un courant ne passe que dans un circuit fermé.',
    reussi: (e) => e.ferme,
  },
  {
    id: 'cinquante',
    consigne: 'Réglez le circuit pour obtenir 50 mA.',
    indice: 'I = U ÷ (R₁ + R₂) : avec 12 V, il faut 240 Ω en tout.',
    reussi: (e) => Math.abs(intensiteMilliamperes(e) - 50) < 0.5,
  },
  {
    id: 'plus-faible',
    consigne: 'Trouvez le réglage qui donne le courant le plus faible, lampe allumée.',
    indice: 'La plus petite tension, et la plus grande résistance.',
    reussi: (e) => e.ferme && Math.abs(intensiteMilliamperes(e) - 12.5) < 0.1,
  },
]

export const DEFIS_FONCTIONS: Defi<EtatFonction>[] = [
  {
    id: 'origine',
    consigne: 'Tracez une droite qui passe par l’origine.',
    indice: 'Une droite passe par l’origine quand b vaut 0.',
    reussi: (e) => e.forme === 'affine' && e.a !== 0 && e.b === 0,
  },
  {
    id: 'decroissante',
    consigne: 'Tracez une droite décroissante qui coupe l’axe des ordonnées en 3.',
    indice: 'Décroissante : a est négatif. L’axe des ordonnées est coupé en b.',
    reussi: (e) => e.forme === 'affine' && e.a < 0 && e.b === 3,
  },
  {
    id: 'sans-racine',
    consigne: 'Tracez une parabole qui ne coupe pas l’axe des abscisses.',
    indice: 'Aucune racine quand Δ = b² − 4ac est négatif.',
    reussi: (e) => e.forme === 'second-degre' && e.a !== 0 && discriminant(e) < 0,
  },
]

const equilibree = (id: string) => (e: EtatChimie) => {
  const r = REACTIONS.find((x) => x.id === id)
  return e.reaction === id && r !== undefined && estEquilibree(r, e.coefs)
}

export const DEFIS_CHIMIE: Defi<EtatChimie>[] = [
  {
    id: 'eau',
    consigne: 'Équilibrez la formation de l’eau.',
    indice: 'Comptez les atomes d’oxygène de chaque côté.',
    reussi: equilibree('eau'),
  },
  {
    id: 'methane',
    consigne: 'Équilibrez la combustion du méthane.',
    indice: 'Le carbone d’abord, puis l’hydrogène, et l’oxygène en dernier.',
    reussi: equilibree('methane'),
  },
  {
    id: 'ammoniac',
    consigne: 'Équilibrez la synthèse de l’ammoniac.',
    indice: 'Deux atomes d’azote à gauche : combien de NH₃ à droite ?',
    reussi: equilibree('ammoniac'),
  },
]

export const DEFIS_CHUTE: Defi<EtatChute>[] = [
  {
    id: 'vingt-metres',
    consigne: 'Lâchez la bille de 20 m sur Terre.',
    indice: 'Choisissez 20 m et la Terre, puis lâchez la bille.',
    reussi: (e) => e.arrivee && e.astre === 'terre' && e.hauteur === 20,
  },
  {
    id: 'trois-secondes',
    consigne: 'Trouvez la hauteur d’où la chute dure 3 secondes sur Terre.',
    indice: 'h = ½ g t² : avec t = 3 s et g = 9,8, faites le calcul.',
    reussi: (e) => e.arrivee && e.astre === 'terre' && Math.abs(dureeDeChute(e.hauteur, 9.8) - 3) < 0.1,
  },
  {
    id: 'lune',
    consigne: 'Sur la Lune, faites durer la chute au moins 5 secondes.',
    indice: 'Sur la Lune, g vaut 1,6 m/s² : la chute dure bien plus longtemps.',
    reussi: (e) => e.arrivee && e.astre === 'lune' && dureeDeChute(e.hauteur, 1.6) >= 4.99,
  },
]

/** Tous les identifiants, « labo:défi » : ce que le serveur accepte. */
export const TOUS_LES_DEFIS: Record<IdDeLabo, string[]> = {
  ohm: DEFIS_OHM.map((d) => d.id),
  fonctions: DEFIS_FONCTIONS.map((d) => d.id),
  chimie: DEFIS_CHIMIE.map((d) => d.id),
  chute: DEFIS_CHUTE.map((d) => d.id),
}
