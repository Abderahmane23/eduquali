/**
 * Un bruit de valeur en 3D, pour dessiner les astres et les sols sans une
 * seule image à télécharger (lot 3.6, 25/12).
 *
 * Une photo de la Terre pèse 300 ko ; ce bruit pèse un kilo-octet de code et
 * se calcule une fois, au chargement du labo. Les couleurs des continents,
 * des cratères et des dunes en sortent.
 */
function hacher(x: number, y: number, z: number, graine: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + graine * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

const lisser = (t: number) => t * t * (3 - 2 * t)
const melanger = (a: number, b: number, t: number) => a + (b - a) * t

/** Le bruit de valeur, de 0 à 1, continu dans l'espace. */
export function bruit(x: number, y: number, z: number, graine = 1): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = lisser(x - xi), yf = lisser(y - yi), zf = lisser(z - zi)
  const c = (dx: number, dy: number, dz: number) => hacher(xi + dx, yi + dy, zi + dz, graine)
  const x00 = melanger(c(0, 0, 0), c(1, 0, 0), xf)
  const x10 = melanger(c(0, 1, 0), c(1, 1, 0), xf)
  const x01 = melanger(c(0, 0, 1), c(1, 0, 1), xf)
  const x11 = melanger(c(0, 1, 1), c(1, 1, 1), xf)
  return melanger(melanger(x00, x10, yf), melanger(x01, x11, yf), zf)
}

/** Plusieurs octaves : du relief large et du grain fin. */
export function fbm(x: number, y: number, z: number, octaves = 4, graine = 1): number {
  let somme = 0, amplitude = 0.5, frequence = 1, total = 0
  for (let o = 0; o < octaves; o++) {
    somme += amplitude * bruit(x * frequence, y * frequence, z * frequence, graine + o * 17)
    total += amplitude
    amplitude *= 0.5
    frequence *= 2
  }
  return somme / total
}
