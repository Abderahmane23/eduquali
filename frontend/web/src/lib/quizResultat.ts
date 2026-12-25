/**
 * Le résultat d'un quiz, question par question (24/12).
 *
 * Deux écrans le montrent : la fin d'un passage, et « Voir le résultat » sur
 * un quiz déjà fait. Le second ne connaît que ce que le serveur a gardé :
 * juste ou faux par question. Ni les cases cochées, ni le temps écoulé.
 */
export type StatutDeQuestion = 'juste' | 'fausse' | 'manquee' | 'sans' | 'attente'

/** Une question telle que le serveur la rend pour un quiz déjà passé (`mon_resultat_du_quiz`). */
export interface EtapeDuResultat {
  position: number
  question: string
  /** Nul : l'élève n'a pas encore répondu à cette question. */
  juste: boolean | null
  /** Nulle tant que la question n'a pas de réponse : la correction ne sort qu'après. */
  correctes: string[] | null
  /** L'explication du professeur, pour une question déjà répondue (25/12). */
  explication?: string | null
}

export const LIBELLE_DU_STATUT: Record<StatutDeQuestion, string> = {
  juste: 'Juste',
  fausse: 'Faux',
  manquee: 'Temps écoulé',
  sans: 'Sans réponse',
  // Gardée sur l'appareil pendant une coupure (25/12) : elle partira au retour du réseau.
  attente: 'En attente d’envoi',
}

export const statutDe = (etape: EtapeDuResultat): StatutDeQuestion =>
  etape.juste === null ? 'sans' : etape.juste ? 'juste' : 'fausse'

/** Les trois comptes du résultat. Ils se déduisent des questions : aucun n'est tenu à part. */
export function compterResultat(etapes: EtapeDuResultat[]): { justes: number; fausses: number; sans: number } {
  const compte = { justes: 0, fausses: 0, sans: 0 }
  for (const etape of etapes) {
    const statut = statutDe(etape)
    if (statut === 'juste') compte.justes += 1
    else if (statut === 'fausse') compte.fausses += 1
    else compte.sans += 1
  }
  return compte
}
