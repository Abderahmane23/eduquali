/**
 * La marque blanche d'un établissement (31/12).
 *
 * Une école ou un cabinet pose son logo et sa couleur ; ses élèves, ses
 * professeurs et la page de son lien de classe s'affichent à ses couleurs.
 *
 * La couleur remplace la violette d'EduQuali partout où elle agit : boutons,
 * liens, onglet actif, anneau de focus. Elle porte donc du texte blanc
 * (`--sur-violette`), et on la pose aussi en fond pâle sous du texte de sa
 * couleur. Une couleur trop claire rendrait les boutons illisibles : elle
 * est refusée, avec une couleur voisine proposée à la place.
 *
 * Le même calcul vit dans `frontend/web/src/lib/marque.ts`, pour l'aperçu.
 * Les deux fichiers de tests partagent leurs exemples.
 */

/** Un hexadécimal à six chiffres, en minuscules : `#1f7a4d`. */
export const FORMAT_DE_COULEUR = /^#[0-9a-f]{6}$/

/** Le contraste minimal d'un texte normal (WCAG 2.1, niveau AA). */
export const CONTRASTE_MINIMAL = 4.5

type Rgb = [number, number, number]

function versRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function versHex([r, g, b]: Rgb): string {
  const deux = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${deux(r)}${deux(g)}${deux(b)}`
}

function luminance(hex: string): number {
  const lineaire = versRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lineaire[0] + 0.7152 * lineaire[1] + 0.0722 * lineaire[2]
}

/** Le rapport de contraste entre deux couleurs, de 1 à 21. */
export function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (clair + 0.05) / (sombre + 0.05)
}

/** Mélange deux couleurs en sRGB : `part` de la première. */
function melange(a: string, b: string, part: number): string {
  const x = versRgb(a)
  const y = versRgb(b)
  return versHex([0, 1, 2].map((i) => x[i] * part + y[i] * (1 - part)) as Rgb)
}

/** Le fond pâle : 12 % de la couleur sur du blanc, comme `--violette-pale`. */
export const pale = (hex: string): string => melange(hex, '#ffffff', 0.12)

/** Le survol et l'appui : la couleur assombrie d'un quart, comme `--violette-fonce`. */
export const fonce = (hex: string): string => melange(hex, '#000000', 0.75)

/** Lisible en bouton (texte blanc) et en texte sur son fond pâle. */
export function estLisible(hex: string): boolean {
  return (
    contraste(hex, '#ffffff') >= CONTRASTE_MINIMAL &&
    contraste(hex, pale(hex)) >= CONTRASTE_MINIMAL
  )
}

/**
 * La couleur voisine la plus claire qui reste lisible.
 *
 * On assombrit par petits pas vers le noir, sans changer la teinte : un
 * jaune devient un ocre, un vert pomme un vert bouteille. L'établissement
 * garde sa couleur reconnaissable, en version qui se lit.
 */
export function couleurLisible(hex: string): string {
  if (estLisible(hex)) return hex
  for (let part = 0.97; part > 0; part -= 0.03) {
    const essai = melange(hex, '#000000', part)
    if (estLisible(essai)) return essai
  }
  return '#000000'
}

/** Normalise ce qu'un formulaire envoie : `#ABC123` → `#abc123`, ou `null`. */
export function lireCouleur(brut: unknown): string | null {
  if (typeof brut !== 'string') return null
  const valeur = brut.trim().toLowerCase()
  return FORMAT_DE_COULEUR.test(valeur) ? valeur : null
}

/**
 * Le verdict sur une couleur proposée.
 *
 * Refusée si illisible, avec la couleur voisine qui passe : l'écran la
 * propose en un geste plutôt que de laisser chercher au hasard.
 */
export function verdictDeCouleur(
  brut: unknown,
): { ok: true; couleur: string } | { ok: false; motif: string; suggestion?: string } {
  const couleur = lireCouleur(brut)
  if (!couleur) return { ok: false, motif: 'Choisissez une couleur au format #1f7a4d.' }
  if (!estLisible(couleur)) {
    return {
      ok: false,
      motif: 'Cette couleur est trop claire : un texte blanc ne s’y lirait pas.',
      suggestion: couleurLisible(couleur),
    }
  }
  return { ok: true, couleur }
}

/** Les types de logo acceptés, et leur extension. Pas de SVG : il peut porter du script. */
export const TYPES_DE_LOGO: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

/** Un logo pèse moins de 512 Ko : il s'affiche sur chaque écran, sur un forfait guinéen. */
export const POIDS_MAXIMAL_DU_LOGO = 512 * 1024
