/**
 * La marque blanche d'un établissement, côté écran (31/12).
 *
 * Le calcul des couleurs est le même que celui du serveur
 * (`backend/api/_lib/marque.ts`), qui reste juge : ici, il sert l'aperçu, et
 * la pose des couleurs sur le thème. Les deux fichiers de tests partagent
 * leurs exemples.
 */

export const CONTRASTE_MINIMAL = 4.5

/** L'encre posée sur la violette dans le thème sombre « Tableau ». */
const ENCRE_DU_TABLEAU = '#120e3a'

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

export function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (clair + 0.05) / (sombre + 0.05)
}

function melange(a: string, b: string, part: number): string {
  const x = versRgb(a)
  const y = versRgb(b)
  return versHex([0, 1, 2].map((i) => x[i] * part + y[i] * (1 - part)) as Rgb)
}

export const pale = (hex: string): string => melange(hex, '#ffffff', 0.12)
export const fonce = (hex: string): string => melange(hex, '#000000', 0.75)

export function estLisible(hex: string): boolean {
  return (
    contraste(hex, '#ffffff') >= CONTRASTE_MINIMAL &&
    contraste(hex, pale(hex)) >= CONTRASTE_MINIMAL
  )
}

export function couleurLisible(hex: string): string {
  if (estLisible(hex)) return hex
  for (let part = 0.97; part > 0; part -= 0.03) {
    const essai = melange(hex, '#000000', part)
    if (estLisible(essai)) return essai
  }
  return '#000000'
}

export function lireCouleur(brut: unknown): string | null {
  if (typeof brut !== 'string') return null
  const valeur = brut.trim().toLowerCase()
  return /^#[0-9a-f]{6}$/.test(valeur) ? valeur : null
}

/**
 * La couleur dans le thème sombre : éclaircie jusqu'à porter l'encre du
 * tableau, comme la violette d'EduQuali y devient `#b0aaff`.
 */
export function versionSombre(hex: string): string {
  for (let part = 0.7; part > 0; part -= 0.05) {
    const essai = melange(hex, '#ffffff', part)
    if (contraste(essai, ENCRE_DU_TABLEAU) >= CONTRASTE_MINIMAL) return essai
  }
  return '#ffffff'
}

/** Les règles CSS qui posent une couleur à la place de la violette. */
export function feuilleDeMarque(hex: string): string {
  const sombre = versionSombre(hex)
  const foncee = fonce(hex)
  const sombreFoncee = melange(sombre, '#000000', 0.8)
  // Les ombres des boutons portent la violette foncée en dur dans
  // `tokens.css` : sans elles, un bouton vert gardait un socle violet.
  return [
    `:root:not([data-theme='tableau']) {`,
    `  --violette: ${hex};`,
    `  --marque-violette: ${hex};`,
    `  --violette-fonce: ${foncee};`,
    `  --violette-pale: ${pale(hex)};`,
    `  --ombre-bouton: 0 4px 0 0 ${foncee};`,
    `  --ombre-bouton-survol: 0 2px 0 0 ${foncee};`,
    `}`,
    `:root[data-theme='tableau'] {`,
    `  --violette: ${sombre};`,
    `  --violette-fonce: ${sombreFoncee};`,
    `  --ombre-bouton: 0 4px 0 0 ${sombreFoncee};`,
    `  --ombre-bouton-survol: 0 2px 0 0 ${sombreFoncee};`,
    `}`,
  ].join('\n')
}

const ID_DE_LA_FEUILLE = 'marque-etablissement'

/**
 * Pose la couleur d'un établissement sur le thème, ou rend la violette.
 *
 * Une feuille `<style>` plutôt que des variables posées une à une sur
 * `<html>` : une seule chose à retirer, et le thème sombre y garde sa règle.
 * Une couleur illisible n'est jamais posée (le serveur la refuse déjà).
 */
export function appliquerMarque(couleur: string | null): void {
  if (typeof document === 'undefined') return
  const existante = document.getElementById(ID_DE_LA_FEUILLE)
  const lue = lireCouleur(couleur)
  if (!lue || !estLisible(lue)) {
    existante?.remove()
    return
  }
  const feuille = existante ?? document.createElement('style')
  feuille.id = ID_DE_LA_FEUILLE
  feuille.textContent = feuilleDeMarque(lue)
  if (!existante) document.head.appendChild(feuille)
}
