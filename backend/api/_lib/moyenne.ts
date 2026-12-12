/**
 * La moyenne d'un élève, et pourquoi elle n'est pas une moyenne de notes.
 *
 * --- La faute qu'on peut commettre ici -----------------------------------
 *
 * Deux façons de moyenner, et une seule est juste :
 *
 *   * **le rapport des sommes** — `somme(score) / somme(barème)`. C'est la
 *     moyenne pondérée par le barème, celle que fait un bulletin.
 *   * **la moyenne des rapports** — `moyenne(score / barème)`. Elle traite un
 *     devoir sur 5 comme un devoir sur 20.
 *
 * Elles ne divergent pas un peu : 18/20 et 1/5 donnent **19/25 = 15,2/20** par
 * la première, et **7,0/20** par la seconde. Un élève qui a réussi son grand
 * devoir et raté une interrogation passe de 15 à 7.
 *
 * Et la faute va **au détriment de l'enfant** dès que les petits barèmes sont
 * les moins réussis — ce qui est le cas courant : une interrogation surprise
 * se rate plus souvent qu'un devoir préparé.
 *
 * --- Pourquoi un module, pour six lignes --------------------------------
 *
 * Parce que c'est éprouvable, et que l'erreur est invisible : les deux
 * formules rendent le même nombre quand tous les barèmes sont égaux, ce qui
 * est le cas de tous les jeux d'essai qu'on écrit sans y penser. Il faut
 * **choisir** un cas où elles diffèrent pour voir laquelle est écrite, et
 * c'est exactement ce que fait `moyenne.test.ts`.
 */

/** Une note, avec son barème. */
export type NoteChiffree = { score: number; maxScore: number }

/** Le total obtenu, et le total possible. */
export function cumul(notes: readonly NoteChiffree[]): {
  earned: number
  outOf: number
} {
  let earned = 0
  let outOf = 0
  for (const note of notes) {
    // Un barème nul ou absent ne compte pas : il n'ajoute rien au numérateur
    // et il ferait diviser par zéro. Une note sur zéro n'est pas une note.
    if (!Number.isFinite(note.maxScore) || note.maxScore <= 0) continue
    if (!Number.isFinite(note.score)) continue
    earned += note.score
    outOf += note.maxScore
  }
  return { earned, outOf }
}

/**
 * La moyenne sur vingt, ou `null`.
 *
 * `null` et non `0` quand il n'y a aucune note : « 0/20 » dirait qu'un enfant
 * a tout raté alors qu'il n'a rien rendu. C'est la même règle que partout
 * ailleurs dans ce produit — un échec et un vide ne se confondent pas.
 *
 * Arrondie au centième, parce qu'un bulletin guinéen s'écrit « 13,75 ».
 */
export function moyenneSur20(notes: readonly NoteChiffree[]): number | null {
  const { earned, outOf } = cumul(notes)
  if (outOf <= 0) return null
  return Math.round((earned / outOf) * 2000) / 100
}
