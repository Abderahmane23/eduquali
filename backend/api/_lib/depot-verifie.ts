import type { R2 } from './r2'

/**
 * Un fichier déposé est-il bien ce qu'on attend ? (revue de sécurité, 29/12)
 *
 * Les adresses PUT signées ne signent que l'hôte : la taille et le type sont
 * seulement *déclarés* par le client. Avant d'accepter une clé (photo, média
 * d'annonce, image de quiz, pièce, vidéo), on relit la taille réelle et les
 * seize premiers octets par une lecture partielle, et l'on supprime le fichier
 * s'il ne correspond pas. Sans cela, une « photo » de 5 Go ou une page HTML
 * servie depuis notre dépôt passaient.
 */

export type GenreDeFichier = 'jpeg' | 'png' | 'webp' | 'pdf' | 'mp4' | 'webm' | 'inconnu'

export const GENRES_IMAGE: readonly GenreDeFichier[] = ['jpeg', 'png', 'webp']
export const GENRES_VIDEO: readonly GenreDeFichier[] = ['mp4', 'webm']

/** Le genre d'un fichier, d'après ses premiers octets (et non son nom ni son type déclaré). */
export function genreDesOctets(o: Uint8Array): GenreDeFichier {
  const a = (i: number) => o[i] ?? -1
  const texte = (debut: number, fin: number) => String.fromCharCode(...o.slice(debut, fin))
  if (a(0) === 0xff && a(1) === 0xd8 && a(2) === 0xff) return 'jpeg'
  if (a(0) === 0x89 && texte(1, 4) === 'PNG') return 'png'
  if (texte(0, 4) === 'RIFF' && texte(8, 12) === 'WEBP') return 'webp'
  if (texte(0, 5) === '%PDF-') return 'pdf'
  // MP4 et MOV : une boîte `ftyp` à l'octet 4.
  if (texte(4, 8) === 'ftyp') return 'mp4'
  if (a(0) === 0x1a && a(1) === 0x45 && a(2) === 0xdf && a(3) === 0xa3) return 'webm'
  return 'inconnu'
}

export type VerdictDuDepot =
  | { ok: true; octets: number; genre: GenreDeFichier }
  | { ok: false; motif: string }

/**
 * Relit le fichier déposé, et le supprime s'il n'est pas conforme.
 * `maxOctets` : le plafond réel, quel que soit ce que le client a déclaré.
 */
export async function verifierDepot(
  depot: R2,
  cle: string,
  attendu: { genres: readonly GenreDeFichier[]; maxOctets: number },
): Promise<VerdictDuDepot> {
  let reponse: Response
  try {
    const url = await depot.presign({ method: 'GET', key: cle, expiresInSeconds: 60 })
    reponse = await fetch(url, { headers: { Range: 'bytes=0-15' } })
  } catch {
    return { ok: false, motif: 'Le fichier n’a pas pu être relu. Réessayez dans un instant.' }
  }
  if (reponse.status === 404) return { ok: false, motif: 'Le fichier n’est pas arrivé. Déposez-le de nouveau.' }
  if (!reponse.ok) return { ok: false, motif: 'Le fichier n’a pas pu être relu. Réessayez dans un instant.' }

  const plage = reponse.headers.get('content-range') ?? ''
  const total = Number(plage.split('/')[1] ?? reponse.headers.get('content-length') ?? NaN)
  const debut = new Uint8Array(await reponse.arrayBuffer()).slice(0, 16)
  const genre = genreDesOctets(debut)

  const refus = !Number.isFinite(total) || total <= 0
    ? 'Le fichier est vide.'
    : total > attendu.maxOctets
      ? `Le fichier dépasse ${Math.round(attendu.maxOctets / 1e6)} Mo.`
      : !attendu.genres.includes(genre)
        ? 'Ce fichier n’est pas du type attendu.'
        : null
  if (refus) {
    await depot.remove(cle).catch(() => false)
    return { ok: false, motif: refus }
  }
  return { ok: true, octets: total, genre }
}
