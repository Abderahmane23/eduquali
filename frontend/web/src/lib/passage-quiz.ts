import { ApiError } from '../api/client'

/**
 * Un quiz qui survit à une coupure de réseau (lot 2, 25/12).
 *
 * Demande du propriétaire : « au lancement d'un quiz, il doit entièrement être
 * téléchargé pour éviter une interruption lorsque le réseau est défaillant,
 * avec une stratégie de récupération et de synchronisation ».
 *
 * --- Ce qui est téléchargé, et ce qui ne l'est pas -----------------------
 *
 * Le quiz arrive en entier à l'ouverture : toutes les questions, toutes les
 * réponses possibles, et les images (préchargées). Les BONNES réponses, non :
 * elles restent sur le serveur, qui corrige chaque étape. Les envoyer avec le
 * quiz, ce serait les donner à quiconque ouvre les outils du navigateur.
 *
 * --- Quand le réseau tombe en plein quiz ---------------------------------
 *
 * La réponse est gardée sur l'appareil, et l'élève passe à la question
 * suivante : « Réponse gardée. La correction s'affichera dès que le réseau
 * revient. » Les réponses en attente partent dans l'ordre, au retour du
 * réseau, au prochain envoi réussi, ou toutes les vingt secondes. Le serveur
 * ne compte que la première réponse à chaque étape : renvoyer deux fois ne
 * change rien.
 *
 * --- Quand on ferme l'onglet ----------------------------------------------
 *
 * Le passage est gardé (la question en cours, ce qui a été répondu, ce qui
 * attend) : rouvrir le quiz reprend à la question où l'on s'était arrêté.
 * Une fois tout envoyé et le résultat affiché, la copie s'efface.
 */

export type StatutDePassage = 'juste' | 'fausse' | 'manquee' | 'attente'

export interface Passage {
  question: string
  statut: StatutDePassage
  choisies: string[]
  correctes: string[]
  /** L'explication du professeur, quand il en a écrit une (lot 3). */
  explication?: string | null
}

export interface ReponseEnAttente {
  etapeId: string
  /** Le rang de la ligne dans `parcours`, à remplacer une fois corrigée. */
  rang: number
  envoi: string[]
  expire: boolean
  /** Les libellés des réponses de l'étape, pour écrire la correction en mots. */
  noms: Record<string, string>
}

export interface PassageGarde {
  index: number
  parcours: Passage[]
  attente: ReponseEnAttente[]
  points: number
  /** Quand la copie a été écrite. */
  t: number
}

const cle = (compte: string, quizId: string) => `quiz-passage:${compte}:${quizId}`
/** Au-delà d'une semaine, un passage commencé est oublié. */
const DUREE_MAX = 7 * 24 * 3600 * 1000

export function lirePassage(compte: string, quizId: string): PassageGarde | null {
  try {
    const brut = window.localStorage.getItem(cle(compte, quizId))
    if (!brut) return null
    const p = JSON.parse(brut) as PassageGarde
    if (!Array.isArray(p.parcours) || !Array.isArray(p.attente) || typeof p.index !== 'number') return null
    if (Date.now() - (p.t ?? 0) > DUREE_MAX && p.attente.length === 0) return null
    return p
  } catch {
    return null
  }
}

export function garderPassage(compte: string, quizId: string, p: Omit<PassageGarde, 't'>): void {
  try {
    window.localStorage.setItem(cle(compte, quizId), JSON.stringify({ ...p, t: Date.now() }))
  } catch {
    /* sans stockage, le quiz marche ; il ne se reprendra simplement pas */
  }
}

export function oublierPassage(compte: string, quizId: string): void {
  try {
    window.localStorage.removeItem(cle(compte, quizId))
  } catch {
    /* rien à oublier */
  }
}

/**
 * Une coupure, et non un refus du serveur.
 *
 * `appel` rend une `ApiError` sans statut quand `fetch` lui-même a échoué : le
 * serveur n'a rien reçu. Un refus (403, 409…) a un statut : c'est une vraie
 * réponse, qu'on affiche et qu'on ne rejoue pas.
 */
export function estUneCoupure(cause: unknown): boolean {
  if (cause instanceof ApiError) return cause.status === undefined
  return cause instanceof TypeError
}

/** La correction du serveur, écrite en mots avec les libellés de l'étape. */
export function enMots(
  correctes: (string | { libelle: string; paire: string })[],
  noms: Record<string, string>,
): string[] {
  return correctes.map((v) => (typeof v === 'string' ? (noms[v] ?? '?') : `${v.libelle} → ${v.paire}`))
}

/**
 * Envoie les réponses en attente, dans l'ordre. S'arrête à la première
 * coupure : la suite attendra le prochain essai. Rend ce qui a changé.
 */
export async function envoyerLesReponses(
  attente: ReponseEnAttente[],
  corriger: (r: ReponseEnAttente) => Promise<{
    juste: boolean
    correctes: (string | { libelle: string; paire: string })[]
    pointsGagnes?: number
    explication?: string | null
  }>,
): Promise<{
  restent: ReponseEnAttente[]
  corrigees: { rang: number; statut: StatutDePassage; correctes: string[]; explication?: string | null }[]
  points: number
}> {
  const corrigees: { rang: number; statut: StatutDePassage; correctes: string[]; explication?: string | null }[] = []
  let points = 0
  for (let i = 0; i < attente.length; i++) {
    const r = attente[i]!
    try {
      const resultat = await corriger(r)
      corrigees.push({
        rang: r.rang,
        statut: r.expire && r.envoi.length === 0 ? 'manquee' : resultat.juste ? 'juste' : 'fausse',
        correctes: enMots(resultat.correctes, r.noms),
        explication: resultat.explication ?? null,
      })
      if (resultat.pointsGagnes) points = resultat.pointsGagnes
    } catch (cause) {
      if (estUneCoupure(cause)) return { restent: attente.slice(i), corrigees, points }
      // Un refus (le quiz a fermé, l'étape a disparu) : la réponse ne
      // partira jamais. On ne la rejoue pas, et elle compte non répondue.
      corrigees.push({ rang: r.rang, statut: 'manquee', correctes: [] })
    }
  }
  return { restent: [], corrigees, points }
}
