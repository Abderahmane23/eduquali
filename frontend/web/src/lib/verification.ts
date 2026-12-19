/**
 * Ce qui a été contrôlé sur un professeur, dit en une mention (19/12).
 *
 * Le site promet « Identité et diplôme vérifiés » lorsque ces contrôles ont
 * été effectués. La mention ne dit donc que ce qui l'a été : un « Vérifié »
 * posé sur la seule pièce d'identité laissait croire au diplôme.
 */
export function mentionDeVerification(badges: {
  identity: boolean
  diploma: boolean
}): string {
  if (badges.identity && badges.diploma) return 'Identité et diplôme vérifiés'
  if (badges.identity) return 'Identité vérifiée'
  return 'Diplôme vérifié'
}
