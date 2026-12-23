import { type Candidat } from '../defis'

/**
 * La balance des équations (23/12, lot 3). Programme de 10e année :
 * « Équations ».
 *
 * Une équation a x + b = c x + d, posée sur une balance : des boîtes « x »
 * et des poids de 1 sur chaque plateau. Le même geste des deux côtés garde
 * l'équilibre ; quand une boîte est seule, on lit ce qu'elle pèse.
 *
 * Tout est positif : on ne retire d'un plateau que ce qui s'y trouve. C'est
 * le modèle de la balance, celui du collège ; les nombres négatifs viennent
 * après.
 */
export interface Equation {
  id: string
  genre: 'simple' | 'produit' | 'deux-temps' | 'deux-cotes' | 'miroir'
  a: number
  b: number
  c: number
  d: number
  solution: number
}

export interface EtatBalance {
  /** L'équation de départ : celle du défi. */
  equation: string
  a: number
  b: number
  c: number
  d: number
}

function equationDe(genre: Equation['genre'], a: number, b: number, c: number, d: number, solution: number): Equation {
  return { id: `e-${a}-${b}-${c}-${d}`, genre, a, b, c, d, solution }
}

/** Quarante équations, huit par genre, toutes à solution entière. */
export const EQUATIONS: Equation[] = (() => {
  const liste: Equation[] = []
  // x + b = d
  for (const [b, x] of [[3, 4], [5, 2], [2, 6], [4, 5], [6, 3], [1, 7], [7, 2], [3, 6]] as const) {
    liste.push(equationDe('simple', 1, b, 0, x + b, x))
  }
  // a x = d
  for (const [a, x] of [[2, 4], [3, 3], [4, 2], [5, 3], [2, 6], [3, 5], [4, 4], [5, 2]] as const) {
    liste.push(equationDe('produit', a, 0, 0, a * x, x))
  }
  // a x + b = d
  for (const [a, b, x] of [[2, 3, 4], [3, 2, 3], [2, 5, 2], [4, 1, 3], [3, 4, 2], [2, 1, 6], [5, 2, 2], [3, 1, 5]] as const) {
    liste.push(equationDe('deux-temps', a, b, 0, a * x + b, x))
  }
  // a x + b = c x + d, avec plus de boîtes à gauche
  for (const [a, b, c, x] of [[3, 2, 1, 4], [4, 1, 2, 3], [5, 0, 2, 3], [3, 1, 1, 5], [4, 3, 1, 2], [5, 2, 3, 3], [3, 4, 2, 2], [4, 2, 1, 4]] as const) {
    liste.push(equationDe('deux-cotes', a, b, c, (a - c) * x + b, x))
  }
  // Les boîtes sont plus nombreuses à droite : x finit seul de ce côté-là.
  for (const [b, c, d, x] of [[11, 2, 3, 4], [9, 3, 0, 3], [10, 2, 4, 3], [13, 4, 1, 3], [8, 3, 2, 2], [14, 2, 2, 6], [12, 5, 2, 2], [16, 3, 1, 5]] as const) {
    liste.push(equationDe('miroir', 0, b, c, d, x))
  }
  return liste
})()

export const equationDuDefi = (id: string) => EQUATIONS.find((e) => e.id === id) ?? EQUATIONS[0]!

export function depart(id: string): EtatBalance {
  const e = equationDuDefi(id)
  return { equation: e.id, a: e.a, b: e.b, c: e.c, d: e.d }
}

const cote = (boites: number, poids: number) => {
  if (boites === 0) return String(poids)
  const x = boites === 1 ? 'x' : `${boites}x`
  return poids === 0 ? x : `${x} + ${poids}`
}

/** « 2x + 3 = 11 » : l'équation telle qu'elle est posée sur la balance. */
export const ecrire = (e: { a: number; b: number; c: number; d: number }) => `${cote(e.a, e.b)} = ${cote(e.c, e.d)}`

/** x est seul sur un plateau, et l'autre ne porte que des poids. */
export function resolue(e: EtatBalance): boolean {
  return (e.a === 1 && e.b === 0 && e.c === 0) || (e.c === 1 && e.d === 0 && e.a === 0)
}

/* --- Les gestes : toujours le même des deux côtés -------------------------- */

/** Retirer un poids de chaque plateau : possible s'il y en a un de chaque côté. */
export const peutRetirerUn = (e: EtatBalance) => e.b >= 1 && e.d >= 1
export const retirerUn = (e: EtatBalance): EtatBalance => (peutRetirerUn(e) ? { ...e, b: e.b - 1, d: e.d - 1 } : e)

/** Retirer une boîte de chaque plateau : possible s'il y en a une de chaque côté. */
export const peutRetirerX = (e: EtatBalance) => e.a >= 1 && e.c >= 1
export const retirerX = (e: EtatBalance): EtatBalance => (peutRetirerX(e) ? { ...e, a: e.a - 1, c: e.c - 1 } : e)

/**
 * Par combien partager chaque plateau : il ne reste que des boîtes d'un côté
 * et des poids de l'autre, et le partage tombe juste. Nul sinon.
 */
export function diviseur(e: EtatBalance): number | null {
  if (e.a >= 2 && e.b === 0 && e.c === 0 && e.d % e.a === 0) return e.a
  if (e.c >= 2 && e.d === 0 && e.a === 0 && e.b % e.c === 0) return e.c
  return null
}

export function diviser(e: EtatBalance): EtatBalance {
  const k = diviseur(e)
  if (!k) return e
  return { ...e, a: e.a / k, b: e.b / k, c: e.c / k, d: e.d / k }
}

export type Geste = 'un' | 'x' | 'partage'

/**
 * Pourquoi un geste ne se fait pas, dit à l'élève ; nul s'il se fait. Un
 * bouton grisé ne dirait rien : la raison du refus est la leçon.
 */
export function refus(e: EtatBalance, geste: Geste): string | null {
  if (resolue(e)) return 'x est seul sur son plateau : l’équation est résolue.'
  if (geste === 'un') {
    if (peutRetirerUn(e)) return null
    return `Il n’y a pas de poids ${e.b === 0 ? 'à gauche' : 'à droite'} : on ne retire que ce qui est posé des deux côtés.`
  }
  if (geste === 'x') {
    if (peutRetirerX(e)) return null
    return `Il n’y a pas de boîte ${e.a === 0 ? 'à gauche' : 'à droite'} : on ne retire que ce qui est posé des deux côtés.`
  }
  if (diviseur(e)) return null
  if (e.a >= 1 && e.c >= 1) return 'Il reste des boîtes des deux côtés : retirez-en d’abord une de chaque côté.'
  return 'Des poids sont posés avec les boîtes : retirez-les d’abord des deux côtés.'
}

export function faire(e: EtatBalance, geste: Geste): EtatBalance {
  if (refus(e, geste)) return e
  return geste === 'un' ? retirerUn(e) : geste === 'x' ? retirerX(e) : diviser(e)
}

/** « 3 × 4 + 2 = 4 + 10 » : la solution remise dans l'équation du départ. */
export function verification(e: Equation): string {
  const membre = (boites: number, poids: number) => {
    if (boites === 0) return String(poids)
    const x = boites === 1 ? String(e.solution) : `${boites} × ${e.solution}`
    return poids === 0 ? x : `${x} + ${poids}`
  }
  return `${membre(e.a, e.b)} = ${membre(e.c, e.d)}`
}

/** Ce que pèse chaque plateau, x connu. */
export const pesee = (e: Equation) => e.a * e.solution + e.b

/** Ce que vaut x une fois l'équation résolue. */
export const valeurLue = (e: EtatBalance) => (e.a === 1 ? e.d : e.b)

/** Résout par les gestes du labo : sert aux épreuves, et dit qu'une solution existe. */
export function resoudre(id: string): { etat: EtatBalance; gestes: number } {
  let etat = depart(id)
  let gestes = 0
  while (!resolue(etat) && gestes < 80) {
    if (peutRetirerX(etat)) etat = retirerX(etat)
    else if (peutRetirerUn(etat)) etat = retirerUn(etat)
    else if (diviseur(etat)) etat = diviser(etat)
    else break
    gestes += 1
  }
  return { etat, gestes }
}

const INDICES: Record<Equation['genre'], string> = {
  simple: 'Retirez des deux côtés les poids qui accompagnent x.',
  produit: 'Partagez chaque plateau en autant de parts qu’il y a de boîtes.',
  'deux-temps': 'D’abord les poids, ensuite le partage.',
  'deux-cotes': 'Retirez d’abord une boîte de chaque côté, jusqu’à n’en avoir que d’un seul côté.',
  miroir: 'Peu importe le côté où x finit seul : retirez d’abord les poids du plateau des boîtes.',
}

export function candidatsBalance(): Candidat<EtatBalance>[] {
  return EQUATIONS.map((e) => ({
    genre: e.genre,
    consigne: `Résolvez ${ecrire(e)}.`,
    indice: INDICES[e.genre],
    cible: e.id,
    reussi: (etat: EtatBalance) => etat.equation === e.id && resolue(etat),
  }))
}
