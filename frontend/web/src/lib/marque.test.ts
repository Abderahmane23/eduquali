import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import * as serveur from '../../../../backend/api/_lib/marque'
import { couleurLisible, estLisible, feuilleDeMarque, lireCouleur, versionSombre, contraste } from './marque'

/**
 * La marque blanche, côté écran (31/12).
 *
 * L'aperçu du directeur doit dire exactement ce que le serveur décidera :
 * les deux calculs sont comparés sur les mêmes exemples.
 */

const source = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

const EXEMPLES = ['#3a2fc9', '#1f7a4d', '#b00020', '#0b5394', '#ffd400', '#8fd14f', '#ffffff', '#ff9900', '#000000']

describe('le même verdict que le serveur', () => {
  it('lisible, et la couleur voisine proposée', () => {
    for (const couleur of EXEMPLES) {
      expect(estLisible(couleur), couleur).toBe(serveur.estLisible(couleur))
      expect(couleurLisible(couleur), couleur).toBe(serveur.couleurLisible(couleur))
    }
    expect(lireCouleur(' #3A2FC9 ')).toBe(serveur.lireCouleur(' #3A2FC9 '))
  })
})

describe('la couleur posée sur le thème', () => {
  it('remplace la violette, sa version pâle et sa version foncée', () => {
    const feuille = feuilleDeMarque('#1f7a4d')
    expect(feuille).toMatch(/--violette: #1f7a4d;/)
    expect(feuille).toMatch(/--violette-pale: #/)
    expect(feuille).toMatch(/--violette-fonce: #/)
    // Le socle des boutons suit la couleur (31/12) : il restait violet.
    expect(feuille).toMatch(/--ombre-bouton: 0 4px 0 0 #/)
    // Aucune autre couleur de la marque EduQuali n'est écrite en dur hors des jetons.
    const css = source('../styles/app.css')
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#3a2fc9|#2a2196/i)
    expect(feuille).toMatch(/:root\[data-theme='tableau'\]/)
  })

  it('s’éclaircit dans le thème sombre jusqu’à porter son encre', () => {
    expect(contraste(versionSombre('#1f7a4d'), '#120e3a')).toBeGreaterThanOrEqual(4.5)
  })
})

describe('où la marque s’affiche', () => {
  it('dans l’ossature connectée seulement, pas sur la vitrine', () => {
    const app = source('../App.tsx')
    const barre = app.slice(app.indexOf('function TopBar('))
    expect(barre.slice(0, 2500)).toMatch(/useCouleurDeMarque\(session \? marque\?\.couleur : null\)/)
    expect(barre).toMatch(/topbar__marque--ecole/)
    const vitrine = app.slice(app.indexOf('function EnTetePublic('), app.indexOf('function TopBar('))
    expect(vitrine).not.toMatch(/useCouleurDeMarque/)
  })

  it('sur la page du lien de classe, avec le logo', () => {
    const page = source('../screens/Rejoindre.tsx')
    expect(page).toMatch(/useCouleurDeMarque\(lecture\.data\?\.ecole\.couleur\)/)
    expect(page.indexOf('useCouleurDeMarque(')).toBeLessThan(page.indexOf('if (lecture.loading)'))
    expect(page).toMatch(/rejoindre__logo/)
  })

  it('le directeur la règle depuis « Mon établissement »', () => {
    expect(source('../screens/Profile.tsx')).toMatch(/title="Votre logo et vos couleurs"/)
    const config = source('../screens/Configuration.tsx')
    expect(config).toMatch(/demande === 'marque'/)
    expect(config).toMatch(/<VotreMarque \/>/)
    // Aucun SVG : il peut porter du script.
    expect(config).toMatch(/accept="image\/png,image\/jpeg,image\/webp"/)
  })
})
