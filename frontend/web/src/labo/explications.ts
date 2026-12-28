import {
  ASTRES,
  discriminant,
  dureeDeChute,
  nombre,
  R2,
  racines,
  sommet,
  tensionR1,
  vitesseFinale,
  type EtatFonction,
  type EtatOhm,
} from './calculs'

/**
 * Ce qu'un labo calcule, dit en mots avant d'être mis en formule (25/12).
 *
 * Demande du propriétaire : une ligne comme « sin A = 0,581 · cos A = 0,814 »
 * ou « R = v² × sin(2θ) ÷ g » fait fuir celui qui arrive. Trois règles, donc,
 * que l'épreuve `explications.test.ts` tient pour tous les labos :
 *
 *   1. chaque valeur a un nom en mots, et une phrase qui dit ce qu'elle veut
 *      dire ; sa lettre du cours (« θ », « U₁ ») ne vient qu'après le nom ;
 *   2. la formule vient après les valeurs, et d'abord en mots ;
 *   3. la formule en lettres, celle du cahier, n'est que sa seconde ligne.
 *
 * Les phrases vivent ici et dans les fichiers de règles, jamais dans les
 * vues : elles se relisent d'un trait, et se vérifient sans navigateur.
 */
export interface Valeur {
  nom: string
  /** La lettre du cours (« θ », « U₁ ») : elle suit le nom, entre parenthèses. */
  lettre?: string
  valeur: string
  /** Ce que cette valeur veut dire, ou comment on l'obtient, sans symbole. */
  sens: string
}

export interface Formule {
  /** La règle, avec les noms des valeurs. */
  mots: string
  /** La même, comme on la note en classe. */
  lettres?: string
  /** Le calcul posé avec les nombres de l'écran. */
  ici?: string
}

export interface Explication {
  valeurs: Valeur[]
  formule?: Formule
}

/** Un réglage : son nom, sa lettre, et la phrase posée sous lui. */
export interface Reglage {
  libelle: string
  lettre?: string
  sens?: string
}

const moins = (texte: string) => texte.replace('-', '−')

/* --- 1. Le circuit ---------------------------------------------------------- */

export const REGLAGES_OHM = {
  tension: { libelle: 'Tension du générateur', lettre: 'U', sens: 'Ce qui pousse le courant dans le circuit.' },
  r1: { libelle: 'Première résistance', lettre: 'R₁', sens: 'Elle freine le courant : plus elle est grande, moins il en passe.' },
} satisfies Record<string, Reglage>

/** La phrase sous le grand chiffre du circuit. */
export const SENS_DE_L_INTENSITE = 'L’intensité est la quantité de courant qui traverse le circuit.'

export function expliquerOhm(e: EtatOhm): Explication {
  return {
    valeurs: [
      { nom: 'Seconde résistance', lettre: 'R₂', valeur: `${R2} Ω`, sens: 'Elle ne se règle pas. Le courant la traverse aussi.' },
      {
        nom: 'Tension aux bornes de la première résistance',
        lettre: 'U₁',
        valeur: `${nombre(tensionR1(e), 2)} V`,
        sens: 'La part de la tension du générateur que prend cette résistance.',
      },
    ],
    formule: {
      mots: 'Intensité = tension du générateur ÷ somme des deux résistances.',
      lettres: 'I = U ÷ (R₁ + R₂)',
    },
  }
}

/* --- 2. Les fonctions ------------------------------------------------------- */

export function reglagesFonction(forme: EtatFonction['forme']): Record<'a' | 'b' | 'c', Reglage> {
  if (forme === 'affine') {
    return {
      a: { libelle: 'Coefficient directeur', lettre: 'a', sens: 'De combien la droite monte quand on avance de 1 vers la droite. Négatif, elle descend.' },
      b: { libelle: 'Ordonnée à l’origine', lettre: 'b', sens: 'La hauteur où la droite coupe l’axe vertical.' },
      c: { libelle: 'Constante', lettre: 'c' },
    }
  }
  return {
    a: { libelle: 'Coefficient de x²', lettre: 'a', sens: 'Positif, la parabole s’ouvre vers le haut ; négatif, vers le bas.' },
    b: { libelle: 'Coefficient de x', lettre: 'b', sens: 'Il déplace le sommet de la parabole.' },
    c: { libelle: 'Constante', lettre: 'c', sens: 'La hauteur où la courbe coupe l’axe vertical.' },
  }
}

/** La phrase sous l'écriture de la fonction : ce que fait sa courbe. */
export function decrireFonction(e: EtatFonction): string {
  if (e.forme === 'affine') {
    if (e.a !== 0) return `Sa courbe est une droite : elle ${e.a > 0 ? 'monte' : 'descend'}.`
    return e.b === 0
      ? 'Une droite horizontale, confondue avec l’axe des abscisses.'
      : 'Une droite horizontale : elle ne coupe pas l’axe des abscisses.'
  }
  if (e.a === 0) return 'Avec a = 0, ce n’est plus une parabole.'
  return `Sa courbe est une parabole : elle s’ouvre vers le ${e.a > 0 ? 'haut' : 'bas'}.`
}

export function expliquerFonction(e: EtatFonction): Explication {
  // Arrondi d'abord, puis « + 0 » : −b ÷ a avec b = 0 rend un zéro négatif, qui s'écrivait « −0 ».
  const ecrire = (x: number) => moins(nombre(Math.round(x * 100) / 100 + 0, 2))
  if (e.forme === 'affine') {
    const formule: Formule = { mots: 'f(x) = coefficient directeur × x + ordonnée à l’origine.', lettres: 'f(x) = ax + b' }
    if (e.a === 0) return { valeurs: [], formule }
    return {
      valeurs: [
        {
          nom: 'Racine',
          valeur: `x = ${ecrire(-e.b / e.a)}`,
          sens: 'Là où la droite coupe l’axe des abscisses : le point vert.',
        },
      ],
      formule,
    }
  }
  if (e.a === 0) return { valeurs: [] }
  const d = discriminant(e)
  const zeros = racines(e)
  const s = sommet(e)
  const valeurs: Valeur[] = [
    {
      nom: 'Discriminant',
      lettre: 'Δ',
      valeur: ecrire(d),
      sens:
        d < 0
          ? 'Négatif : la parabole ne coupe pas l’axe des abscisses.'
          : d === 0
            ? 'Nul : la parabole touche l’axe des abscisses en un seul point.'
            : 'Positif : la parabole coupe l’axe des abscisses en deux points.',
    },
    {
      nom: zeros.length > 1 ? 'Racines' : 'Racine',
      valeur: zeros.length === 0 ? 'aucune' : zeros.map(ecrire).join(' et '),
      sens: 'Là où la courbe coupe l’axe des abscisses : les points verts.',
    },
  ]
  if (s) {
    valeurs.push({
      nom: 'Sommet',
      valeur: `(${ecrire(s.x)} ; ${ecrire(s.y)})`,
      sens: `Le point le plus ${e.a > 0 ? 'bas' : 'haut'} de la parabole : le point jaune.`,
    })
  }
  return {
    valeurs,
    formule: { mots: 'Discriminant = b × b − 4 × a × c.', lettres: 'Δ = b² − 4ac' },
  }
}

/* --- 4. La chute ------------------------------------------------------------ */

export const REGLAGES_CHUTE = {
  hauteur: { libelle: 'Hauteur', lettre: 'h', sens: 'D’où la bille est lâchée.' },
  astre: { libelle: 'Astre', sens: 'Chaque astre attire plus ou moins fort.' },
  // La masse et la taille de la bille (28/12) : elles font son poids et son
  // dessin, pas la durée de sa chute.
  masse: { libelle: 'Masse de la bille', lettre: 'm', sens: 'Elle change le poids, pas la durée de la chute.' },
  diametre: { libelle: 'Diamètre de la bille', lettre: 'd' },
} satisfies Record<string, Reglage>

export const SENS_DE_LA_DUREE = 'Le temps que met la bille pour toucher le sol.'

export function expliquerChute(e: { hauteur: number; astre: string }): Explication {
  const g = ASTRES.find((a) => a.id === e.astre)?.g ?? ASTRES[0].g
  const v = vitesseFinale(e.hauteur, g)
  return {
    valeurs: [
      {
        nom: 'Pesanteur',
        lettre: 'g',
        valeur: `${nombre(g)} m/s²`,
        sens: `L’attraction de l’astre : à chaque seconde de chute, la bille gagne ${nombre(g)} m/s.`,
      },
      {
        nom: 'Durée prévue',
        lettre: 't',
        valeur: `${nombre(dureeDeChute(e.hauteur, g), 2)} s`,
        sens: 'Ce que donne le calcul, avant de lâcher la bille.',
      },
      {
        nom: 'Vitesse à l’arrivée',
        lettre: 'v',
        valeur: `${nombre(v)} m/s`,
        sens: `La vitesse de la bille quand elle touche le sol : ${nombre(v * 3.6, 0)} km/h.`,
      },
    ],
    formule: {
      mots: 'Durée = racine carrée de (2 × hauteur ÷ pesanteur).',
      lettres: 't = √(2h ÷ g)',
    },
  }
}
