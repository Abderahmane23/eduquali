/**
 * Demander à son professeur (20/12, migration 0095).
 *
 * Un élève qui attend un quiz, un cours vidéo ou une séance le dit d'un
 * geste ; le professeur en est prévenu et son tableau de bord compte les
 * demandes des trente derniers jours. Rien n'est promis à l'élève : le
 * professeur reste libre de publier ou non.
 */

export const QUOI = ['QUIZ', 'COURS_VIDEO', 'SEANCE'] as const
export type Quoi = (typeof QUOI)[number]

export function quoiValide(valeur: unknown): valeur is Quoi {
  return typeof valeur === 'string' && (QUOI as readonly string[]).includes(valeur)
}

const MOTS: Record<Quoi, { un: string; titre: string }> = {
  QUIZ: { un: 'un quiz', titre: 'Un élève attend un quiz de vous' },
  COURS_VIDEO: { un: 'un cours vidéo', titre: 'Un élève attend un cours vidéo de vous' },
  SEANCE: { un: 'une séance en direct', titre: 'Un élève attend une séance en direct' },
}

/** La notification du professeur : qui attend quoi, et rien de plus. */
export function notificationDeDemande(quoi: Quoi, prenom?: string | null): { title: string; body: string } {
  const qui = prenom && prenom.trim() !== '' ? prenom.trim() : 'Un élève'
  return {
    title: MOTS[quoi].titre,
    body: `${qui} aimerait ${MOTS[quoi].un} de vous. Vos demandes se comptent sur votre tableau de bord.`,
  }
}

/** Les demandes des trente derniers jours, par type. */
export function compterDemandes(lignes: readonly { quoi: string }[]): {
  quiz: number
  coursVideo: number
  seance: number
} {
  const compte = { quiz: 0, coursVideo: 0, seance: 0 }
  for (const ligne of lignes) {
    if (ligne.quoi === 'QUIZ') compte.quiz += 1
    else if (ligne.quoi === 'COURS_VIDEO') compte.coursVideo += 1
    else if (ligne.quoi === 'SEANCE') compte.seance += 1
  }
  return compte
}
