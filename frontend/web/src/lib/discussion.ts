/**
 * Les messages écrits pendant un cours en direct.
 *
 * --- Le même protocole que le téléphone ---------------------------------
 *
 * `{ type: 'chat', text, from, teacher }`, par le canal de données de la
 * salle. Une classe se suit moitié sur un ordinateur, moitié sur des
 * téléphones : deux protocoles feraient deux classes.
 *
 * --- Qui parle, c'est la salle qui le dit ----------------------------------
 *
 * Un message porte `from` et `teacher`, écrits par son expéditeur. On ne les
 * croit pas : n'importe quel élève pourrait se dire professeur et donner une
 * consigne. L'identité de la connexion, elle, vient du jeton signé par le
 * serveur (`prof-…` ou `place-…`), et le nom avec elle.
 *
 * --- Éphémère, et c'est voulu ----------------------------------------------
 *
 * Rien n'est écrit en base. Le fil se lit pendant le cours ; garder les
 * messages d'une classe de mineurs serait une responsabilité, pas une
 * fonction.
 */

/** La même limite que le champ du téléphone. */
export const LONGUEUR_MESSAGE = 200
/** Ce que la page garde : une séance bavarde en tiendrait des milliers. */
export const MESSAGES_GARDES = 80

export interface MessageDeSalle {
  id: number
  auteur: string
  texte: string
  duProfesseur: boolean
  leMien: boolean
}

export interface Expediteur {
  identity: string
  name?: string
}

/** Le professeur de la séance, d'après son jeton. */
export const estLeProfesseur = (identite: string | undefined): boolean =>
  identite?.startsWith('prof-') === true

/** Un message reçu, ou `null` s'il n'y a rien à afficher. */
export function messageRecu(
  brut: { type?: unknown; text?: unknown },
  expediteur: Expediteur | undefined,
): Omit<MessageDeSalle, 'id'> | null {
  if (brut.type !== 'chat' || typeof brut.text !== 'string' || !expediteur) return null
  // Recoupé ici aussi : la limite du champ ne tient que chez qui l'affiche.
  const texte = brut.text.trim().slice(0, LONGUEUR_MESSAGE)
  if (!texte) return null
  const duProfesseur = estLeProfesseur(expediteur.identity)
  const nom = expediteur.name?.trim() ?? ''
  return {
    // Le jeton porte le nom entier, pour que le professeur appelle quelqu'un.
    // Entre élèves, le prénom suffit : la classe réunit des mineurs qui ne se
    // connaissent pas.
    auteur: duProfesseur
      ? nom || 'Le professeur'
      : nom.split(/\s+/)[0] || 'Un élève',
    texte,
    duProfesseur,
    leMien: false,
  }
}

/** Ce qui part dans la salle. `from` et `teacher` servent aux anciens APK. */
export function messageAEnvoyer(texte: string, nom: string, professeur: boolean) {
  return { type: 'chat', text: texte, from: nom, teacher: professeur }
}

/** Ajoute, sans laisser le fil grandir sans fin. */
export const ajouter = (
  fil: MessageDeSalle[],
  message: MessageDeSalle,
): MessageDeSalle[] => [...fil, message].slice(-MESSAGES_GARDES)
