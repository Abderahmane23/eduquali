/**
 * Le recrutement d'un professeur par une école, après « Retenir » (17/12).
 *
 * Sur le téléphone, tout ce parcours vivait sur l'appareil de l'école : le
 * salon, l'entretien, la proposition, le contrat. Rien ne remontait, et le
 * professeur ne voyait jamais le salon. Le serveur le porte désormais ; ce
 * fichier garde les règles qui s'éprouvent sans base.
 */

/** Les étapes, dans l'ordre. On avance, on ne revient pas. */
export const ETAPES = [
  'APPLICATION',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER_SENT',
  'OFFER_ACCEPTED',
  'CONTRACT_SIGNED',
  'HIRED',
] as const
export type Etape = (typeof ETAPES)[number]

/** L'étape après avoir fait `vers` : la plus avancée des deux. */
export function etapeApres(actuelle: string, vers: Etape): Etape {
  const i = ETAPES.indexOf(actuelle as Etape)
  const j = ETAPES.indexOf(vers)
  return i > j ? (actuelle as Etape) : vers
}

/** Les coordonnées restent masquées tant que le contrat n'est pas signé. */
export function coordonneesVisibles(etape: string): boolean {
  return ETAPES.indexOf(etape as Etape) >= ETAPES.indexOf('CONTRACT_SIGNED')
}

const NUMERO = /(?:\+?\d[\d .-]{7,}\d)/g
const COURRIEL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g

/**
 * Masque numéros et courriels d'un message. L'école ne contourne pas la
 * plateforme avant l'embauche, et le professeur n'est pas démarché hors
 * d'elle : c'est la règle du mobile (`contact_masker.dart`), tenue ici.
 */
export function masquerCoordonnees(texte: string): { texte: string; masque: boolean } {
  let masque = false
  const sortie = texte
    .replace(NUMERO, () => {
      masque = true
      return '••• •• •• ••'
    })
    .replace(COURRIEL, () => {
      masque = true
      return '•••@•••'
    })
  return { texte: sortie, masque }
}

/** Les frais de réussite : un mois de salaire, comme sur le mobile. */
export const fraisDeReussite = (salaireMensuel: number): number =>
  Math.max(0, Math.round(salaireMensuel))

const CONTRATS: Record<string, string> = {
  PERMANENT: 'contrat à durée indéterminée',
  FIXED_TERM: 'contrat à durée déterminée',
  HOURLY: 'contrat de vacation',
}

/** Le texte du contrat, écrit par le serveur à partir de la proposition acceptée. */
export function texteDuContrat(input: {
  reference: string
  ecole: string
  professeur: string
  poste: string
  typeContrat: string
  salaireMensuel: number
  debut: string
  dureeMois?: number | null
  essaiJours?: number | null
  horaires?: string | null
}): string {
  const date = new Date(input.debut).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const lignes = [
    `Contrat ${input.reference}`,
    '',
    `Entre ${input.ecole}, ci-après « l’établissement »,`,
    `et ${input.professeur}, ci-après « le professeur ».`,
    '',
    `Le professeur est engagé comme ${input.poste}, par ${CONTRATS[input.typeContrat] ?? 'contrat'}.`,
    `Prise de poste : le ${date}.`,
    input.dureeMois ? `Durée : ${input.dureeMois} mois.` : null,
    input.essaiJours ? `Période d’essai : ${input.essaiJours} jours.` : null,
    `Rémunération : ${input.salaireMensuel.toLocaleString('fr-FR')} GNF par mois.`,
    input.horaires ? `Horaires : ${input.horaires}.` : null,
    '',
    'Les deux parties signent ce contrat sur EduQuali. La date et le nom de',
    'chaque signataire sont enregistrés avec le contrat.',
  ]
  return lignes.filter((l) => l !== null).join('\n')
}
