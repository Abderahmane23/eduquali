/**
 * Le panneau de l'équipe (23/12) : la vérification des établissements, et les
 * chiffres du tableau de bord.
 *
 * Fonctions pures : la base est lue dans les routes, l'horloge est donnée.
 */

/* --- Les établissements --------------------------------------------------- */

export const ETATS_D_ECOLE = ['PENDING', 'REJECTED', 'VERIFIED'] as const
export type EtatDEcole = (typeof ETATS_D_ECOLE)[number]

/** L'état demandé par l'écran ; la file en attente par défaut. */
export function etatDemande(brut: string | undefined): EtatDEcole {
  return (ETATS_D_ECOLE as readonly string[]).includes(brut ?? '')
    ? (brut as EtatDEcole)
    : 'PENDING'
}

/**
 * Cette décision est-elle possible depuis cet état ?
 *
 * Un établissement en attente se vérifie ou se refuse. Un établissement
 * refusé peut être vérifié plus tard, une fois sa fiche corrigée.
 *
 * Un établissement vérifié peut perdre sa vérification (23/12) : c'est un
 * refus motivé, que le responsable lit. Il revient parmi les refusés, d'où
 * il se vérifie de nouveau. Le vérifier deux fois n'a pas de sens.
 */
export function decisionPossible(actuel: string, decision: 'VERIFIED' | 'REJECTED'): boolean {
  if (actuel === 'PENDING') return true
  if (actuel === 'REJECTED') return decision === 'VERIFIED'
  if (actuel === 'VERIFIED') return decision === 'REJECTED'
  return false
}

/** Refuser un établissement vérifié, c'est lui retirer sa vérification. */
export function estUnRetrait(actuel: string, decision: 'VERIFIED' | 'REJECTED'): boolean {
  return actuel === 'VERIFIED' && decision === 'REJECTED'
}

export const MOTIF_MIN = 10
export const MOTIF_MAX = 300

/**
 * Le motif est obligatoire dans les deux sens. Refusé : l'établissement le
 * lit. Vérifié : l'équipe écrit comment elle s'en est assurée (un appel, un
 * document vu), parce qu'aucune pièce n'est déposée pour un établissement.
 */
export function motifRecevable(motif: string | undefined): motif is string {
  const texte = (motif ?? '').trim()
  return texte.length >= MOTIF_MIN && texte.length <= MOTIF_MAX
}

export interface Message {
  title: string
  body: string
}

/**
 * Ce qu'on écrit au responsable de l'établissement.
 *
 * `retrait` : l'établissement était vérifié. Lui écrire qu'il « n'a pas pu
 * être vérifié » serait faux, il l'a été.
 */
export function messagePourLEcole(
  decision: 'VERIFIED' | 'REJECTED',
  nom: string,
  motif: string,
  retrait = false,
): Message {
  const ecole = nom.trim() || 'Votre établissement'
  if (decision === 'VERIFIED') {
    // La note de vérification est interne : elle ne part pas.
    return {
      title: 'Votre établissement est vérifié',
      body: `${ecole} porte maintenant la mention « vérifié » sur EduQuali.`,
    }
  }
  const raison = motif.trim().replace(/[.\s]+$/, '')
  if (retrait) {
    return {
      title: 'Votre établissement n’est plus vérifié',
      body: `${raison}. Corrigez votre fiche, puis écrivez-nous pour une nouvelle vérification.`,
    }
  }
  return {
    title: 'Votre établissement n’a pas pu être vérifié',
    body: `${raison}. Corrigez votre fiche, puis écrivez-nous pour une nouvelle vérification.`,
  }
}

/* --- Le tableau de bord ---------------------------------------------------- */

/** Le lundi de la semaine d'une date, « AAAA-MM-JJ », en temps universel. */
export function lundiDe(date: Date): string {
  const jour = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  // getUTCDay : 0 dimanche … 6 samedi. Lundi = 1.
  const recul = (jour.getUTCDay() + 6) % 7
  jour.setUTCDate(jour.getUTCDate() - recul)
  return jour.toISOString().slice(0, 10)
}

export interface SemaineDInscriptions {
  semaine: string
  eleves: number
  professeurs: number
  ecoles: number
}

/**
 * Les inscriptions des dernières semaines, la plus ancienne d'abord.
 *
 * Toutes les semaines y sont, même vides : une colonne à zéro se lit, une
 * colonne absente fait croire que la semaine n'a pas existé.
 */
export function inscriptionsParSemaine(
  comptes: readonly { role: string; created_at: string }[],
  maintenant: Date,
  semaines = 8,
): SemaineDInscriptions[] {
  const ceLundi = new Date(`${lundiDe(maintenant)}T00:00:00Z`)
  const liste: SemaineDInscriptions[] = []
  for (let k = semaines - 1; k >= 0; k--) {
    const lundi = new Date(ceLundi)
    lundi.setUTCDate(lundi.getUTCDate() - 7 * k)
    liste.push({ semaine: lundi.toISOString().slice(0, 10), eleves: 0, professeurs: 0, ecoles: 0 })
  }
  const parSemaine = new Map(liste.map((s) => [s.semaine, s]))
  for (const compte of comptes) {
    const quand = new Date(compte.created_at)
    if (Number.isNaN(quand.getTime())) continue
    const ligne = parSemaine.get(lundiDe(quand))
    if (!ligne) continue
    if (compte.role === 'TEACHER') ligne.professeurs += 1
    else if (compte.role === 'INSTITUTION') ligne.ecoles += 1
    // Un parent ouvre le compte de son enfant : il compte parmi les élèves.
    else if (compte.role === 'STUDENT' || compte.role === 'PARENT') ligne.eleves += 1
  }
  return liste
}
