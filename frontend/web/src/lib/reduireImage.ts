/**
 * Une photo de téléphone, réduite avant l'envoi (revue de performance, 29/12).
 *
 * Une photo d'appareil pèse 3 à 6 Mo ; à 0,3 Mbit/s, c'est deux minutes
 * d'envoi pour une image affichée en 400 px. Réduite au plus grand côté
 * demandé, en JPEG, elle tombe sous `maxOctets` : la qualité baisse par paliers
 * tant qu'il le faut.
 *
 * Une image déjà petite repart telle quelle, et une image que le navigateur
 * ne sait pas lire aussi : le serveur reste juge.
 */
export async function reduireImage(
  fichier: File,
  { cote = 1600, maxOctets = 500_000 }: { cote?: number; maxOctets?: number } = {},
): Promise<File> {
  if (!fichier.type.startsWith('image/')) return fichier
  try {
    const image = await createImageBitmap(fichier)
    const echelle = Math.min(1, cote / Math.max(image.width, image.height))
    if (echelle === 1 && fichier.size <= maxOctets) return fichier

    const toile = document.createElement('canvas')
    toile.width = Math.round(image.width * echelle)
    toile.height = Math.round(image.height * echelle)
    const dessin = toile.getContext('2d')
    if (!dessin) return fichier
    // Un PNG transparent deviendrait noir en JPEG : fond blanc d'abord.
    dessin.fillStyle = '#fff'
    dessin.fillRect(0, 0, toile.width, toile.height)
    dessin.drawImage(image, 0, 0, toile.width, toile.height)

    let blob: Blob | null = null
    for (const qualite of [0.82, 0.72, 0.6, 0.5]) {
      blob = await new Promise<Blob | null>((r) => toile.toBlob(r, 'image/jpeg', qualite))
      if (!blob || blob.size <= maxOctets) break
    }
    if (!blob || blob.size >= fichier.size) return fichier
    const nom = fichier.name.replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], nom, { type: 'image/jpeg' })
  } catch {
    return fichier
  }
}
