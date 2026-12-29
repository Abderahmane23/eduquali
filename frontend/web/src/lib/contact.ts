/**
 * Comment joindre EduQuali.
 *
 * Écrit une fois : la page de contact, la page légale et le pied du site
 * lisent ce fichier. Un numéro recopié à trois endroits finit par différer à
 * l'un des trois, et c'est toujours celui-là qu'on compose.
 *
 * Les numéros sont tenus sous leur forme nationale, neuf chiffres. L'écran
 * les montre groupés, précédés de +224 ; le lien `tel:` porte la forme
 * internationale sans espace, la seule que tous les téléphones composent.
 */
export const COURRIEL = 'contact@eduquali.com'

export const NUMEROS = ['611725121', '613110897', '626374103'] as const

/** « +224 611 72 51 21 » : comme on l'écrit, et comme on le dicte. */
export function numeroAffiche(national: string): string {
  const c = national.replace(/\D/g, '')
  if (c.length !== 9) return national
  return `+224 ${c.slice(0, 3)} ${c.slice(3, 5)} ${c.slice(5, 7)} ${c.slice(7, 9)}`
}

/** `tel:+224611725121` */
export function lienTelephone(national: string): string {
  return `tel:+224${national.replace(/\D/g, '')}`
}

export const LIEN_COURRIEL = `mailto:${COURRIEL}`

/** Un message WhatsApp déjà écrit, vers le premier numéro (lot 5). */
export function lienWhatsApp(message: string, national: string = NUMEROS[0]): string {
  return `https://wa.me/224${national.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}

/** Un courriel avec son objet déjà écrit. */
export function lienCourriel(objet: string): string {
  return `${LIEN_COURRIEL}?subject=${encodeURIComponent(objet)}`
}
