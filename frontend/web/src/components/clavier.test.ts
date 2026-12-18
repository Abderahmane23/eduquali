import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * L'audit WCAG 2.1 AA du 18/12, au clavier et au lecteur d'écran.
 *
 * Trouvé dans un vrai navigateur, et rien n'y levait d'erreur :
 *   * le focus sortait de « Nouvelle classe » après quatre tabulations, et
 *     Échap le laissait derrière la fenêtre ;
 *   * le menu (+) se déclarait `menu`, et les flèches n'y faisaient rien ;
 *   * onze barres de progression sans nom ;
 *   * les champs de fichier du dossier, sans étiquette.
 */
const lire = (chemin: string) =>
  readFileSync(`src/${chemin}`, 'utf-8').replace(/\r\n/g, '\n')

describe('les fenêtres modales, au clavier', () => {
  const ui = lire('components/ui.tsx')

  it('la tabulation tourne dans la fenêtre, et le focus revient d’où il venait', () => {
    const crochet = ui.slice(ui.indexOf('export function useFenetreModale'))
    expect(crochet).toContain("e.key !== 'Tab'")
    expect(crochet).toContain('premier.focus()')
    expect(crochet).toContain('dernier.focus()')
    expect(crochet).toMatch(/if \(avant\?\.isConnected\) avant\.focus\(\)/)
  })

  it('les trois fenêtres du site s’en servent', () => {
    expect(ui).toMatch(/export function Dialogue[\s\S]*?useFenetreModale\(corps, onFermer\)/)
    expect(lire('components/RelanceEssai.tsx')).toContain('useFenetreModale(corps, onFermer)')
    expect(lire('onboarding/Completer.tsx')).toContain('useFenetreModale(corps, onPlusTard)')
  })

  it('chaque fenêtre est nommée par son titre', () => {
    expect(lire('onboarding/Completer.tsx')).toContain('aria-labelledby="compte-pret-titre"')
    expect(lire('components/RelanceEssai.tsx')).toContain('aria-labelledby="relance-titre"')
  })
})

describe('le menu (+)', () => {
  it('se parcourt aux flèches, et Échap rend le focus au bouton', () => {
    const menu = lire('components/AjoutRapide.tsx')
    expect(menu).toContain("e.key === 'ArrowDown'")
    expect(menu).toContain("e.key === 'ArrowUp'")
    expect(menu).toMatch(/setOuvert\(false\)\s*bouton\.current\?\.focus\(\)/)
    expect(menu).toContain('choix()[0]?.focus()')
  })
})

describe('les noms', () => {
  it('une barre de progression a toujours un nom', () => {
    const ui = lire('components/ui.tsx')
    expect(ui).toMatch(/export function Progress\(\{ value, label \}: \{ value: number; label: string \}\)/)
    expect(ui).toContain('aria-label={label}')
  })

  it('un champ de fichier caché porte l’intitulé de sa pièce', () => {
    expect(lire('screens/Dossier.tsx')).toMatch(/type="file"\s*accept=\{demande\.accept\}\s*aria-label=\{demande\.titre\}/)
  })
})
