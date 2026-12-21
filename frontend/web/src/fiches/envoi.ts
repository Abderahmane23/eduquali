import { fiches as fichesApi } from '../api/server'

/** Trois mégaoctets : au-delà, la pièce encodée dépasse ce que le serveur lit. */
const POIDS_MAX = 3 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

/** Le fichier en base64, sans son préfixe `data:`. */
export function enBase64(fichier: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader()
    lecteur.onload = () => resolve(String(lecteur.result).split(',')[1] ?? '')
    lecteur.onerror = () => reject(new Error('Le fichier n’a pas pu être lu.'))
    lecteur.readAsDataURL(fichier)
  })
}

/** Prépare les fiches d'un fichier ; rend l'identifiant des fiches rangées. */
export async function fichesDuFichier(fichier: File): Promise<string> {
  if (!TYPES.includes(fichier.type)) throw new Error('Envoyez une photo (JPEG, PNG, WebP) ou un PDF.')
  if (fichier.size > POIDS_MAX) throw new Error('Ce fichier dépasse 3 Mo. Prenez une photo par page, ou un PDF plus court.')
  const data = await enBase64(fichier)
  const r = await fichesApi.creer({ piece: { mimeType: fichier.type, data } })
  return r.id
}
