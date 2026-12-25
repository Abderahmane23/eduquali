import { nombre } from '../calculs'
import { proche, type Candidat } from '../defis'
import type { Explication, Reglage, Valeur } from '../explications'

/**
 * Droites et vecteurs (23/12, lot 1). Programme de 10e année : « Droites »,
 * « Coordonnées de vecteurs », « Applications affines ».
 *
 * Deux points A et B sur le quadrillage : la droite (AB), le vecteur AB, le
 * coefficient directeur, l'équation, le milieu et la longueur se lisent
 * aussitôt. Les coordonnées sont entières, de −5 à 5.
 */
export const BORNE = 5

export interface EtatDroites {
  ax: number
  ay: number
  bx: number
  by: number
}

/** Les deux points à l'ouverture : ils ne réussissent aucun défi (épreuve du lot 1). */
export const DEPART: EtatDroites = { ax: -4, ay: -1, bx: 3, by: 2 }

export const confondus = (e: EtatDroites) => e.ax === e.bx && e.ay === e.by

/** Les coordonnées du vecteur AB. */
export function vecteur(e: EtatDroites): { x: number; y: number } {
  return { x: e.bx - e.ax, y: e.by - e.ay }
}

/** Le coefficient directeur de (AB) ; nul pour une droite verticale ou sans droite. */
export function pente(e: EtatDroites): number | null {
  const v = vecteur(e)
  return v.x === 0 ? null : v.y / v.x
}

/** L'ordonnée à l'origine de (AB) ; nulle quand elle n'a pas de pente. */
export function ordonnee(e: EtatDroites): number | null {
  const a = pente(e)
  return a === null ? null : e.ay - a * e.ax
}

export function milieu(e: EtatDroites): { x: number; y: number } {
  return { x: (e.ax + e.bx) / 2, y: (e.ay + e.by) / 2 }
}

/** La longueur AB : √(Δx² + Δy²). */
export function longueur(e: EtatDroites): number {
  const v = vecteur(e)
  return Math.hypot(v.x, v.y)
}

const pgcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : pgcd(b, a % b))

/** Une fraction réduite, comme on l'écrit au collège : « 2/3 », « −1/2 », « 4 ». */
export function fraction(numerateur: number, denominateur: number): string {
  if (denominateur === 0) return '—'
  const d = pgcd(numerateur, denominateur) || 1
  let n = numerateur / d
  let q = denominateur / d
  if (q < 0) {
    n = -n
    q = -q
  }
  const signe = n < 0 ? '−' : ''
  return q === 1 ? `${signe}${Math.abs(n)}` : `${signe}${Math.abs(n)}/${q}`
}

/** « y = (2/3)x − 1 », « y = 3 », « x = 2 » : l'équation de (AB). */
export function equation(e: EtatDroites): string {
  if (confondus(e)) return 'A et B sont confondus'
  const v = vecteur(e)
  if (v.x === 0) return `x = ${String(e.ax).replace('-', '−')}`
  // b = (ay·Δx − ax·Δy) ÷ Δx : en fraction, sans arrondi.
  const b = fraction(e.ay * v.x - e.ax * v.y, v.x)
  if (v.y === 0) return `y = ${b}`
  const a = fraction(v.y, v.x)
  // Une pente en fraction se met entre parenthèses : « 2/3x » se lirait 2 ÷ 3x.
  const negatif = a.startsWith('−')
  const abs = negatif ? a.slice(1) : a
  const terme = `${negatif ? '−' : ''}${abs === '1' ? '' : abs.includes('/') ? `(${abs})` : abs}x`
  if (b === '0') return `y = ${terme}`
  return `y = ${terme} ${b.startsWith('−') ? `− ${b.slice(1)}` : `+ ${b}`}`
}

/** Tous les réglages possibles : sert aux épreuves, pas à l'écran. */
export function tousLesReglages(): EtatDroites[] {
  const liste: EtatDroites[] = []
  for (let ax = -BORNE; ax <= BORNE; ax++) {
    for (let ay = -BORNE; ay <= BORNE; ay++) {
      for (let bx = -BORNE; bx <= BORNE; bx++) {
        for (let by = -BORNE; by <= BORNE; by++) liste.push({ ax, ay, bx, by })
      }
    }
  }
  return liste
}

const ecrire = (x: number) => nombre(x, 2).replace('-', '−')
const PENTES: [number, number][] = [[-3, 1], [-2, 1], [-1, 1], [-1, 2], [1, 2], [1, 1], [2, 1], [3, 1], [2, 3], [-2, 3]]

export function candidatsDroites(): Candidat<EtatDroites>[] {
  const liste: Candidat<EtatDroites>[] = []
  const FORMULE = 'Le coefficient directeur est (y de B − y de A) ÷ (x de B − x de A).'

  for (let u = -4; u <= 4; u++) {
    for (let v = -4; v <= 4; v++) {
      if (u === 0 && v === 0) continue
      liste.push({
        genre: 'vecteur',
        consigne: `Placez A et B pour que le vecteur AB ait pour coordonnées (${ecrire(u)} ; ${ecrire(v)}).`,
        indice: 'Les coordonnées de AB sont (x de B − x de A ; y de B − y de A).',
        reussi: (e) => vecteur(e).x === u && vecteur(e).y === v,
      })
    }
  }

  for (const [n, d] of PENTES) {
    liste.push({
      genre: 'pente',
      consigne: `Tracez une droite de coefficient directeur ${fraction(n, d)}.`,
      indice: FORMULE,
      reussi: (e) => proche(pente(e) ?? NaN, n / d, 1e-9),
    })
  }

  for (const a of [-2, -1, 1, 2]) {
    for (let b = -3; b <= 3; b++) {
      const terme = a === 1 ? 'x' : a === -1 ? '−x' : `${ecrire(a)}x`
      const suite = b === 0 ? '' : b < 0 ? ` − ${-b}` : ` + ${b}`
      liste.push({
        genre: 'equation',
        consigne: `Tracez la droite d’équation y = ${terme}${suite}.`,
        indice: 'Deux points suffisent : calculez y pour x = 0, puis pour x = 1.',
        reussi: (e) => proche(pente(e) ?? NaN, a, 1e-9) && proche(ordonnee(e) ?? NaN, b, 1e-9),
      })
    }
  }

  for (const a of [-2, -1, 1, 2]) {
    for (const [px, py] of [[1, 2], [2, 3], [-1, 2], [2, -1], [-2, -3], [3, 1]] as const) {
      const b = py - a * px
      // La droite de départ : même pente, une autre ordonnée à l'origine.
      const depart = b === 0 ? 1 : 0
      const terme = a === 1 ? 'x' : a === -1 ? '−x' : `${ecrire(a)}x`
      liste.push({
        genre: 'parallele',
        consigne: `Tracez la parallèle à y = ${terme}${depart ? ' + 1' : ''} qui passe par (${ecrire(px)} ; ${ecrire(py)}).`,
        indice: 'Deux droites parallèles ont le même coefficient directeur.',
        reussi: (e) => proche(pente(e) ?? NaN, a, 1e-9) && proche(ordonnee(e) ?? NaN, b, 1e-9),
      })
    }
  }

  for (let mx = -2; mx <= 2; mx++) {
    for (let my = -2; my <= 2; my++) {
      liste.push({
        genre: 'milieu',
        consigne: `Placez A et B, distincts, pour que le milieu de [AB] soit (${ecrire(mx)} ; ${ecrire(my)}).`,
        indice: 'Le milieu a pour coordonnées la moyenne de celles de A et de B.',
        reussi: (e) => !confondus(e) && milieu(e).x === mx && milieu(e).y === my,
      })
    }
  }

  for (const k of [-4, -3, -2, 2, 3, 4]) {
    liste.push(
      {
        genre: 'verticale',
        seul: true,
        consigne: `Tracez la droite verticale d’équation x = ${ecrire(k)}.`,
        indice: 'Sur une droite verticale, tous les points ont la même abscisse.',
        reussi: (e) => !confondus(e) && e.ax === k && e.bx === k,
      },
      {
        genre: 'horizontale',
        seul: true,
        consigne: `Tracez la droite horizontale d’équation y = ${ecrire(k)}.`,
        indice: 'Sur une droite horizontale, tous les points ont la même ordonnée.',
        reussi: (e) => !confondus(e) && e.ay === k && e.by === k,
      },
    )
  }

  for (const cible of [5, 10]) {
    liste.push({
      genre: 'longueur',
      seul: true,
      consigne: `Placez A et B à ${cible} unités l’un de l’autre, sur une droite ni horizontale ni verticale.`,
      indice: 'AB² = (x de B − x de A)² + (y de B − y de A)² : cherchez deux carrés dont la somme convient.',
      reussi: (e) => vecteur(e).x !== 0 && vecteur(e).y !== 0 && proche(longueur(e), cible, 1e-9),
    })
  }

  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_DROITES = {
  ax: { libelle: 'Abscisse de A' },
  ay: { libelle: 'Ordonnée de A' },
  bx: { libelle: 'Abscisse de B' },
  by: { libelle: 'Ordonnée de B' },
} satisfies Record<keyof EtatDroites, Reglage>

/** Une phrase pour les quatre crans : elle dit le geste, puis les deux mots. */
export const SENS_DES_COORDONNEES =
  'Glissez A et B sur le quadrillage, ou réglez-les ici. L’abscisse (x) place un point de gauche à droite ; l’ordonnée (y), de bas en haut.'

/** La phrase sous l'équation. */
export function decrireDroite(e: EtatDroites): string {
  if (confondus(e)) return 'Écartez A et B : il faut deux points distincts pour tracer une droite.'
  const v = vecteur(e)
  if (v.x === 0) return 'Une droite verticale : tous ses points ont la même abscisse.'
  if (v.y === 0) return 'Une droite horizontale : tous ses points ont la même ordonnée.'
  return 'L’équation donne le y de chaque point de la droite à partir de son x.'
}

const deplacement = (n: number, plus: string, moins: string) => (n === 0 ? [] : [`${Math.abs(n)} vers ${n > 0 ? plus : moins}`])

export function expliquerDroites(e: EtatDroites): Explication {
  if (confondus(e)) return { valeurs: [] }
  const v = vecteur(e)
  const m = milieu(e)
  const chemin = [...deplacement(v.x, 'la droite', 'la gauche'), ...deplacement(v.y, 'le haut', 'le bas')].join(' et ')
  const valeurs: Valeur[] = [{ nom: 'Vecteur AB', valeur: `(${ecrire(v.x)} ; ${ecrire(v.y)})`, sens: `Pour aller de A à B : ${chemin}.` }]
  if (v.x === 0) {
    valeurs.push({ nom: 'Coefficient directeur', lettre: 'a', valeur: 'aucun', sens: 'Une droite verticale n’en a pas.' })
  } else {
    valeurs.push(
      {
        nom: 'Coefficient directeur',
        lettre: 'a',
        valeur: fraction(v.y, v.x),
        sens:
          v.y === 0
            ? 'Nul : la droite ne monte pas et ne descend pas.'
            : `Quand on avance de 1 vers la droite, la droite ${v.y * v.x > 0 ? 'monte' : 'descend'} de ${fraction(Math.abs(v.y), Math.abs(v.x))}.`,
      },
      {
        nom: 'Ordonnée à l’origine',
        lettre: 'b',
        valeur: fraction(e.ay * v.x - e.ax * v.y, v.x),
        sens: 'La hauteur où la droite coupe l’axe vertical.',
      },
    )
  }
  valeurs.push(
    { nom: 'Longueur AB', valeur: nombre(longueur(e), 2), sens: 'La distance de A à B, en carreaux.' },
    { nom: 'Milieu de [AB]', valeur: `(${ecrire(m.x)} ; ${ecrire(m.y)})`, sens: 'Le point blanc, à égale distance de A et de B.' },
  )
  return v.x === 0
    ? { valeurs }
    : { valeurs, formule: { mots: 'y = coefficient directeur × x + ordonnée à l’origine.', lettres: 'y = ax + b' } }
}
