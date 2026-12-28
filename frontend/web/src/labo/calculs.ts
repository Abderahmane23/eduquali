/**
 * Les calculs des laboratoires (21/12, lot 1).
 *
 * Tout tourne dans le navigateur : pas de serveur, pas d'IA, aucun coût par
 * usage. Chaque formule a son épreuve (`calculs.test.ts`). Les valeurs sont
 * celles des exercices du collège et du lycée ; leur correspondance exacte
 * avec le programme guinéen reste à faire valider par un professeur.
 */

/* --- 1. Électricité : la loi d'Ohm, en série --------------------------- */

export const TENSIONS = [4.5, 6, 9, 12] as const
export const RESISTANCES_R1 = [60, 120, 180, 240] as const
/** La seconde résistance, fixe : elle rend deux réglages possibles pour 50 mA. */
export const R2 = 120

export interface EtatOhm {
  tension: number
  r1: number
  ferme: boolean
}

/** L'intensité en milliampères ; zéro quand l'interrupteur est ouvert. */
export function intensiteMilliamperes(e: EtatOhm): number {
  if (!e.ferme) return 0
  return (e.tension / (e.r1 + R2)) * 1000
}

/** La tension aux bornes de R₁, en volts : U₁ = R₁ × I. */
export function tensionR1(e: EtatOhm): number {
  return (e.r1 * intensiteMilliamperes(e)) / 1000
}

/** L'éclat de la lampe, de 0 à 1 : la puissance, rapportée au plus fort réglage. */
export function eclat(e: EtatOhm): number {
  const i = intensiteMilliamperes(e) / 1000
  const max = Math.max(...TENSIONS) / (Math.min(...RESISTANCES_R1) + R2)
  return Math.min(1, (i * i) / (max * max))
}

/* --- 2. Mathématiques : fonctions affines et du second degré ----------- */

export interface EtatFonction {
  forme: 'affine' | 'second-degre'
  a: number
  b: number
  c: number
}

export function image(e: EtatFonction, x: number): number {
  return e.forme === 'affine' ? e.a * x + e.b : e.a * x * x + e.b * x + e.c
}

/** Le discriminant Δ = b² − 4ac. */
export function discriminant(e: EtatFonction): number {
  return e.b * e.b - 4 * e.a * e.c
}

/** Les abscisses où la courbe coupe l'axe des x. */
export function racines(e: EtatFonction): number[] {
  if (e.forme === 'affine') {
    if (e.a === 0) return []
    return [-e.b / e.a]
  }
  if (e.a === 0) return []
  const d = discriminant(e)
  if (d < 0) return []
  if (d === 0) return [-e.b / (2 * e.a)]
  const r = Math.sqrt(d)
  return [(-e.b - r) / (2 * e.a), (-e.b + r) / (2 * e.a)].sort((x, y) => x - y)
}

/** Le sommet de la parabole. */
export function sommet(e: EtatFonction): { x: number; y: number } | null {
  if (e.forme !== 'second-degre' || e.a === 0) return null
  const x = -e.b / (2 * e.a)
  return { x, y: image(e, x) }
}

/* --- 3. Chimie : équilibrer une équation ------------------------------- */

/** Les atomes d'une formule simple : « Fe2O3 » → { Fe: 2, O: 3 }. */
export function atomes(formule: string): Record<string, number> {
  const compte: Record<string, number> = {}
  for (const [, symbole, nombre] of formule.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
    compte[symbole] = (compte[symbole] ?? 0) + (nombre ? Number(nombre) : 1)
  }
  return compte
}

export interface Reaction {
  id: string
  nom: string
  reactifs: string[]
  produits: string[]
  /** La réponse, en plus petits entiers : sert aux épreuves. */
  solution: number[]
  /** Ce que dit la chouette : par où commencer. */
  indice: string
}

const COMBUSTION = 'Le carbone d’abord, puis l’hydrogène, et l’oxygène en dernier.'
const RARE = 'Commencez par l’atome qui apparaît dans le moins de molécules.'

/** Quatorze réactions du collège et du lycée (21/12) : cinq tirées chaque jour. */
export const REACTIONS: Reaction[] = [
  { id: 'eau', nom: 'La formation de l’eau', reactifs: ['H2', 'O2'], produits: ['H2O'], solution: [2, 1, 2], indice: 'Comptez les atomes d’oxygène de chaque côté.' },
  { id: 'methane', nom: 'La combustion du méthane', reactifs: ['CH4', 'O2'], produits: ['CO2', 'H2O'], solution: [1, 2, 1, 2], indice: COMBUSTION },
  { id: 'ammoniac', nom: 'La synthèse de l’ammoniac', reactifs: ['N2', 'H2'], produits: ['NH3'], solution: [1, 3, 2], indice: 'Deux atomes d’azote à gauche : combien de NH₃ à droite ?' },
  { id: 'rouille', nom: 'La formation de la rouille', reactifs: ['Fe', 'O2'], produits: ['Fe2O3'], solution: [4, 3, 2], indice: 'L’oxygène va par deux à gauche, par trois à droite : visez six.' },
  { id: 'propane', nom: 'La combustion du propane', reactifs: ['C3H8', 'O2'], produits: ['CO2', 'H2O'], solution: [1, 5, 3, 4], indice: COMBUSTION },
  { id: 'ethane', nom: 'La combustion de l’éthane', reactifs: ['C2H6', 'O2'], produits: ['CO2', 'H2O'], solution: [2, 7, 4, 6], indice: 'Si l’oxygène tombe sur un demi, doublez tout.' },
  { id: 'sel', nom: 'La formation du sel', reactifs: ['Na', 'Cl2'], produits: ['NaCl'], solution: [2, 1, 2], indice: 'Le chlore va par deux : il faut deux NaCl.' },
  { id: 'magnesium', nom: 'La combustion du magnésium', reactifs: ['Mg', 'O2'], produits: ['MgO'], solution: [2, 1, 2], indice: 'Un O₂ donne deux atomes d’oxygène.' },
  { id: 'alumine', nom: 'L’oxydation de l’aluminium', reactifs: ['Al', 'O2'], produits: ['Al2O3'], solution: [4, 3, 2], indice: 'L’oxygène va par deux à gauche, par trois à droite : visez six.' },
  { id: 'eau-oxygenee', nom: 'La décomposition de l’eau oxygénée', reactifs: ['H2O2'], produits: ['H2O', 'O2'], solution: [2, 2, 1], indice: RARE },
  { id: 'zinc', nom: 'La réaction du zinc avec l’acide chlorhydrique', reactifs: ['Zn', 'HCl'], produits: ['ZnCl2', 'H2'], solution: [1, 2, 1, 1], indice: 'ZnCl₂ porte deux chlores : combien de HCl ?' },
  { id: 'chlorate', nom: 'La décomposition du chlorate de potassium', reactifs: ['KClO3'], produits: ['KCl', 'O2'], solution: [2, 2, 3], indice: 'Trois oxygènes à gauche, deux par O₂ à droite : visez six.' },
  { id: 'azote', nom: 'La formation du monoxyde d’azote', reactifs: ['N2', 'O2'], produits: ['NO'], solution: [1, 1, 2], indice: RARE },
  { id: 'chlorure-de-fer', nom: 'La formation du chlorure de fer', reactifs: ['Fe', 'Cl2'], produits: ['FeCl3'], solution: [2, 3, 2], indice: 'Le chlore va par deux à gauche, par trois à droite : visez six.' },
]

/** Les atomes de chaque côté, pour les coefficients donnés. */
export function bilan(r: Reaction, coefs: number[]): {
  symboles: string[]
  gauche: Record<string, number>
  droite: Record<string, number>
} {
  const cote = (formules: string[], decalage: number) => {
    const total: Record<string, number> = {}
    formules.forEach((f, i) => {
      for (const [s, n] of Object.entries(atomes(f))) {
        total[s] = (total[s] ?? 0) + n * (coefs[decalage + i] ?? 0)
      }
    })
    return total
  }
  const gauche = cote(r.reactifs, 0)
  const droite = cote(r.produits, r.reactifs.length)
  const symboles = [...new Set([...Object.keys(gauche), ...Object.keys(droite)])]
  return { symboles, gauche, droite }
}

const pgcd = (a: number, b: number): number => (b === 0 ? a : pgcd(b, a % b))

/** Équilibrée : autant de chaque atome des deux côtés, en plus petits entiers. */
export function estEquilibree(r: Reaction, coefs: number[]): boolean {
  if (coefs.some((c) => c < 1)) return false
  const { symboles, gauche, droite } = bilan(r, coefs)
  if (!symboles.every((s) => gauche[s] === droite[s])) return false
  return coefs.reduce(pgcd) === 1
}

/** « H2O » → « H₂O » : les indices en petits chiffres. */
export const indices = (f: string) => f.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]!)

/** « 2H₂ + O₂ → 2H₂O ». */
export function ecrireEquation(r: Reaction, coefs: number[]): string {
  const terme = (f: string, k: number) => `${k > 1 ? k : ''}${indices(f)}`
  const gauche = r.reactifs.map((f, i) => terme(f, coefs[i] ?? 1)).join(' + ')
  const droite = r.produits.map((f, i) => terme(f, coefs[r.reactifs.length + i] ?? 1)).join(' + ')
  return `${gauche} → ${droite}`
}

/* --- 4. Physique : la chute libre -------------------------------------- */

export const HAUTEURS = [5, 10, 20, 45, 80] as const
export const ASTRES = [
  { id: 'terre', nom: 'Terre', g: 9.8 },
  { id: 'lune', nom: 'Lune', g: 1.6 },
  { id: 'mars', nom: 'Mars', g: 3.7 },
  // Les planètes étudiées (28/12). Mercure n'y est pas : son g (3,70) se
  // confond avec celui de Mars, et un défi « trouvez l'astre » aurait deux
  // réponses.
  { id: 'venus', nom: 'Vénus', g: 8.9 },
  { id: 'jupiter', nom: 'Jupiter', g: 24.8 },
  { id: 'saturne', nom: 'Saturne', g: 10.4 },
] as const

export type IdDAstre = (typeof ASTRES)[number]['id']

/** La durée de la chute, sans air : t = √(2h / g). */
export function dureeDeChute(hauteur: number, g: number): number {
  return Math.sqrt((2 * hauteur) / g)
}

/** La vitesse à l'arrivée : v = g × t, en mètres par seconde. */
export function vitesseFinale(hauteur: number, g: number): number {
  return g * dureeDeChute(hauteur, g)
}

/** La hauteur déjà parcourue après t secondes : ½ g t². */
export function distanceParcourue(t: number, g: number): number {
  return 0.5 * g * t * t
}

/* --- L'écriture française des nombres ---------------------------------- */

/** « 33,3 » : une virgule, et pas de zéros inutiles. */
export function nombre(x: number, decimales = 1): string {
  return x.toLocaleString('fr-FR', { maximumFractionDigits: decimales })
}
