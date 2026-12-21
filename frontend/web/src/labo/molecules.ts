/**
 * Les modèles des molécules du labo de chimie (21/12, demande du
 * propriétaire : « chaque molécule par une forme et une couleur unique »).
 *
 * Chaque formule a sa géométrie, dessinée en boules et bâtons : l'eau est
 * coudée, le dioxyde de carbone droit, l'ammoniac en pyramide. Un solide
 * ionique (le sel, la rouille) se dessine en boules qui se touchent, sans
 * bâton. Les couleurs sont celles des modèles moléculaires des manuels
 * (blanc pour l'hydrogène, rouge pour l'oxygène, noir pour le carbone…),
 * ajustées pour que le symbole écrit dans la boule se lise.
 *
 * L'état à température ambiante décide du mouvement : un gaz vole, un
 * liquide se balance, un solide reste posé et brille. Une épreuve vérifie
 * que chaque dessin porte exactement les atomes de sa formule
 * (`molecules.test.ts`) : un dessin faux enseignerait faux.
 */
export type Element = 'H' | 'C' | 'N' | 'O' | 'Na' | 'Mg' | 'Al' | 'Cl' | 'K' | 'Fe' | 'Zn'

export const ELEMENTS: Record<
  Element,
  { nom: string; couleur: string; rayon: number; /** Boule claire : le symbole s'écrit à l'encre. */ clair: boolean }
> = {
  H: { nom: 'Hydrogène', couleur: '#f1f1f5', rayon: 8, clair: true },
  C: { nom: 'Carbone', couleur: '#45454f', rayon: 12, clair: false },
  N: { nom: 'Azote', couleur: '#3050f8', rayon: 12, clair: false },
  O: { nom: 'Oxygène', couleur: '#d93025', rayon: 11.5, clair: false },
  Na: { nom: 'Sodium', couleur: '#9a4be0', rayon: 14, clair: false },
  Mg: { nom: 'Magnésium', couleur: '#6cc24a', rayon: 14, clair: true },
  Al: { nom: 'Aluminium', couleur: '#bfa6a6', rayon: 14, clair: true },
  Cl: { nom: 'Chlore', couleur: '#35c759', rayon: 13.5, clair: true },
  K: { nom: 'Potassium', couleur: '#7a35c2', rayon: 15.5, clair: false },
  Fe: { nom: 'Fer', couleur: '#e8733a', rayon: 14, clair: true },
  Zn: { nom: 'Zinc', couleur: '#666a9f', rayon: 14, clair: false },
}

export interface AtomePlace {
  el: Element
  x: number
  y: number
}

/** `[a, b, ordre]` : 1, 2 ou 3 bâtons ; 0 pour un contact ionique, sans bâton. */
export type Liaison = readonly [number, number, 0 | 1 | 2 | 3]

/** L'état à température ambiante : il décide du mouvement de la molécule. */
export type Etat = 'gaz' | 'liquide' | 'solution' | 'solide'

export interface Modele {
  atomes: AtomePlace[]
  liaisons: Liaison[]
  etat: Etat
}

/** La distance entre deux centres : un bâton visible, ou deux boules qui se touchent. */
const distance = (a: Element, b: Element, ordre: number) =>
  ELEMENTS[a].rayon + ELEMENTS[b].rayon + (ordre === 0 ? -2 : 6)

/** Un petit traceur : on part d'un atome, on en lie d'autres dans une direction. */
function dessin(premier: Element) {
  const atomes: AtomePlace[] = [{ el: premier, x: 0, y: 0 }]
  const liaisons: Liaison[] = []
  const trace = {
    /** Lie un atome à `depuis`, vers `angle` (degrés ; 0 à droite, 90 en bas). */
    lie(depuis: number, el: Element, angle: number, ordre: 0 | 1 | 2 | 3 = 1): number {
      const p = atomes[depuis]!
      const d = distance(p.el, el, ordre)
      const a = (angle * Math.PI) / 180
      atomes.push({ el, x: p.x + d * Math.cos(a), y: p.y + d * Math.sin(a) })
      liaisons.push([depuis, atomes.length - 1, ordre])
      return atomes.length - 1
    },
    fin(etat: Etat): Modele {
      return { atomes, liaisons, etat }
    },
  }
  return trace
}

/** Une chaîne en zigzag de boules qui se touchent : les oxydes métalliques. */
function zigzag(els: Element[]): Modele {
  const t = dessin(els[0]!)
  for (let i = 1; i < els.length; i++) t.lie(i - 1, els[i]!, i % 2 === 1 ? 32 : -32, 0)
  return t.fin('solide')
}

const MODELES: Record<string, () => Modele> = {
  // Les gaz à deux atomes : un, deux ou trois bâtons.
  H2: () => {
    const t = dessin('H')
    t.lie(0, 'H', 0)
    return t.fin('gaz')
  },
  O2: () => {
    const t = dessin('O')
    t.lie(0, 'O', 0, 2)
    return t.fin('gaz')
  },
  N2: () => {
    const t = dessin('N')
    t.lie(0, 'N', 0, 3)
    return t.fin('gaz')
  },
  Cl2: () => {
    const t = dessin('Cl')
    t.lie(0, 'Cl', 0)
    return t.fin('gaz')
  },
  NO: () => {
    const t = dessin('N')
    t.lie(0, 'O', 0, 2)
    return t.fin('gaz')
  },
  // L'eau est coudée : 104 degrés entre ses deux hydrogènes.
  H2O: () => {
    const t = dessin('O')
    t.lie(0, 'H', 142)
    t.lie(0, 'H', 38)
    return t.fin('liquide')
  },
  H2O2: () => {
    const t = dessin('O')
    const o = t.lie(0, 'O', 0)
    t.lie(0, 'H', 225)
    t.lie(o, 'H', 45)
    return t.fin('liquide')
  },
  // Le dioxyde de carbone est droit, avec deux doubles liaisons.
  CO2: () => {
    const t = dessin('C')
    t.lie(0, 'O', 180, 2)
    t.lie(0, 'O', 0, 2)
    return t.fin('gaz')
  },
  CH4: () => {
    const t = dessin('C')
    for (const angle of [0, 90, 180, 270]) t.lie(0, 'H', angle)
    return t.fin('gaz')
  },
  // L'ammoniac est une pyramide : trois hydrogènes du même côté.
  NH3: () => {
    const t = dessin('N')
    for (const angle of [30, 90, 150]) t.lie(0, 'H', angle)
    return t.fin('gaz')
  },
  C2H6: () => {
    const t = dessin('C')
    const c = t.lie(0, 'C', 0)
    for (const angle of [180, 90, 270]) t.lie(0, 'H', angle)
    for (const angle of [0, 90, 270]) t.lie(c, 'H', angle)
    return t.fin('gaz')
  },
  C3H8: () => {
    const t = dessin('C')
    const c2 = t.lie(0, 'C', 0)
    const c3 = t.lie(c2, 'C', 0)
    for (const angle of [180, 90, 270]) t.lie(0, 'H', angle)
    for (const angle of [90, 270]) t.lie(c2, 'H', angle)
    for (const angle of [0, 90, 270]) t.lie(c3, 'H', angle)
    return t.fin('gaz')
  },
  // L'acide chlorhydrique et le chlorure de zinc : en solution dans l'eau.
  HCl: () => {
    const t = dessin('H')
    t.lie(0, 'Cl', 0)
    return t.fin('solution')
  },
  ZnCl2: () => {
    const t = dessin('Zn')
    t.lie(0, 'Cl', 180, 0)
    t.lie(0, 'Cl', 0, 0)
    return t.fin('solution')
  },
  // Les solides ioniques : des boules qui se touchent.
  NaCl: () => {
    const t = dessin('Na')
    t.lie(0, 'Cl', 0, 0)
    return t.fin('solide')
  },
  MgO: () => {
    const t = dessin('Mg')
    t.lie(0, 'O', 0, 0)
    return t.fin('solide')
  },
  KCl: () => {
    const t = dessin('K')
    t.lie(0, 'Cl', 0, 0)
    return t.fin('solide')
  },
  FeCl3: () => {
    const t = dessin('Fe')
    for (const angle of [270, 30, 150]) t.lie(0, 'Cl', angle, 0)
    return t.fin('solide')
  },
  Fe2O3: () => zigzag(['O', 'Fe', 'O', 'Fe', 'O']),
  Al2O3: () => zigzag(['O', 'Al', 'O', 'Al', 'O']),
  // Le chlorate : un chlore et ses trois oxygènes, le potassium contre l'un d'eux.
  KClO3: () => {
    const t = dessin('Cl')
    t.lie(0, 'O', -60)
    t.lie(0, 'O', 60)
    const o = t.lie(0, 'O', 180)
    t.lie(o, 'K', 180, 0)
    return t.fin('solide')
  },
  // Les métaux : un atome, posé.
  Fe: () => dessin('Fe').fin('solide'),
  Mg: () => dessin('Mg').fin('solide'),
  Al: () => dessin('Al').fin('solide'),
  Zn: () => dessin('Zn').fin('solide'),
  Na: () => dessin('Na').fin('solide'),
}

const cache = new Map<string, Modele | null>()

/** Le modèle d'une formule, ou nul si elle n'est pas dessinée. */
export function modeleDe(formule: string): Modele | null {
  if (!cache.has(formule)) cache.set(formule, MODELES[formule]?.() ?? null)
  return cache.get(formule) ?? null
}

export const FORMULES_DESSINEES = Object.keys(MODELES)

/** Le cadre du dessin : les boules, plus une marge pour le mouvement. */
export function cadreDe(m: Modele, marge = 4): { x: number; y: number; largeur: number; hauteur: number } {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const a of m.atomes) {
    const r = ELEMENTS[a.el].rayon
    x0 = Math.min(x0, a.x - r)
    y0 = Math.min(y0, a.y - r)
    x1 = Math.max(x1, a.x + r)
    y1 = Math.max(y1, a.y + r)
  }
  return { x: x0 - marge, y: y0 - marge, largeur: x1 - x0 + 2 * marge, hauteur: y1 - y0 + 2 * marge }
}

export const MOT_DE_L_ETAT: Record<Etat, string> = {
  gaz: 'gaz',
  liquide: 'liquide',
  solution: 'en solution',
  solide: 'solide',
}

/** Mélange deux couleurs hexadécimales : `part` de la seconde. */
export function melange(a: string, b: string, part: number): string {
  const lire = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [lire(a), lire(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * part).toString(16).padStart(2, '0')).join('')}`
}
