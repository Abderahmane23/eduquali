import { nombre } from '../calculs'
import { unique, type Candidat } from '../defis'
import type { Explication, Reglage } from '../explications'

/**
 * Le tir d'un projectile (23/12, lot 1). Mécanique du lycée ; sa place exacte
 * dans le programme de Terminale reste à confirmer avec un professeur.
 *
 * On règle l'angle et la vitesse, puis on tire : la portée, la hauteur
 * atteinte et la durée du vol se calculent sans air, sur Terre.
 */
export const G = 9.8
export const ANGLES = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75] as const
export const VITESSES = [10, 15, 20, 25, 30] as const

export interface EtatProjectile {
  /** En degrés, au-dessus de l'horizontale. */
  angle: number
  /** En mètres par seconde. */
  vitesse: number
  /** Le projectile est retombé, pour ces réglages-là. */
  arrivee: boolean
}

const radians = (degres: number) => (degres * Math.PI) / 180

/** La portée : R = v² sin(2θ) ÷ g. */
export function portee(e: EtatProjectile): number {
  return (e.vitesse * e.vitesse * Math.sin(2 * radians(e.angle))) / G
}

/** La hauteur atteinte : H = v² sin²θ ÷ (2g). */
export function fleche(e: EtatProjectile): number {
  const vy = e.vitesse * Math.sin(radians(e.angle))
  return (vy * vy) / (2 * G)
}

/** La durée du vol : T = 2 v sinθ ÷ g. */
export function dureeDuVol(e: EtatProjectile): number {
  return (2 * e.vitesse * Math.sin(radians(e.angle))) / G
}

/** La position à l'instant t, en mètres. */
export function position(e: EtatProjectile, t: number): { x: number; y: number } {
  const a = radians(e.angle)
  return {
    x: e.vitesse * Math.cos(a) * t,
    y: Math.max(0, e.vitesse * Math.sin(a) * t - (G * t * t) / 2),
  }
}

export function tousLesReglages(): EtatProjectile[] {
  return ANGLES.flatMap((angle) => VITESSES.map((vitesse) => ({ angle, vitesse, arrivee: true })))
}

/** La cible fait deux mètres de large : un mètre de part et d'autre. */
export const TOLERANCE = 1

export function candidatsProjectile(): Candidat<EtatProjectile>[] {
  const liste: Candidat<EtatProjectile>[] = []
  const reglages = tousLesReglages()
  const FORMULE = 'R = v² × sin(2θ) ÷ g, avec g = 9,8 m/s².'

  // Des cibles au mètre : chacune est la portée d'au moins un réglage.
  for (const cible of unique(reglages.map((r) => Math.round(portee(r))), 0)) {
    if (cible < 5) continue
    liste.push({
      genre: 'cible',
      consigne: `Faites retomber le projectile à ${cible} m, à un mètre près.`,
      indice: FORMULE,
      reussi: (e) => e.arrivee && Math.abs(portee(e) - cible) <= TOLERANCE,
    })
  }

  for (const vitesse of VITESSES) {
    liste.push({
      genre: 'plus-loin',
      seul: true,
      consigne: `À ${vitesse} m/s, trouvez l’angle qui envoie le projectile le plus loin.`,
      indice: 'sin(2θ) est le plus grand quand 2θ = 90°.',
      reussi: (e) => e.arrivee && e.vitesse === vitesse && e.angle === 45,
    })
    for (const angle of [15, 20, 25, 30, 35, 40]) {
      liste.push({
        genre: 'meme-portee',
        consigne: `À ${vitesse} m/s, trouvez un autre angle que ${angle}° qui envoie aussi loin.`,
        indice: 'sin(2θ) prend la même valeur pour deux angles qui font 90° à eux deux.',
        reussi: (e) => e.arrivee && e.vitesse === vitesse && e.angle === 90 - angle,
      })
    }
  }

  for (const angle of [30, 45, 60]) {
    for (const vitesse of VITESSES) {
      const cible = Math.round(portee({ angle, vitesse, arrivee: true }))
      liste.push({
        genre: 'vitesse',
        consigne: `Avec un angle de ${angle}°, trouvez la vitesse qui envoie le projectile à ${cible} m.`,
        indice: 'À angle égal, la portée grandit comme le carré de la vitesse.',
        reussi: (e) => e.arrivee && e.angle === angle && Math.abs(portee(e) - cible) <= TOLERANCE,
      })
    }
  }

  for (const seuil of [5, 10, 20, 30, 40]) {
    liste.push({
      genre: 'hauteur',
      consigne: `Faites monter le projectile à plus de ${seuil} m.`,
      indice: 'H = v² × sin²θ ÷ (2g) : tirez plus vite, ou plus vers le haut.',
      reussi: (e) => e.arrivee && fleche(e) > seuil,
    })
  }

  for (const seuil of [2, 3, 4, 5]) {
    liste.push({
      genre: 'duree',
      consigne: `Faites durer le vol plus de ${seuil} secondes.`,
      indice: 'T = 2 × v × sin θ ÷ g : la durée ne dépend que de la vitesse vers le haut.',
      reussi: (e) => e.arrivee && dureeDuVol(e) > seuil,
    })
  }

  // Loin ET bas : il faut choisir le plus petit des deux angles qui conviennent.
  for (const vitesse of [20, 25, 30]) {
    const loin = Math.round(portee({ angle: 30, vitesse, arrivee: true }))
    const haut = Math.ceil(fleche({ angle: 45, vitesse, arrivee: true }))
    liste.push({
      genre: 'rasant',
      seul: true,
      consigne: `Envoyez le projectile à plus de ${loin - 2} m sans qu’il monte au-dessus de ${haut} m.`,
      indice: 'Deux angles donnent la même portée : le plus petit garde le projectile près du sol.',
      reussi: (e) => e.arrivee && portee(e) > loin - 2 && fleche(e) <= haut,
    })
  }

  // Par construction chaque consigne a son réglage ; on ne garde que celles-là.
  return liste.filter((c) => reglages.some((r) => c.reussi(r)))
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

/*
 * La force de poussée (28/12) : « il manque la force de poussée ». Le lanceur
 * pousse une balle de 0,5 kg pendant 0,1 s ; la vitesse au départ en découle,
 * v = F × Δt ÷ m. Les défis, eux, parlent toujours de vitesse.
 */
export const MASSE_DU_PROJECTILE = 0.5
export const DUREE_DE_LA_POUSSEE = 0.1
export const vitesseDeLaForce = (force: number) => (force * DUREE_DE_LA_POUSSEE) / MASSE_DU_PROJECTILE
export const forceDeLaVitesse = (vitesse: number) => (vitesse * MASSE_DU_PROJECTILE) / DUREE_DE_LA_POUSSEE
export const FORCES = VITESSES.map(forceDeLaVitesse)

export const REGLAGES_PROJECTILE = {
  angle: { libelle: 'Angle du tir', lettre: 'θ', sens: 'L’inclinaison du lancer, au-dessus du sol.' },
  force: { libelle: 'Force de poussée', lettre: 'F', sens: 'La poussée du lanceur sur la balle de 0,5 kg, pendant 0,1 s.' },
  vitesse: { libelle: 'Vitesse au départ', lettre: 'v', sens: 'Plus elle est grande, plus le projectile va loin.' },
} satisfies Record<string, Reglage>

/** La phrase sous le grand chiffre. */
export const SENS_DE_LA_PORTEE = 'La portée est la distance entre le départ et le point de chute.'

export function expliquerProjectile(e: EtatProjectile): Explication {
  return {
    valeurs: [
      { nom: 'Portée prévue', lettre: 'R', valeur: `${nombre(portee(e), 1)} m`, sens: 'Ce que donne le calcul, avant de tirer.' },
      { nom: 'Hauteur atteinte', lettre: 'H', valeur: `${nombre(fleche(e), 1)} m`, sens: 'Le point le plus haut du vol.' },
      { nom: 'Durée du vol', lettre: 'T', valeur: `${nombre(dureeDuVol(e), 2)} s`, sens: 'Le temps passé en l’air.' },
      {
        nom: 'Pesanteur',
        lettre: 'g',
        valeur: `${nombre(G)} m/s²`,
        sens: 'L’attraction de la Terre, qui ramène le projectile au sol. Le calcul se fait sans air.',
      },
    ],
    formule: {
      mots: 'Portée = vitesse au carré × sinus du double de l’angle ÷ pesanteur.',
      lettres: 'R = v² × sin(2θ) ÷ g',
    },
  }
}
