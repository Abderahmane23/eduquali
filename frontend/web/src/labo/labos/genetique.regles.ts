import { type Candidat } from '../defis'
import type { Explication, Reglage } from '../explications'
import { fraction } from './droites.regles'

/**
 * Les croisements (23/12, lot 4). Programme de Terminale : « Transmission de
 * l'information génétique » (monohybridisme).
 *
 * Un caractère, deux allèles, deux parents. L'échiquier de croisement donne
 * les quatre rencontres possibles de leurs gamètes : on y lit les génotypes
 * de la descendance, puis ses phénotypes.
 *
 * Les génotypes sont écrits ici « AA », « Aa », « aa » ; chaque caractère a
 * ses propres lettres à l'écran (`ecrireGenotype`).
 */
export type Genotype = 'AA' | 'Aa' | 'aa'
export const GENOTYPES: readonly Genotype[] = ['AA', 'Aa', 'aa']

export type IdDeCaractere = 'pois' | 'souris' | 'belle'

export interface Caractere {
  id: IdDeCaractere
  /** Sur sa pastille. */
  nom: string
  /** Les deux allèles, le premier étant celui du génotype « AA ». */
  alleles: readonly [string, string]
  /** Faux pour la belle-de-nuit : aucun allèle ne masque l'autre. */
  dominance: boolean
  /** Ce que les deux lettres veulent dire, sous les réglages. */
  legende: string
  /** Le phénotype de chaque génotype : au singulier, au pluriel, et sa couleur. */
  phenotypes: Record<Genotype, { un: string; des: string; couleur: string }>
}

const LISSE = { un: 'lisse', des: 'lisses', couleur: 'var(--vert)' }
const GRISE = { un: 'grise', des: 'grises', couleur: 'var(--ligne)' }

export const CARACTERES: readonly Caractere[] = [
  {
    id: 'pois',
    nom: 'Pois',
    alleles: ['L', 'r'],
    dominance: true,
    legende: 'L, graine lisse, domine r, graine ridée.',
    phenotypes: { AA: LISSE, Aa: LISSE, aa: { un: 'ridée', des: 'ridées', couleur: 'var(--vert-pale)' } },
  },
  {
    id: 'souris',
    nom: 'Souris',
    alleles: ['G', 'b'],
    dominance: true,
    legende: 'G, pelage gris, domine b, pelage blanc.',
    phenotypes: { AA: GRISE, Aa: GRISE, aa: { un: 'blanche', des: 'blanches', couleur: 'var(--feuille)' } },
  },
  {
    id: 'belle',
    nom: 'Belle-de-nuit',
    alleles: ['R', 'B'],
    dominance: false,
    legende: 'R, fleur rouge, et B, fleur blanche : aucun ne domine l’autre, RB est rose.',
    phenotypes: {
      AA: { un: 'rouge', des: 'rouges', couleur: 'var(--rouge)' },
      Aa: { un: 'rose', des: 'roses', couleur: 'var(--rouge-pale)' },
      aa: { un: 'blanche', des: 'blanches', couleur: 'var(--feuille)' },
    },
  },
]

export const caractere = (id: IdDeCaractere) => CARACTERES.find((c) => c.id === id) ?? CARACTERES[0]!

export interface EtatCroisement {
  caractere: IdDeCaractere
  /** Nul tant que le parent n'est pas choisi : l'échiquier reste vide. */
  p1: Genotype | null
  p2: Genotype | null
}

/** À l'ouverture, aucun parent : un croisement déjà posé réussirait un défi sans rien faire. */
export const DEPART: EtatCroisement = { caractere: 'pois', p1: null, p2: null }

/** « LL », « Lr », « rr » : le génotype, avec les lettres du caractère. */
export function ecrireGenotype(c: Caractere, g: Genotype): string {
  const [haut, bas] = c.alleles
  return g === 'AA' ? `${haut}${haut}` : g === 'Aa' ? `${haut}${bas}` : `${bas}${bas}`
}

/** Les deux gamètes d'un parent : vrai pour le premier allèle, faux pour le second. */
export const gametes = (g: Genotype): readonly [boolean, boolean] =>
  g === 'AA' ? [true, true] : g === 'Aa' ? [true, false] : [false, false]

const rencontre = (x: boolean, y: boolean): Genotype => (x && y ? 'AA' : x || y ? 'Aa' : 'aa')

/**
 * Les quatre cases de l'échiquier, ligne par ligne : les gamètes du parent 1
 * en colonnes, ceux du parent 2 en lignes. Nul tant qu'un parent manque.
 */
export function echiquier(e: EtatCroisement): Genotype[] | null {
  if (!e.p1 || !e.p2) return null
  const colonnes = gametes(e.p1)
  const lignes = gametes(e.p2)
  return lignes.flatMap((l) => colonnes.map((c) => rencontre(c, l)))
}

/** Combien de cases sur quatre pour chaque génotype. */
export function genotypes(e: EtatCroisement): Record<Genotype, number> | null {
  const cases = echiquier(e)
  if (!cases) return null
  return { AA: cases.filter((g) => g === 'AA').length, Aa: cases.filter((g) => g === 'Aa').length, aa: cases.filter((g) => g === 'aa').length }
}

/** Les phénotypes de la descendance, du premier allèle au second, en quarts. */
export function phenotypes(e: EtatCroisement): { des: string; quarts: number }[] | null {
  const n = genotypes(e)
  if (!n) return null
  const c = caractere(e.caractere)
  const liste: { des: string; quarts: number }[] = []
  for (const g of GENOTYPES) {
    if (n[g] === 0) continue
    const des = c.phenotypes[g].des
    const deja = liste.find((p) => p.des === des)
    if (deja) deja.quarts += n[g]
    else liste.push({ des, quarts: n[g] })
  }
  return liste
}

/** « 3/4 lisses · 1/4 ridées », ou « Toutes lisses ». */
export function ecrireDescendance(e: EtatCroisement): string | null {
  const liste = phenotypes(e)
  if (!liste) return null
  if (liste.length === 1) return `Toutes ${liste[0]!.des}`
  return liste.map((p) => `${fraction(p.quarts, 4)} ${p.des}`).join(' · ')
}

/** « 1/4 LL · 1/2 Lr · 1/4 rr » : les génotypes présents. */
export function ecrireGenotypes(e: EtatCroisement): string | null {
  const n = genotypes(e)
  if (!n) return null
  const c = caractere(e.caractere)
  return GENOTYPES.filter((g) => n[g] > 0)
    .map((g) => (n[g] === 4 ? `tous ${ecrireGenotype(c, g)}` : `${fraction(n[g], 4)} ${ecrireGenotype(c, g)}`))
    .join(' · ')
}

/** Ce que ce croisement montre, en une phrase. */
export function lecon(e: EtatCroisement): string | null {
  if (!e.p1 || !e.p2) return null
  const c = caractere(e.caractere)
  const paire = [e.p1, e.p2].sort().join('×')
  if (paire === 'Aa×Aa') {
    return c.dominance
      ? 'Deux parents hétérozygotes : l’allèle récessif, caché chez eux, reparaît chez un descendant sur quatre.'
      : 'Deux parents hétérozygotes : sans dominance, les trois génotypes se voient.'
  }
  if (paire === 'Aa×aa') {
    return c.dominance
      ? 'Croisement-test : le parent récessif révèle les deux allèles de l’autre parent.'
      : 'Chaque descendant reçoit un allèle du parent homozygote : la moitié lui ressemble.'
  }
  if (paire === 'AA×aa') return 'Deux lignées pures différentes : toute la descendance est hétérozygote, et se ressemble.'
  if (paire === 'AA×Aa') {
    return c.dominance
      ? 'Tous portent l’allèle dominant ; la moitié cache l’allèle récessif.'
      : 'Chaque descendant reçoit un allèle du parent homozygote : la moitié lui ressemble.'
  }
  return 'Deux parents de la même lignée pure : la descendance leur est identique.'
}

export function tousLesReglages(): EtatCroisement[] {
  const liste: EtatCroisement[] = []
  for (const c of CARACTERES) {
    for (const p1 of [null, ...GENOTYPES]) {
      for (const p2 of [null, ...GENOTYPES]) liste.push({ caractere: c.id, p1, p2 })
    }
  }
  return liste
}

/* --- Les défis --------------------------------------------------------------- */

/** Les deux parents, sans ordre : « Aa×aa » vaut pour les deux sens. */
const croisement = (e: EtatCroisement, id: IdDeCaractere, a: Genotype, b: Genotype) =>
  e.caractere === id && ((e.p1 === a && e.p2 === b) || (e.p1 === b && e.p2 === a))
/** Les deux parents, dans l'ordre. */
const parents = (e: EtatCroisement, id: IdDeCaractere, p1: Genotype, p2: Genotype) =>
  e.caractere === id && e.p1 === p1 && e.p2 === p2

export function candidatsGenetique(): Candidat<EtatCroisement>[] {
  const ECHIQUIER = 'Chaque parent donne un allèle sur deux : remplissez l’échiquier case par case.'
  const RECESSIF = 'Un phénotype récessif ne se voit que chez un homozygote : chaque parent doit pouvoir donner cet allèle.'
  const PUR = 'Une lignée pure ne donne qu’un seul allèle.'
  const liste: Candidat<EtatCroisement>[] = [
    // Trois quarts, un quart : deux hétérozygotes.
    { genre: 'trois-un', consigne: 'Pois : obtenez trois quarts de graines lisses et un quart de ridées.', indice: RECESSIF, reussi: (e) => croisement(e, 'pois', 'Aa', 'Aa') },
    { genre: 'trois-un', consigne: 'Souris : obtenez trois quarts de souris grises et un quart de blanches.', indice: RECESSIF, reussi: (e) => croisement(e, 'souris', 'Aa', 'Aa') },
    { genre: 'trois-un', consigne: 'Belle-de-nuit : obtenez un quart de fleurs rouges, la moitié de roses et un quart de blanches.', indice: 'Sans dominance, l’hétérozygote a sa propre couleur, le rose.', reussi: (e) => croisement(e, 'belle', 'Aa', 'Aa') },
    // Moitié, moitié.
    { genre: 'moitie', consigne: 'Pois : obtenez autant de graines lisses que de ridées.', indice: RECESSIF, reussi: (e) => croisement(e, 'pois', 'Aa', 'aa') },
    { genre: 'moitie', consigne: 'Souris : obtenez autant de souris grises que de blanches.', indice: RECESSIF, reussi: (e) => croisement(e, 'souris', 'Aa', 'aa') },
    { genre: 'moitie', consigne: 'Belle-de-nuit : obtenez autant de fleurs roses que de blanches.', indice: ECHIQUIER, reussi: (e) => croisement(e, 'belle', 'Aa', 'aa') },
    { genre: 'moitie', consigne: 'Belle-de-nuit : obtenez autant de fleurs rouges que de roses.', indice: ECHIQUIER, reussi: (e) => croisement(e, 'belle', 'AA', 'Aa') },
    // Toute la descendance hétérozygote.
    { genre: 'hybride', consigne: 'Pois : obtenez une descendance entièrement hétérozygote.', indice: 'Chaque descendant doit recevoir un allèle différent de chaque parent.', reussi: (e) => croisement(e, 'pois', 'AA', 'aa') },
    { genre: 'hybride', consigne: 'Souris : obtenez une descendance entièrement hétérozygote.', indice: 'Chaque descendant doit recevoir un allèle différent de chaque parent.', reussi: (e) => croisement(e, 'souris', 'AA', 'aa') },
    { genre: 'hybride', consigne: 'Belle-de-nuit : obtenez uniquement des fleurs roses.', indice: 'Le rose est la couleur de l’hétérozygote : chaque parent ne doit donner qu’un allèle, et pas le même.', reussi: (e) => croisement(e, 'belle', 'AA', 'aa') },
    // Une lignée pure.
    { genre: 'pur', consigne: 'Pois : obtenez uniquement des graines ridées.', indice: RECESSIF, reussi: (e) => croisement(e, 'pois', 'aa', 'aa') },
    { genre: 'pur', consigne: 'Pois : obtenez uniquement des graines lisses, toutes homozygotes.', indice: PUR, reussi: (e) => croisement(e, 'pois', 'AA', 'AA') },
    { genre: 'pur', consigne: 'Souris : obtenez uniquement des souris blanches.', indice: RECESSIF, reussi: (e) => croisement(e, 'souris', 'aa', 'aa') },
    { genre: 'pur', consigne: 'Souris : obtenez uniquement des souris grises, toutes homozygotes.', indice: PUR, reussi: (e) => croisement(e, 'souris', 'AA', 'AA') },
    { genre: 'pur', consigne: 'Belle-de-nuit : obtenez uniquement des fleurs blanches.', indice: PUR, reussi: (e) => croisement(e, 'belle', 'aa', 'aa') },
    { genre: 'pur', consigne: 'Belle-de-nuit : obtenez uniquement des fleurs rouges.', indice: PUR, reussi: (e) => croisement(e, 'belle', 'AA', 'AA') },
    // Un allèle caché.
    { genre: 'porteur', consigne: 'Pois : obtenez uniquement des graines lisses, dont la moitié porte l’allèle r.', indice: 'Un seul parent doit pouvoir donner l’allèle r, et une fois sur deux.', reussi: (e) => croisement(e, 'pois', 'AA', 'Aa') },
    { genre: 'porteur', consigne: 'Souris : obtenez uniquement des souris grises, dont la moitié porte l’allèle b.', indice: 'Un seul parent doit pouvoir donner l’allèle b, et une fois sur deux.', reussi: (e) => croisement(e, 'souris', 'AA', 'Aa') },
    // Un génotype visé.
    { genre: 'genotype', consigne: 'Pois : obtenez la moitié de descendants de génotype LL, sans aucune graine ridée.', indice: ECHIQUIER, reussi: (e) => croisement(e, 'pois', 'AA', 'Aa') },
    { genre: 'genotype', consigne: 'Souris : obtenez la moitié de descendants de génotype bb.', indice: ECHIQUIER, reussi: (e) => croisement(e, 'souris', 'Aa', 'aa') },
    { genre: 'genotype', consigne: 'Belle-de-nuit : obtenez un quart de descendants de génotype BB.', indice: ECHIQUIER, reussi: (e) => croisement(e, 'belle', 'Aa', 'Aa') },
    // Un parent imposé.
    { genre: 'parent', consigne: 'Pois : le parent 1 est ridé. Obtenez uniquement des graines lisses.', indice: 'Le parent 2 ne doit donner que l’allèle L.', reussi: (e) => parents(e, 'pois', 'aa', 'AA') },
    { genre: 'parent', consigne: 'Pois : le parent 2 est ridé. Obtenez la moitié de graines lisses.', indice: 'Le parent 1 doit donner L une fois sur deux.', reussi: (e) => parents(e, 'pois', 'Aa', 'aa') },
    { genre: 'parent', consigne: 'Souris : le parent 2 est blanc. Obtenez uniquement des souris grises.', indice: 'Le parent 1 ne doit donner que l’allèle G.', reussi: (e) => parents(e, 'souris', 'AA', 'aa') },
    { genre: 'parent', consigne: 'Souris : le parent 1 est homozygote gris. Obtenez la moitié d’hétérozygotes.', indice: 'Le parent 2 doit donner l’allèle b une fois sur deux.', reussi: (e) => parents(e, 'souris', 'AA', 'Aa') },
    { genre: 'parent', consigne: 'Belle-de-nuit : le parent 1 est rose. Obtenez la moitié de fleurs rouges, sans aucune blanche.', indice: 'Le parent 2 ne doit donner que l’allèle R.', reussi: (e) => parents(e, 'belle', 'Aa', 'AA') },
    { genre: 'parent', consigne: 'Belle-de-nuit : le parent 2 est blanc. Obtenez uniquement des fleurs roses.', indice: 'Le parent 1 ne doit donner que l’allèle R.', reussi: (e) => parents(e, 'belle', 'AA', 'aa') },
  ]
  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_GENETIQUE = {
  caractere: { libelle: 'Caractère', sens: 'Ce qu’on observe chez la plante ou l’animal.' },
  p1: { libelle: 'Parent 1' },
  p2: { libelle: 'Parent 2', sens: 'Les deux lettres d’un parent sont ses deux allèles. Il n’en donne qu’un à chaque descendant.' },
} satisfies Record<keyof EtatCroisement, Reglage>

/** La phrase sous le grand chiffre : ce que le croisement montre. */
export const decrireDescendance = (e: EtatCroisement) => lecon(e) ?? 'Choisissez les deux parents : l’échiquier se remplit.'

export function expliquerGenetique(e: EtatCroisement): Explication {
  const formule = { mots: caractere(e.caractere).legende }
  const repartition = ecrireGenotypes(e)
  if (!repartition) return { valeurs: [], formule }
  return {
    valeurs: [
      {
        nom: 'Génotypes',
        valeur: repartition,
        sens: 'Les deux allèles de chaque descendant, un reçu de chaque parent. Ce qui se voit s’appelle le phénotype.',
      },
    ],
    formule,
  }
}
