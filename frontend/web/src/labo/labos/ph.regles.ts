import { nombre } from '../calculs'
import { type Candidat } from '../defis'
import type { Explication, Reglage, Valeur } from '../explications'

/**
 * Acide ou base : le pH (23/12, lot 2). Programme de 10e année : « Solutions
 * aqueuses », « Acidité et basicité ».
 *
 * Un bécher, une solution, un indicateur coloré. On dilue dix fois, et le pH
 * avance d'une unité vers 7.
 *
 * --- Pourquoi seulement un acide fort et une base forte ----------------------
 *
 * « Dix fois plus dilué, une unité de pH » n'est vrai que pour un acide fort
 * ou une base forte. Le vinaigre et le jus de citron sont des acides faibles :
 * leur pH monte moins vite. Ils ne sont donc ici que des repères sur
 * l'échelle, jamais une solution qu'on dilue.
 *
 * Cinq dilutions au plus : au-delà, l'eau elle-même compte, et le pH ne suit
 * plus la règle (une solution acide ne dépasse jamais 7).
 */
export type Solution = 'acide' | 'eau' | 'base'
export type Indicateur = 'bbt' | 'phenol' | 'helianthine'

export const DILUTIONS_MAX = 5

export interface EtatPh {
  solution: Solution
  /** Le nombre de dilutions par dix, de 0 à 5. */
  dilutions: number
  indicateur: Indicateur
}

export const SOLUTIONS: { id: Solution; nom: string; formule: string }[] = [
  { id: 'acide', nom: 'Acide chlorhydrique', formule: 'HCl' },
  { id: 'eau', nom: 'Eau pure', formule: 'H₂O' },
  { id: 'base', nom: 'Soude', formule: 'NaOH' },
]

/** Le pH : 1 pour l'acide à 0,1 mol/L, 13 pour la soude à 0,1 mol/L, 7 pour l'eau. */
export function ph(e: EtatPh): number {
  if (e.solution === 'eau') return 7
  const n = Math.max(0, Math.min(DILUTIONS_MAX, e.dilutions))
  return e.solution === 'acide' ? 1 + n : 13 - n
}

export function nature(e: EtatPh): 'acide' | 'neutre' | 'basique' {
  const valeur = ph(e)
  return valeur < 7 ? 'acide' : valeur > 7 ? 'basique' : 'neutre'
}

/** La concentration de l'acide ou de la soude, en mol/L ; nulle pour l'eau. */
export function concentration(e: EtatPh): number | null {
  if (e.solution === 'eau') return null
  return 10 ** -(1 + Math.max(0, Math.min(DILUTIONS_MAX, e.dilutions)))
}

/** « 0,001 mol/L » : sans notation scientifique, comme au collège. */
export function ecrireConcentration(c: number): string {
  const decimales = Math.max(1, Math.round(-Math.log10(c)))
  return `${nombre(c, decimales)} mol/L`
}

export interface Teinte {
  /** « jaune », « verte » : accordé avec « une solution ». */
  mot: string
  couleur: string
}

/**
 * Les indicateurs colorés, et leurs zones de virage (valeurs des manuels).
 * `jusque` : la teinte vaut pour un pH inférieur ou égal à cette borne.
 */
export const INDICATEURS: { id: Indicateur; nom: string; teintes: (Teinte & { jusque: number })[] }[] = [
  {
    id: 'bbt',
    nom: 'Bleu de bromothymol',
    teintes: [
      { jusque: 5.9, mot: 'jaune', couleur: '#f2cf3d' },
      { jusque: 7.6, mot: 'verte', couleur: '#5fb56d' },
      { jusque: 14, mot: 'bleue', couleur: '#3f7fd6' },
    ],
  },
  {
    id: 'phenol',
    nom: 'Phénolphtaléine',
    teintes: [
      { jusque: 8.2, mot: 'incolore', couleur: '#eef0f6' },
      { jusque: 14, mot: 'rose', couleur: '#e0559b' },
    ],
  },
  {
    id: 'helianthine',
    nom: 'Hélianthine',
    teintes: [
      { jusque: 3.1, mot: 'rouge', couleur: '#e0453a' },
      { jusque: 4.4, mot: 'orange', couleur: '#f08a2e' },
      { jusque: 14, mot: 'jaune', couleur: '#f2cf3d' },
    ],
  },
]

export const indicateurDe = (e: EtatPh) => INDICATEURS.find((i) => i.id === e.indicateur) ?? INDICATEURS[0]!

/** La teinte que prend la solution avec l'indicateur choisi. */
export function teinte(e: EtatPh): Teinte {
  const valeur = ph(e)
  const liste = indicateurDe(e).teintes
  return liste.find((t) => valeur <= t.jusque) ?? liste[liste.length - 1]!
}

/**
 * Deux repères de la vie courante, sur l'échelle : jamais des solutions à
 * diluer. Deux seulement : à cinq, leurs noms se chevauchaient (une unité de
 * pH ne fait que 21 px de large).
 */
export const REPERES: { ph: number; nom: string }[] = [
  { ph: 2, nom: 'citron' },
  { ph: 11, nom: 'eau de Javel' },
]

export function tousLesReglages(): EtatPh[] {
  const liste: EtatPh[] = []
  for (const s of SOLUTIONS) {
    for (let dilutions = 0; dilutions <= DILUTIONS_MAX; dilutions++) {
      for (const i of INDICATEURS) liste.push({ solution: s.id, dilutions, indicateur: i.id })
    }
  }
  return liste
}

const FOIS = ['', 'dix', 'cent', 'mille', 'dix mille', 'cent mille']

/**
 * Les ouvertures possibles : l'acide non dilué d'abord, puis tous les autres
 * réglages. Aucun n'est neutre pour toutes les consignes : le labo prend le
 * premier qui ne réussit aucun défi du jour (`ouverture`).
 */
export const ouverturesPh = (): EtatPh[] => [{ solution: 'acide', dilutions: 0, indicateur: 'bbt' }, ...tousLesReglages()]

export function candidatsPh(): Candidat<EtatPh>[] {
  const liste: Candidat<EtatPh>[] = []
  const REGLE = 'Diluer dix fois un acide fort fait monter son pH de 1 ; pour une base forte, il descend de 1.'

  for (const cible of [2, 3, 4, 5, 6, 8, 9, 10, 11, 12]) {
    liste.push({
      genre: 'ph',
      consigne: `Préparez une solution de pH ${cible}.`,
      indice: REGLE,
      reussi: (e) => ph(e) === cible,
    })
  }

  for (const indicateur of INDICATEURS) {
    for (const t of indicateur.teintes) {
      liste.push({
        genre: 'couleur',
        consigne: `Avec ${indicateur.id === 'bbt' ? 'le bleu de bromothymol' : indicateur.id === 'phenol' ? 'la phénolphtaléine' : 'l’hélianthine'}, obtenez une solution ${t.mot}.`,
        indice: 'Un indicateur change de teinte dans sa zone de virage : cherchez de quel côté vous êtes.',
        reussi: (e) => e.indicateur === indicateur.id && teinte(e).mot === t.mot,
      })
    }
  }

  // Les pièges des zones de virage : la teinte ne dit pas toujours « acide » ou « basique ».
  liste.push(
    {
      genre: 'virage',
      seul: true,
      consigne: 'Avec la phénolphtaléine, préparez une solution basique qui reste incolore.',
      indice: 'La phénolphtaléine ne rosit qu’au-dessus de pH 8,2.',
      reussi: (e) => e.indicateur === 'phenol' && nature(e) === 'basique' && teinte(e).mot === 'incolore',
    },
    {
      genre: 'virage',
      seul: true,
      consigne: 'Avec l’hélianthine, préparez une solution acide qui est déjà jaune.',
      indice: 'L’hélianthine est jaune dès que le pH dépasse 4,4.',
      reussi: (e) => e.indicateur === 'helianthine' && nature(e) === 'acide' && teinte(e).mot === 'jaune',
    },
    {
      genre: 'virage',
      seul: true,
      consigne: 'Avec le bleu de bromothymol, préparez une solution acide qui paraît verte.',
      indice: 'Le bleu de bromothymol est vert entre pH 6 et pH 7,6.',
      reussi: (e) => e.indicateur === 'bbt' && nature(e) === 'acide' && teinte(e).mot === 'verte',
    },
  )

  for (let n = 1; n <= DILUTIONS_MAX; n++) {
    const c = ecrireConcentration(10 ** -(1 + n))
    liste.push(
      {
        genre: 'concentration',
        consigne: `Préparez de l’acide chlorhydrique à ${c}.`,
        indice: 'Chaque dilution par dix divise la concentration par dix. Au départ : 0,1 mol/L.',
        reussi: (e) => e.solution === 'acide' && e.dilutions === n,
      },
      {
        genre: 'concentration',
        consigne: `Préparez de la soude à ${c}.`,
        indice: 'Chaque dilution par dix divise la concentration par dix. Au départ : 0,1 mol/L.',
        reussi: (e) => e.solution === 'base' && e.dilutions === n,
      },
      {
        genre: 'unites',
        consigne: `Partez de l’acide chlorhydrique et faites monter son pH de ${n} ${n > 1 ? 'unités' : 'unité'}.`,
        indice: REGLE,
        reussi: (e) => e.solution === 'acide' && e.dilutions === n,
      },
      {
        genre: 'unites',
        consigne: `Partez de la soude et faites descendre son pH de ${n} ${n > 1 ? 'unités' : 'unité'}.`,
        indice: REGLE,
        reussi: (e) => e.solution === 'base' && e.dilutions === n,
      },
    )
  }

  for (const n of [1, 2, 3]) {
    liste.push(
      {
        genre: 'fois',
        consigne: `Préparez une solution ${FOIS[n]} fois moins acide que l’acide de départ.`,
        indice: 'Dix fois moins acide : une unité de pH de plus. Cent fois : deux unités.',
        reussi: (e) => e.solution === 'acide' && e.dilutions === n,
      },
      {
        genre: 'fois',
        consigne: `Préparez une solution ${FOIS[n]} fois moins basique que la soude de départ.`,
        indice: 'Dix fois moins basique : une unité de pH de moins. Cent fois : deux unités.',
        reussi: (e) => e.solution === 'base' && e.dilutions === n,
      },
    )
  }

  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_PH = {
  solution: { libelle: 'Solution' },
  dilutions: { libelle: 'Dilutions par dix', sens: 'À chaque dilution : un volume de solution pour neuf volumes d’eau.' },
  indicateur: { libelle: 'Indicateur', sens: 'Un produit qui change de couleur selon le pH.' },
} satisfies Record<keyof EtatPh, Reglage>

/** La phrase sous le grand chiffre. */
export const SENS_DU_PH = 'Le pH dit si une solution est acide (moins de 7), neutre (7) ou basique (plus de 7).'

export function expliquerPh(e: EtatPh): Explication {
  const c = concentration(e)
  const valeurs: Valeur[] = []
  if (c !== null) {
    valeurs.push({
      nom: 'Concentration',
      lettre: 'C',
      valeur: ecrireConcentration(c),
      sens: `La quantité ${e.solution === 'acide' ? 'd’acide' : 'de soude'} dissoute dans un litre de solution.`,
    })
  }
  valeurs.push({
    nom: 'Couleur de la solution',
    valeur: teinte(e).mot,
    sens: `Celle que lui donne l’indicateur choisi : ${indicateurDe(e).nom.toLowerCase()}.`,
  })
  return {
    valeurs,
    formule: { mots: c === null ? 'Diluer de l’eau pure ne change rien : son pH reste 7.' : 'Dix fois plus dilué : le pH se rapproche de 7 d’une unité.' },
  }
}
