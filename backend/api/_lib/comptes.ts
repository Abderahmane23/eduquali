/**
 * Créer, modifier et supprimer un compte, par l'équipe (23/12).
 *
 * --- Ce qui existait --------------------------------------------------------
 *
 * L'équipe lisait une fiche, suspendait un compte et remettait un mot de passe
 * provisoire. Un compte ouvert par erreur, un doublon, un numéro mal saisi ou
 * une école à inscrire par téléphone demandaient d'écrire dans la base.
 *
 * --- Ce qu'une suppression emporte ------------------------------------------
 *
 * Dans la base, tout suit le compte : supprimer un professeur efface ses
 * cours, donc ceux que des élèves ont payés ; supprimer un élève efface ses
 * achats et ses présences. Un compte qui porte de l'argent ne se supprime donc
 * pas : il se suspend. La suppression sert aux comptes ouverts par erreur, aux
 * doublons et aux essais.
 *
 * --- Ce qui ne passe pas par ici --------------------------------------------
 *
 * Les comptes de l'équipe. Ils se créent par un script, avec la clé de
 * service, et ne se modifient ni ne se suppriment depuis le panneau : un
 * membre de l'équipe ne peut pas en écarter un autre, ni s'en fabriquer un.
 *
 * Fonctions pures : la base est lue dans les routes.
 */

/** Les comptes que l'équipe crée depuis le panneau. Pas `ADMIN` : voir l'en-tête. */
export const ROLES_CREABLES = ['STUDENT', 'TEACHER', 'INSTITUTION'] as const
export type RoleCreable = (typeof ROLES_CREABLES)[number]

export function estUnRoleCreable(valeur: unknown): valeur is RoleCreable {
  return (ROLES_CREABLES as readonly unknown[]).includes(valeur)
}

export const TYPES_D_ETABLISSEMENT = [
  'SCHOOL',
  'HIGH_SCHOOL',
  'UNIVERSITY',
  'INSTITUTE',
  'TRAINING_CENTER',
  'OTHER',
] as const

export function typeDEtablissement(valeur: unknown): (typeof TYPES_D_ETABLISSEMENT)[number] {
  return (TYPES_D_ETABLISSEMENT as readonly unknown[]).includes(valeur)
    ? (valeur as (typeof TYPES_D_ETABLISSEMENT)[number])
    : 'SCHOOL'
}

export const NOM_MAX = 60

/**
 * Un prénom, un nom ou une ville, tels qu'on les écrit dans la base.
 *
 * Les espaces en trop partent ; un texte vide ou trop long est refusé (nul).
 */
export function nomPropre(brut: unknown, max = NOM_MAX): string | null {
  if (typeof brut !== 'string') return null
  const texte = brut.replace(/\s+/g, ' ').trim()
  return texte.length >= 1 && texte.length <= max ? texte : null
}

/** Neuf chiffres, sans indicatif : la forme que la base exige (0054). */
export function numeroRecevable(numero: string): boolean {
  return /^[0-9]{9}$/.test(numero)
}

export const MOTIF_MIN = 10
export const MOTIF_MAX = 500

/** Le motif d'une modification ou d'une suppression : il part au journal. */
export function motifRecevable(motif: unknown): motif is string {
  if (typeof motif !== 'string') return false
  const texte = motif.trim()
  return texte.length >= MOTIF_MIN && texte.length <= MOTIF_MAX
}

/** Ce qu'un compte porte, compté avant de décider d'une suppression. */
export interface Attaches {
  /** Cours vidéo payés par cet élève. */
  achatsPayes: number
  /** Places confirmées de cet élève dans des cours en direct. */
  placesConfirmees: number
  /** Ce que ce professeur a gagné, retiré ou demandé, en francs. */
  revenusGnf: number
  /** Places et cours vendus par ce professeur. */
  ventes: number
  /** Factures de cet établissement. */
  factures: number
}

export const SANS_ATTACHES: Attaches = {
  achatsPayes: 0,
  placesConfirmees: 0,
  revenusGnf: 0,
  ventes: 0,
  factures: 0,
}

/** Ce compte porte-t-il de l'argent ? */
export function porteDeLArgent(attaches: Attaches): boolean {
  return (
    attaches.achatsPayes > 0
    || attaches.placesConfirmees > 0
    || attaches.revenusGnf > 0
    || attaches.ventes > 0
    || attaches.factures > 0
  )
}

/**
 * Les clés du dépôt à retirer avec un compte : celles de ses pièces
 * d'identité. Sans doublon, et sans les lignes dont le fichier n'a jamais
 * été déposé (24/12).
 */
export function clesDesPieces(pieces: readonly { storage_path?: unknown }[]): string[] {
  const cles = new Set<string>()
  for (const piece of pieces) {
    const cle = typeof piece.storage_path === 'string' ? piece.storage_path.trim() : ''
    if (cle !== '') cles.add(cle)
  }
  return [...cles]
}

/**
 * Pourquoi ce compte ne se supprime pas, ou nul s'il peut l'être.
 *
 * `confirmation` : le numéro du compte, retapé par l'opérateur. Une ligne
 * voisine dans une liste ne se supprime pas d'un clic.
 */
export function refusDeSuppression(input: {
  cible: string
  operateur: string
  role: string
  numero: string | null
  confirmation: string
  attaches: Attaches
}): { code: 400 | 409; message: string } | null {
  if (input.cible === input.operateur) {
    return { code: 409, message: 'Un compte ne se supprime pas lui-même.' }
  }
  if (input.role === 'ADMIN') {
    return { code: 409, message: 'Un compte de l’équipe ne se supprime pas ici.' }
  }
  if (porteDeLArgent(input.attaches)) {
    return {
      code: 409,
      message:
        'Ce compte porte des paiements : le supprimer les effacerait, avec les cours et les présences qui en dépendent. '
        + 'Suspendez-le.',
    }
  }
  const attendu = (input.numero ?? '').replace(/\D/g, '')
  if (attendu === '' || input.confirmation.replace(/\D/g, '') !== attendu) {
    return { code: 400, message: 'Retapez le numéro du compte pour confirmer la suppression.' }
  }
  return null
}

/** Pourquoi ce compte ne se modifie pas, ou nul s'il peut l'être. */
export function refusDeModification(role: string): { code: 409; message: string } | null {
  return role === 'ADMIN'
    ? { code: 409, message: 'Un compte de l’équipe ne se modifie pas ici.' }
    : null
}
