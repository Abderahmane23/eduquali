/**
 * Les bornes d'un prix saisi à la main par un professeur (A5).
 *
 * --- Ce que ces quatre nombres remplacent --------------------------------
 *
 * Ils vivaient à cinq endroits qui ne se parlaient pas, et trois d'entre eux
 * étaient faux : le téléphone ne posait **aucun** maximum sur un cours
 * vidéo, cet écran-ci n'en posait **aucun** sur une séance, et le téléphone
 * refusait le zéro que le serveur accepte.
 *
 * A5 demande d'afficher la part du professeur *en direct*, pendant la
 * frappe. C'est ce qui rend la divergence coûteuse : on tape 5 000 000,
 * l'écran annonce « il vous revient 4 000 000 GNF », puis le serveur refuse.
 * Le chiffre rassurait au moment où il était faux.
 *
 * --- Le zéro, et pourquoi seulement pour une vidéo -----------------------
 *
 * Un cours vidéo peut valoir zéro : un cours offert fait venir du monde sur
 * les suivants. Une séance en direct, non — elle coûte une salle de
 * visioconférence à chaque fois, et quinze places offertes se remplissent
 * sans que personne vienne.
 *
 * Tenus par `shared/formules/formules.json` ; `prix.test.ts` les y compare,
 * comme le font les épreuves jumelles du serveur et du téléphone.
 */

export const PRIX_COURS_VIDEO = { minGnf: 0, maxGnf: 2_000_000 } as const

export const PRIX_SEANCE_DIRECT = { minGnf: 1000, maxGnf: 1_000_000 } as const

export interface Bornes {
  readonly minGnf: number
  readonly maxGnf: number
}

/**
 * Ce qui cloche avec ce prix, en une phrase. `null` = il passe.
 *
 * La phrase nomme la borne franchie **avec son montant**. « Prix invalide »
 * oblige à deviner laquelle des deux, et à retaper au hasard.
 */
export function prixHorsBornes(montant: number, bornes: Bornes): string | null {
  if (!Number.isInteger(montant)) {
    return 'Le prix doit être un nombre entier de francs.'
  }
  if (montant < bornes.minGnf) {
    return bornes.minGnf === 0
      ? 'Le prix ne peut pas être négatif.'
      : `Le prix minimum est de ${bornes.minGnf.toLocaleString('fr-FR')} GNF.`
  }
  if (montant > bornes.maxGnf) {
    return `Le prix maximum est de ${bornes.maxGnf.toLocaleString('fr-FR')} GNF.`
  }
  return null
}
