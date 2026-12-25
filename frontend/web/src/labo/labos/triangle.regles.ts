import { nombre } from '../calculs'
import { proche, type Candidat } from '../defis'
import type { Explication, Reglage } from '../explications'
import { fraction } from './droites.regles'

/**
 * Le triangle rectangle (23/12, lot 3). Programme de 10e année :
 * « Trigonométrie ».
 *
 * Un triangle ABC rectangle en C. On règle ses deux côtés de l'angle droit ;
 * l'hypoténuse, l'angle A, son sinus, son cosinus et sa tangente suivent.
 *
 *   AC : le côté adjacent à l'angle A        BC : le côté opposé
 */
export const COTE_MIN = 1
export const COTE_MAX = 12

export interface EtatTriangle {
  /** AC, le côté adjacent à l'angle A. */
  adjacent: number
  /** BC, le côté opposé à l'angle A. */
  oppose: number
}

/** Le triangle à l'ouverture : il ne réussit aucun défi (épreuve du lot 3). */
export const DEPART: EtatTriangle = { adjacent: 7, oppose: 5 }

/** L'hypoténuse AB : √(AC² + BC²). */
export const hypotenuse = (e: EtatTriangle) => Math.hypot(e.adjacent, e.oppose)

/** L'angle A, en degrés. */
export const angle = (e: EtatTriangle) => (Math.atan2(e.oppose, e.adjacent) * 180) / Math.PI

export const sinus = (e: EtatTriangle) => e.oppose / hypotenuse(e)
export const cosinus = (e: EtatTriangle) => e.adjacent / hypotenuse(e)
export const tangente = (e: EtatTriangle) => e.oppose / e.adjacent

/** L'hypoténuse est-elle un nombre entier ? (3, 4, 5 et ses semblables.) */
export function entiere(e: EtatTriangle): number | null {
  const c = hypotenuse(e)
  return proche(c, Math.round(c), 1e-9) ? Math.round(c) : null
}

/** « 5 » quand elle tombe juste, « √74 ≈ 8,6 » sinon. */
export function ecrireHypotenuse(e: EtatTriangle): string {
  const juste = entiere(e)
  return juste !== null ? String(juste) : `√${e.adjacent ** 2 + e.oppose ** 2} ≈ ${nombre(hypotenuse(e), 2)}`
}

/** « 3/5 = 0,6 » quand la fraction est exacte, « 0,555 » sinon. */
export function ecrireRapport(numerateur: number, denominateur: number | null, valeur: number): string {
  if (denominateur === null) return nombre(valeur, 3)
  const f = fraction(numerateur, denominateur)
  const decimal = nombre(valeur, 3)
  return f === decimal ? f : `${f} = ${decimal}`
}

export function tousLesReglages(): EtatTriangle[] {
  const liste: EtatTriangle[] = []
  for (let adjacent = COTE_MIN; adjacent <= COTE_MAX; adjacent++) {
    for (let oppose = COTE_MIN; oppose <= COTE_MAX; oppose++) liste.push({ adjacent, oppose })
  }
  return liste
}

/** Les triangles à côtés entiers, dans les limites du labo. */
const TRIPLETS: [number, number, number][] = [
  [3, 4, 5],
  [6, 8, 10],
  [9, 12, 15],
  [5, 12, 13],
]

export function candidatsTriangle(): Candidat<EtatTriangle>[] {
  const liste: Candidat<EtatTriangle>[] = []
  const SOH = 'sin = opposé ÷ hypoténuse ; cos = adjacent ÷ hypoténuse ; tan = opposé ÷ adjacent.'
  const reglages = tousLesReglages()

  for (const cible of [20, 30, 37, 45, 53, 60, 70]) {
    const reussi = (e: EtatTriangle) => Math.abs(angle(e) - cible) <= (cible === 45 ? 1e-9 : 1)
    if (!reglages.some(reussi)) continue
    liste.push({
      genre: 'angle',
      consigne: cible === 45
        ? 'Construisez un triangle dont l’angle A mesure 45°.'
        : `Construisez un triangle dont l’angle A mesure ${cible}°, à un degré près.`,
      indice: 'tan A = opposé ÷ adjacent : un grand côté opposé ouvre l’angle.',
      reussi,
    })
  }

  for (const [n, d] of [[1, 2], [1, 1], [2, 1], [3, 4], [4, 3], [3, 1], [1, 3], [2, 3], [3, 2], [5, 12]] as const) {
    liste.push({
      genre: 'tangente',
      consigne: `Construisez un triangle où tan A = ${fraction(n, d)}.`,
      indice: 'tan A = opposé ÷ adjacent.',
      reussi: (e) => proche(tangente(e), n / d, 1e-9),
    })
  }

  // Sinus et cosinus exacts : seulement là où l'hypoténuse est entière.
  const rapports = new Set<string>()
  for (const [p, q, c] of TRIPLETS) {
    for (const [oppose, adjacent] of [[p, q], [q, p]] as const) {
      const s = fraction(oppose, c)
      if (!rapports.has(`s${s}`)) {
        rapports.add(`s${s}`)
        liste.push({
          genre: 'sinus',
          consigne: `Construisez un triangle où sin A = ${s}.`,
          indice: 'sin A = opposé ÷ hypoténuse : cherchez un triangle dont l’hypoténuse tombe juste.',
          reussi: (e) => proche(sinus(e), oppose / c, 1e-9),
        })
      }
      const k = fraction(adjacent, c)
      if (!rapports.has(`c${k}`)) {
        rapports.add(`c${k}`)
        liste.push({
          genre: 'cosinus',
          consigne: `Construisez un triangle où cos A = ${k}.`,
          indice: 'cos A = adjacent ÷ hypoténuse : cherchez un triangle dont l’hypoténuse tombe juste.',
          reussi: (e) => proche(cosinus(e), adjacent / c, 1e-9),
        })
      }
    }
  }

  for (const [p, q, c] of TRIPLETS) {
    liste.push({
      genre: 'pythagore',
      consigne: `Construisez un triangle rectangle dont l’hypoténuse mesure ${c}.`,
      indice: 'AB² = AC² + BC² : essayez deux côtés dont les carrés s’ajoutent en un carré.',
      reussi: (e) => entiere(e) === c,
    })
    for (const [connu, nom] of [[p, 'adjacent'], [q, 'adjacent'], [p, 'opposé'], [q, 'opposé']] as const) {
      liste.push({
        genre: 'cote',
        consigne: `Avec un côté ${nom} de ${connu}, obtenez une hypoténuse de ${c}.`,
        indice: 'L’autre côté est √(hypoténuse² − côté²).',
        reussi: (e) => entiere(e) === c && (nom === 'adjacent' ? e.adjacent : e.oppose) === connu,
      })
    }
  }

  liste.push(
    {
      genre: 'forme',
      seul: true,
      consigne: 'Construisez un triangle rectangle isocèle dont les côtés égaux mesurent plus de 5.',
      indice: 'Isocèle : les deux côtés de l’angle droit sont égaux, et l’angle A vaut 45°.',
      reussi: (e) => e.adjacent === e.oppose && e.adjacent > 5,
    },
    {
      genre: 'forme',
      seul: true,
      consigne: 'Construisez un triangle où sin A est plus grand que cos A, avec un côté adjacent d’au moins 6.',
      indice: SOH,
      reussi: (e) => sinus(e) > cosinus(e) + 1e-9 && e.adjacent >= 6,
    },
  )

  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_TRIANGLE = {
  adjacent: { libelle: 'Côté adjacent', lettre: 'AC', sens: 'Il touche l’angle A.' },
  oppose: { libelle: 'Côté opposé', lettre: 'BC', sens: 'Il est en face de l’angle A.' },
} satisfies Record<keyof EtatTriangle, Reglage>

/** La phrase sous le grand chiffre. */
export const SENS_DE_L_ANGLE = 'L’angle au sommet A, entre le côté adjacent et l’hypoténuse.'

export function expliquerTriangle(e: EtatTriangle): Explication {
  const juste = entiere(e)
  return {
    valeurs: [
      { nom: 'Hypoténuse', lettre: 'AB', valeur: ecrireHypotenuse(e), sens: 'Le plus long côté, en face de l’angle droit.' },
      {
        nom: 'Sinus de l’angle A',
        lettre: 'sin A',
        valeur: ecrireRapport(e.oppose, juste, sinus(e)),
        sens: 'Le côté opposé, divisé par l’hypoténuse.',
      },
      {
        nom: 'Cosinus de l’angle A',
        lettre: 'cos A',
        valeur: ecrireRapport(e.adjacent, juste, cosinus(e)),
        sens: 'Le côté adjacent, divisé par l’hypoténuse.',
      },
      {
        nom: 'Tangente de l’angle A',
        lettre: 'tan A',
        valeur: ecrireRapport(e.oppose, e.adjacent, tangente(e)),
        sens: 'Le côté opposé, divisé par le côté adjacent.',
      },
    ],
    formule: {
      mots: 'Hypoténuse au carré = côté adjacent au carré + côté opposé au carré.',
      lettres: 'AB² = AC² + BC²',
    },
  }
}
