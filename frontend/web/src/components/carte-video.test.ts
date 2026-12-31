import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { libelleDOuverture } from './MenuDuCours'
import { VUES_AFFICHEES_DES, vuesLisibles } from './Vignette'

/**
 * Les cartes vidéo d'après le croquis du propriétaire (31/12) : les vues et
 * la date, la barre de ce qui a été vu, et le menu « ⋮ » centré.
 */
const source = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

describe('la ligne « ▷ vues · il y a… »', () => {
  it('les vues ne s’affichent qu’à partir de dix', () => {
    expect(VUES_AFFICHEES_DES).toBe(10)
    expect(vuesLisibles(0)).toBeNull()
    expect(vuesLisibles(9)).toBeNull()
    expect(vuesLisibles(10)).toBe('10 vues')
    expect(vuesLisibles(1200)).toMatch(/^1\s1200 vues$|^1[\s\u202f\u00a0]200 vues$/)
    expect(vuesLisibles(12_500)).toBe('12,5 k vues')
    expect(vuesLisibles(2_000_000)).toBe('2 M vues')
  })
})

describe('le menu « ⋮ »', () => {
  it('acheter, ouvrir le cours gratuit, ou continuer', () => {
    expect(libelleDOuverture({ prix: 45000 })).toBe('Acheter le cours')
    expect(libelleDOuverture({ prix: 0 })).toBe('Ouvrir le cours gratuit')
    expect(libelleDOuverture({ prix: 45000, commence: true })).toBe('Continuer le cours')
  })

  it('trois gestes : le cours, partager, le profil du professeur ; pas de favoris', () => {
    const menu = source('./MenuDuCours.tsx')
    expect(menu).toContain('Partager')
    expect(menu).toContain('Voir le profil du professeur')
    expect(menu).toContain('nav.share')
    expect(menu.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/favori/i)
  })

  it('le bouton est à côté du lien, jamais dedans', () => {
    const carte = source('./Vignette.tsx')
    const texte = carte.indexOf('<Link className="carte-video__texte"')
    const finDuLien = carte.indexOf('</Link>', texte)
    const bouton = carte.indexOf('className="carte-video__points"')
    expect(texte).toBeGreaterThan(-1)
    expect(bouton).toBeGreaterThan(finDuLien)
    // La miniature ne se lit pas deux fois au clavier.
    expect(carte).toContain('to={vers} tabIndex={-1} aria-hidden="true"')
  })
})

describe('où les cartes s’affichent', () => {
  it('le catalogue passe les vues, la date, l’avancement et le menu', () => {
    const catalogue = source('../screens/Courses.tsx')
    expect(catalogue).toContain('vues={course.views}')
    expect(catalogue).toContain('publieLe={course.createdAt}')
    expect(catalogue).toContain('avancement={vuDuCours.get(course.id)}')
    expect(catalogue).toContain('coursVideo.avancement()')
    expect(source('../screens/Teachers.tsx')).toContain('actions={{ coursId: c.id')
  })

  it('sur un téléphone, chaque matière est une liste de cartes couchées ; dès 600 px, une rangée', () => {
    const css = source('../styles/app.css')
    expect(css).toMatch(/\.rangee__defilement \.carte-video \{\s*display: grid;[^}]*grid-template-columns: minmax\(0, 42%\) minmax\(0, 1fr\);/)
    expect(css).toMatch(/@media \(min-width: 600px\) \{\s*\.rangee__defilement \{\s*flex-direction: row;/)
  })
})
