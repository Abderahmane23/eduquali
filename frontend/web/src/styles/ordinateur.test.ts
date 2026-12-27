import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * L'ordinateur (16/12).
 *
 * Demande du propriétaire, sur un portable de 1 366 × 657 : un en-tête
 * normal, un profil sans pastille, une police moins grosse, une connexion et
 * une inscription qui tiennent dans l'écran, moins de défilement. Et rien ne
 * change sur le téléphone.
 */
const css = readFileSync('src/styles/app.css', 'utf-8')
const app = readFileSync('src/App.tsx', 'utf-8')

/** Le corps de chaque bloc `@media <requete> {` dont la requête est exactement celle-ci. */
function blocs(requete: string): string {
  const morceaux: string[] = []
  const tete = `@media ${requete} {`
  let depart = css.indexOf(tete)
  while (depart >= 0) {
    let i = depart + tete.length
    let profondeur = 1
    while (i < css.length && profondeur > 0) {
      if (css[i] === '{') profondeur++
      else if (css[i] === '}') profondeur--
      i++
    }
    morceaux.push(css.slice(depart + tete.length, i))
    depart = css.indexOf(tete, i)
  }
  return morceaux.join('\n').replace(/\/\*[\s\S]*?\*\//g, ' ')
}

/*
 * Le mode ordinateur commence à 840 px depuis le 18/12 : le portable du
 * propriétaire, un 1 366 zoomé à 125 %, fait 1 093 px, et recevait la mise en
 * page d'une tablette. Le nom de l'enseigne, lui, attend 1 200 px.
 */
const bureau = blocs('(min-width: 840px)')
const large = blocs('(min-width: 1200px)')
const moyen = bureau

describe('l’en-tête, sur ordinateur', () => {
  it('est une rangée : enseigne, destinations, cloche et compte', () => {
    expect(bureau).toMatch(/\.topbar \.topbar__inner \{[^}]*flex-direction: row/)
    expect(bureau).toMatch(/\.topbar \.navlinks \{[^}]*flex-direction: row/)
    // Plus de ☰ : toutes les destinations sont visibles.
    expect(bureau).toMatch(/\.topbar \.topbar__plier \{[^}]*display: none/)
    // Plus de colonne de gauche à réserver.
    expect(bureau).toMatch(/\.shell,\s*\.shell--repliee \{[^}]*padding-left: 0/)
  })

  it('porte le nom à côté du signe, sur ordinateur seulement', () => {
    expect(app).toContain('className="topbar__nom"')
    expect(css).toMatch(/^\.topbar__nom \{\s*display: none;/m)
    expect(large).toMatch(/\.topbar__nom \{\s*display: inline;/)
    expect(bureau).not.toMatch(/\.topbar__nom \{/)
  })

  it('pose le menu du compte sans pastille colorée (25/12)', () => {
    expect(css).toMatch(/\.menu-compte__bouton \{[^}]*background: transparent/)
  })

  it('compte sa hauteur, pour ce qui remplit la fenêtre', () => {
    expect(bureau).toContain('--hauteur-barre: 64px')
    // Sans en-tête (inscription, salle), rien à soustraire.
    expect(bureau).toMatch(/\.shell:not\(:has\(> \.topbar\)\) \{\s*--hauteur-barre: 0px/)
  })
})

describe('le portable zoomé à 125 % (1 093 px)', () => {
  it('reçoit l’en-tête en rangée et les deux colonnes, pas la tablette', () => {
    expect(bureau).toMatch(/\.topbar \.topbar__plier \{[^}]*display: none/)
    expect(bureau).toMatch(/\.detail,\s*\.pagegrid \{[^}]*grid-template-columns/)
    expect(bureau).toMatch(/\.chat \{[^}]*grid-template-columns/)
  })

  it('les dix destinations d’un élève défilent sous 1 200 px, et le bord le dit', () => {
    expect(bureau).toMatch(/\.topbar \.navlinks \{[^}]*overflow-x: auto;[^}]*mask-image/)
    expect(large).toMatch(/\.topbar \.navlinks \{[^}]*overflow: visible;[^}]*mask-image: none/)
  })

  it('une matière et son professeur tiennent dans la fenêtre d’une classe', () => {
    expect(css).toMatch(/\.ligne-matiere > \.field__input \{[^}]*min-width: 0/)
    expect(readFileSync('src/screens/Configuration.tsx', 'utf-8')).toContain('row ligne-matiere')
  })
})

describe('les tailles, sur ordinateur', () => {
  it('la base passe à 14 px, et tout ce qui est en rem suit (27/12)', () => {
    // « Sur ordinateur, les tailles sont beaucoup trop grandes. » Une base en
    // pourcentage : le réglage de taille du navigateur reste respecté.
    expect(bureau).toMatch(/html \{\s+font-size: 87\.5%;/)
    expect(bureau).toContain('--t-corps: 1rem')
    expect(bureau).toContain('--t-titre-bureau: 1.75rem')
    expect(bureau).toContain('--t-affiche: 2.5rem')
  })

  it('moins d’air vertical, sans toucher aux cibles', () => {
    expect(bureau).toContain('--site-section: clamp(var(--espace-7), 7vh, var(--espace-9));')
    expect(bureau).toMatch(/\.labo__interrupteur \{[^}]*width: auto/)
  })

  it('les cibles ne rapetissent qu’à la souris, et jamais sous 44 px', () => {
    const souris = blocs('(pointer: fine) and (min-width: 840px)')
    const cible = souris.match(/--cible:\s*(\d+)px/)
    expect(cible).not.toBeNull()
    expect(Number(cible![1])).toBeGreaterThanOrEqual(44)
    expect(bureau).not.toMatch(/--cible:/)
  })
})

describe('la connexion et l’inscription tiennent dans l’écran', () => {
  it('la carte de connexion se centre dans la hauteur qui reste', () => {
    expect(css).toMatch(/main:has\(> \.auth\) \{[^}]*flex-direction: column/)
    expect(moyen).toMatch(/\.auth \{[^}]*flex: 1;[^}]*align-items: center/)
    // Ses écarts suivent la hauteur de la fenêtre.
    expect(moyen).toMatch(/\.auth__carte\.stack--loose \{[^}]*vh/)
  })

  it('l’inscription est une carte à la hauteur de la fenêtre, marges comprises', () => {
    expect(moyen).toMatch(
      /\.flow \{[^}]*height: calc\(100dvh - var\(--hauteur-barre\) - 2 \* var\(--marge-carte\)\)/,
    )
    expect(moyen).toMatch(/\.flow__question \{[^}]*clamp\([^)]*vh/)
    // Quatre choix ou plus : deux colonnes, pour ne pas défiler.
    expect(moyen).toMatch(/\.flow__body \.stack:has\(> \.choice:nth-child\(4\)\) \{[^}]*grid-template-columns/)
  })
})

describe('le téléphone ne change pas', () => {
  it('la cloche garde sa pastille sous 840 px', () => {
    expect(css).toMatch(/^\.cloche \{[^}]*background: var\(--papier\)/m)
  })

  it('aucune règle nouvelle n’est une `max-width`', () => {
    const section = css.slice(css.indexOf('L\'ordinateur (16/12)'))
    expect(section).not.toMatch(/@media[^{]*max-width/)
  })
})
