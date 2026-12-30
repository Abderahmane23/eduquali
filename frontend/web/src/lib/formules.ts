import fichier from '../../../../shared/formules/formules.json'

/**
 * Les formules et les tarifs, lus dans `shared/formules/formules.json`.
 *
 * Le serveur, le téléphone, l'écran des abonnements et la page Tarifs du site
 * lisent ce même fichier : un prix changé là change partout, et la vitrine ne
 * peut pas annoncer un montant que le serveur ne demande pas (18/12).
 */
export interface FormuleDuFichier {
  code: string
  nom: string
  prixGnf: number
  quotas: Record<string, { max: number | null; periode: string }>
  questionsEnDirect: boolean
  exercicesCorriges: boolean
  /** Proposé à la vente (29/12) : un nouvel abonnement s'ajoute en le passant à `true`. */
  enVente?: boolean
}

interface Fichier {
  joursEssai: number
  commissionVente: number
  formules: FormuleDuFichier[]
  ecole: {
    prixParEleveGnf: number
    periodes: { annee: { mois: number; remise: number } }
    /** Les trois formules (29/12, 0126). */
    formules: {
      code: 'BASIC' | 'PRO' | 'ULTIME'
      nom: string
      prixParEleveGnf: number
      minimumEleves: number
      maximumEleves: number
      plafondGnf: number | null
      professeurs: number
      assistantParJour: number
      seancesParMois: number
      studioCreations: number
      attestations: boolean
      paiements: boolean
      annoncesParMois: number | null
      labosPersonnalises: number
    }[]
  }
  /** Le Studio IA du professeur (28/12). */
  studio: {
    code: 'STUDIO'
    nom: string
    prixGnf: number
    jours: number
    creationsDEssai: number
    creationsParMois: number
    labosCompris: number
    prixLaboGnf: number
  }
}

export const TARIFS = fichier as unknown as Fichier

const PERIODE: Record<string, string> = {
  jour: 'par jour',
  quinzaine: 'par quinzaine',
  mois: 'par mois',
}

/** Ce qu'une formule ouvre, mis en mots. */
export function lignesDe(formule: FormuleDuFichier): string[] {
  const dire = (
    quota: { max: number | null; periode: string },
    un: string,
    plusieurs: string,
    sansLimite: string,
  ) =>
    quota.max === null
      ? sansLimite
      : `${quota.max} ${quota.max > 1 ? plusieurs : un} ${PERIODE[quota.periode] ?? ''}`.trim()

  const lignes = [
    // Le quota ne compte que les cours gratuits ; les cours payés n'ont pas de plafond (29/12).
    dire(formule.quotas.cours!, 'cours gratuit du catalogue', 'cours gratuits du catalogue', 'Cours gratuits sans limite'),
    // « Réservation » et non « cours » (revue du 19/12) : l'abonnement ouvre
    // le droit de réserver ; la séance, elle, se paie à part.
    dire(
      formule.quotas.direct!,
      'réservation de cours en direct',
      'réservations de cours en direct',
      'Réservations de cours en direct sans limite',
    ),
    dire(formule.quotas.assistant!, 'question à l’assistant', 'questions à l’assistant', 'Assistant sans limite'),
  ]
  if (formule.questionsEnDirect) lignes.push('Questions pendant les directs')
  if (formule.exercicesCorriges) lignes.push('Exercices corrigés par le professeur')
  return lignes
}

/**
 * La commission et la part du professeur, prêtes à écrire : « 20 % » et
 * « 80 % », espace insécable comprise. Le site les cite sur la page des
 * professeurs et sur la page Tarifs ; aucune des deux ne tape le chiffre.
 */
export const POURCENT_COMMISSION = `${Math.round(TARIFS.commissionVente * 100)} %`
export const POURCENT_PROFESSEUR = `${Math.round((1 - TARIFS.commissionVente) * 100)} %`

/** Le prix d'une année pour un élève : douze mois, moins la remise. */
export const prixAnnuelParEleve = (prixMois: number = TARIFS.ecole.prixParEleveGnf): number =>
  Math.round(
    prixMois
      * TARIFS.ecole.periodes.annee.mois
      * (1 - TARIFS.ecole.periodes.annee.remise),
  )

/** Les trois abonnements des établissements (29/12, 0126), du moins cher au plus complet. */
export const FORMULES_ECOLE = TARIFS.ecole.formules

/**
 * Les services qu'un abonnement d'établissement ouvre, en lignes (29/12,
 * lot 5) : la page des tarifs et le choix de l'abonnement disent les mêmes.
 */
export function servicesDeLaFormule(f: {
  attestations: boolean
  paiements: boolean
  annoncesParMois: number | null
  labosPersonnalises: number
}): string[] {
  const lignes: string[] = []
  if (f.attestations) lignes.push('Attestations vérifiables en ligne')
  if (f.paiements) lignes.push('Suivi des paiements des apprenants (cabinets)')
  if (f.annoncesParMois === null) lignes.push('Abonnement annonces compris : 10 annonces par mois')
  else if (f.annoncesParMois > 0) {
    lignes.push(`${f.annoncesParMois} annonce${f.annoncesParMois > 1 ? 's' : ''} par mois, vue${f.annoncesParMois > 1 ? 's' : ''} par tous les élèves`)
  }
  if (f.labosPersonnalises > 0) {
    lignes.push(`${f.labosPersonnalises} labo${f.labosPersonnalises > 1 ? 's' : ''} personnalisé${f.labosPersonnalises > 1 ? 's' : ''} par EduQuali`)
  }
  return lignes
}

/**
 * Les abonnements d'élève qu'on peut acheter (29/12) : aucun depuis le
 * retrait de Découverte et d'Illimité. Les pages les lisent ici : un nouvel
 * abonnement paraît partout dès qu'il passe `enVente` dans le fichier.
 */
export const FORMULES_EN_VENTE: FormuleDuFichier[] = TARIFS.formules.filter(
  (f) => f.prixGnf > 0 && f.enVente === true,
)
