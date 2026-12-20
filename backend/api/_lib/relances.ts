/**
 * Les relances automatiques de l'élève, façon uLesson (20/12).
 *
 * --- Ce qui part, et quand ---------------------------------------------------
 *
 *   * le lendemain de l'inscription, sans aucune activité : le premier quiz ;
 *   * le samedi, si la série tient encore mais que la semaine est vide ;
 *   * le dimanche, si un examen blanc de son niveau l'attend ;
 *   * après 7 jours sans rien, une fois par semaine, pendant un mois au plus.
 *
 * Une seule relance par jour et par élève, dans cet ordre. Au-delà, l'app
 * devient un bruit qu'on coupe.
 *
 * --- Pourquoi elle ne part jamais deux fois ---------------------------------
 *
 * Même principe que `rappels.ts` : l'identifiant se DÉDUIT (élève, motif,
 * semaine). Le passage tourne tous les quarts d'heure, retrouve la même
 * relance, et la base ignore le doublon.
 *
 * Fonctions pures : l'horloge est donnée, jamais lue ici.
 */

import { lundiDe, type Serie } from './progression.ts'
import type { Examen } from './examens.ts'

export interface EleveARelancer {
  userId: string
  creeLe: Date
  derniereActivite: Date | null
  serie: Serie
  /** L'examen de son niveau, s'il y en a un publié qu'il n'a pas passé. */
  examenEnAttente: Examen | null
}

export interface Relance {
  id: string
  user_id: string
  kind: 'RELANCE'
  title: string
  body: string
  route: string
}

const HEURE = 3_600_000
const JOUR = 24 * HEURE

/** Les relances partent le matin, à 9 h (heure de Conakry, UTC). */
export function heureDesRelances(maintenant: Date): boolean {
  return maintenant.getUTCHours() === 9
}

/** Le rapport de la semaine se prépare le dimanche, à 18 h. */
export function heureDuRapport(maintenant: Date): boolean {
  return maintenant.getUTCDay() === 0 && maintenant.getUTCHours() === 18
}

export function relanceDuJour(eleve: EleveARelancer, maintenant: Date): Relance | null {
  const semaine = lundiDe(maintenant)
  const age = maintenant.getTime() - eleve.creeLe.getTime()
  const base = { user_id: eleve.userId, kind: 'RELANCE' as const }

  if (!eleve.derniereActivite && age >= 20 * HEURE && age <= 3 * JOUR) {
    return {
      ...base,
      id: `relance:premier-quiz:${eleve.userId}`,
      title: 'Votre premier quiz vous attend',
      body: 'Cinq questions pour découvrir EduQuali, et vos 80 premiers points.',
      route: '/quiz',
    }
  }

  if (maintenant.getUTCDay() === 6 && eleve.serie.enDanger) {
    const n = eleve.serie.semaines
    return {
      ...base,
      id: `relance:serie:${eleve.userId}:${semaine}`,
      title: `Votre série de ${n} semaine${n > 1 ? 's' : ''} tient jusqu’à dimanche`,
      body: 'Un quiz ou une séance d’ici dimanche soir, et elle continue.',
      route: '/quiz',
    }
  }

  if (maintenant.getUTCDay() === 0 && eleve.examenEnAttente) {
    return {
      ...base,
      id: `relance:examen:${eleve.userId}:${semaine}`,
      title: `Un examen blanc du ${eleve.examenEnAttente} vous attend`,
      body: 'Passez-le aujourd’hui : la correction et votre note sur 20 suivent aussitôt.',
      route: '/examens',
    }
  }

  if (eleve.derniereActivite && age > 7 * JOUR) {
    const silence = maintenant.getTime() - eleve.derniereActivite.getTime()
    if (silence >= 7 * JOUR && silence <= 35 * JOUR) {
      return {
        ...base,
        id: `relance:inactif:${eleve.userId}:${semaine}`,
        title: 'Vos cours vous attendent',
        body: 'Reprenez avec un quiz de cinq minutes : vos points et votre rang vous attendent.',
        route: '/quiz',
      }
    }
  }

  return null
}

/** La notification du dimanche : le rapport est prêt à partir chez les parents. */
export function notificationDuRapport(userId: string, maintenant: Date) {
  return {
    id: `rapport:${userId}:${lundiDe(maintenant)}`,
    user_id: userId,
    kind: 'RAPPORT_SEMAINE' as const,
    title: 'Le rapport de votre semaine est prêt',
    body: 'Envoyez-le à vos parents en un geste, par WhatsApp.',
    route: '/rapport',
  }
}
