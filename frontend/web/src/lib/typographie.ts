/**
 * Les espaces insécables du français, posées une fois pour tous les textes
 * qui passent par ici (le site public, puis les bulles de la chouette).
 *
 * Une espace ordinaire devant « ? » ou « : » laisse le signe passer seul à la
 * ligne suivante : sur un téléphone, la première phrase de l'accueil
 * commençait par « : », et une bulle se coupait juste après son guillemet
 * ouvrant. Les écrire à la main dans chaque phrase, c'est en oublier une sur
 * dix ; on les pose donc ici, sur toutes.
 */
export function typographie(texte: string): string {
  return texte
    .replace(/ ([?!;])/g, '\u202f$1')
    .replace(/ :/g, '\u00a0:')
    .replace(/« /g, '«\u00a0')
    .replace(/ »/g, '\u00a0»')
}
