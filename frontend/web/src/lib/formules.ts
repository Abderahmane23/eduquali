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
}

interface Fichier {
  joursEssai: number
  commissionVente: number
  formules: FormuleDuFichier[]
  ecole: {
    prixParEleveGnf: number
    periodes: { annee: { mois: number; remise: number } }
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
    dire(formule.quotas.cours!, 'cours enregistré', 'cours enregistrés', 'Cours enregistrés sans limite'),
    dire(formule.quotas.direct!, 'cours en direct', 'cours en direct', 'Cours en direct sans limite'),
    dire(formule.quotas.assistant!, 'question à l’assistant', 'questions à l’assistant', 'Assistant sans limite'),
  ]
  if (formule.questionsEnDirect) lignes.push('Questions pendant les directs')
  if (formule.exercicesCorriges) lignes.push('Exercices corrigés par le professeur')
  return lignes
}

/** Le prix d'une année pour un élève : douze mois, moins la remise. */
export const prixAnnuelParEleve = (): number =>
  Math.round(
    TARIFS.ecole.prixParEleveGnf
      * TARIFS.ecole.periodes.annee.mois
      * (1 - TARIFS.ecole.periodes.annee.remise),
  )
