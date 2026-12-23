/**
 * La vérification des pièces d'un professeur, par l'équipe (22/12).
 *
 * --- Ce qui manquait --------------------------------------------------------
 *
 * Un cours en direct ne se lance qu'avec une identité et un diplôme vérifiés
 * (`piecesManquantes`, 16/12), et rien ne les vérifiait : ni écran, ni route.
 * Le professeur déposait ses pièces, lisait « reçu, en attente de
 * vérification », et l'attente ne finissait que si quelqu'un écrivait le
 * statut à la main dans la base.
 *
 * --- La règle ---------------------------------------------------------------
 *
 * L'équipe tranche PIÈCE PAR PIÈCE : une photo floue se refuse sans renvoyer
 * tout le dossier. Le statut du professeur se déduit ensuite de ses pièces :
 *
 *   * l'identité tient à trois pièces (recto, verso, photo de lui) ;
 *   * le diplôme à une seule ;
 *   * le CV ne vérifie rien : il se lit, il ne se tranche pas.
 *
 * --- Ce qu'on ne retire jamais ---------------------------------------------
 *
 * Un professeur déjà vérifié le reste. Des comptes l'ont été à la main avant
 * ce panneau, sans que leurs pièces portent « VERIFIED » : recalculer leur
 * statut d'après leurs pièces les aurait dégradés au premier dépôt, et leurs
 * cours en direct se seraient fermés sans que personne n'ait rien décidé.
 *
 * Retirer une vérification est donc un acte à part (23/12), décidé par
 * l'équipe et motivé : il porte sur l'identité ou sur le diplôme, pas sur une
 * pièce. Les comptes vérifiés à la main n'ont aucune pièce « VERIFIED » à
 * refuser ; le statut du professeur, lui, existe toujours.
 *
 * Fonctions pures : la base est lue ailleurs.
 */

export const PIECES_D_IDENTITE = ['ID_FRONT', 'ID_BACK', 'SELFIE'] as const
export const PIECES_DU_DIPLOME = ['DIPLOMA'] as const

/** Le statut de confiance d'un professeur, pour l'identité ou le diplôme. */
export type Confiance = 'NONE' | 'PENDING' | 'VERIFIED' | 'REJECTED'

export interface Piece {
  type: string
  status: string
}

/** Le groupe qu'une pièce fait avancer ; le CV n'en fait avancer aucun. */
export function groupeDe(type: string): 'identite' | 'diplome' | null {
  if ((PIECES_D_IDENTITE as readonly string[]).includes(type)) return 'identite'
  if ((PIECES_DU_DIPLOME as readonly string[]).includes(type)) return 'diplome'
  return null
}

/**
 * Le statut d'un groupe, d'après ses pièces.
 *
 * Vérifié quand TOUTES ses pièces le sont ; refusé dès qu'une l'est ; en
 * attente dès qu'une est reçue. Et vérifié une fois, vérifié toujours : voir
 * l'en-tête.
 */
export function confiance(
  actuel: string,
  pieces: readonly Piece[],
  groupe: readonly string[],
): Confiance {
  if (actuel === 'VERIFIED') return 'VERIFIED'
  const duGroupe = pieces.filter((piece) => groupe.includes(piece.type))
  const verifiee = (type: string) =>
    duGroupe.some((piece) => piece.type === type && piece.status === 'VERIFIED')
  if (groupe.every(verifiee)) return 'VERIFIED'
  if (duGroupe.some((piece) => piece.status === 'REJECTED')) return 'REJECTED'
  if (duGroupe.some((piece) => piece.status === 'UPLOADED' || piece.status === 'VERIFIED')) {
    return 'PENDING'
  }
  return 'NONE'
}

/** Ce qui se vérifie chez un professeur, et ce qui se retire. */
export type Groupe = 'identite' | 'diplome'

export const PIECES_DU_GROUPE: Readonly<Record<Groupe, readonly string[]>> = {
  identite: PIECES_D_IDENTITE,
  diplome: PIECES_DU_DIPLOME,
}

/** La colonne de `teachers` qui porte le statut de chaque groupe. */
export const COLONNE_DU_GROUPE: Readonly<Record<Groupe, 'identity_status' | 'diploma_status'>> = {
  identite: 'identity_status',
  diplome: 'diploma_status',
}

export function estUnGroupe(valeur: unknown): valeur is Groupe {
  return valeur === 'identite' || valeur === 'diplome'
}

/** Le nom d'une pièce dans une phrase adressée au professeur. */
export const NOM_DE_LA_PIECE: Readonly<Record<string, string>> = {
  ID_FRONT: 'Le recto de votre pièce d’identité',
  ID_BACK: 'Le verso de votre pièce d’identité',
  SELFIE: 'Votre photo',
  DIPLOMA: 'Votre diplôme',
  CV: 'Votre CV',
}

/** La longueur d'un motif de refus : assez pour être utile, pas un roman. */
export const MOTIF_MIN = 10
export const MOTIF_MAX = 300

/**
 * Le motif d'un refus est-il recevable ?
 *
 * Obligatoire : « refusé » sans raison renvoie le professeur redéposer la
 * même photo. Un mot ne suffit pas non plus (« flou » : quelle partie ?).
 */
export function motifRecevable(motif: string | undefined): motif is string {
  const texte = (motif ?? '').trim()
  return texte.length >= MOTIF_MIN && texte.length <= MOTIF_MAX
}

export interface Message {
  title: string
  body: string
}

/** Ce qu'on écrit au professeur quand une de ses pièces est refusée. */
export function messageDeRefus(type: string, motif: string): Message {
  const piece = NOM_DE_LA_PIECE[type] ?? 'Une pièce de votre dossier'
  const raison = motif.trim().replace(/[.\s]+$/, '')
  return {
    title: 'Une pièce de votre dossier est à reprendre',
    body: `${piece} : ${raison}. Déposez-la de nouveau depuis votre dossier.`,
  }
}

/**
 * Ce qu'on écrit au professeur quand l'équipe retire une vérification.
 *
 * Le motif d'abord, puis ce qu'il peut faire : ses cours en direct sont
 * fermés tant que l'identité et le diplôme ne sont pas vérifiés tous les deux.
 */
export function messageDeRetrait(groupe: Groupe, motif: string): Message {
  const raison = motif.trim().replace(/[.\s]+$/, '')
  return groupe === 'identite'
    ? {
        title: 'Votre identité n’est plus vérifiée',
        body: `${raison}. Déposez de nouveau vos pièces d’identité depuis votre dossier pour relancer vos cours en direct.`,
      }
    : {
        title: 'Votre diplôme n’est plus vérifié',
        body: `${raison}. Déposez de nouveau votre diplôme depuis votre dossier pour relancer vos cours en direct.`,
      }
}

/**
 * Ce qu'on écrit au professeur quand un groupe vient d'être vérifié.
 *
 * Nul quand rien ne vient de l'être : une pièce vérifiée parmi trois ne
 * mérite pas une notification, le dossier n'a pas encore changé d'état.
 * La suite dit ce qui reste pour lancer un cours en direct, parce que c'est
 * ce que la vérification ouvre.
 */
export function messageDeVerification(
  avant: { identite: string; diplome: string },
  apres: { identite: Confiance; diplome: Confiance },
): Message | null {
  const identiteVient = avant.identite !== 'VERIFIED' && apres.identite === 'VERIFIED'
  const diplomeVient = avant.diplome !== 'VERIFIED' && apres.diplome === 'VERIFIED'
  if (!identiteVient && !diplomeVient) return null
  const tout = apres.identite === 'VERIFIED' && apres.diplome === 'VERIFIED'
  if (tout) {
    return {
      title: 'Votre dossier est vérifié',
      body: 'Votre identité et votre diplôme sont vérifiés. Vous pouvez programmer vos cours en direct.',
    }
  }
  return identiteVient
    ? {
        title: 'Votre identité est vérifiée',
        body: 'Il reste votre diplôme à faire vérifier pour lancer un cours en direct.',
      }
    : {
        title: 'Votre diplôme est vérifié',
        body: 'Il reste votre identité à faire vérifier pour lancer un cours en direct.',
      }
}
