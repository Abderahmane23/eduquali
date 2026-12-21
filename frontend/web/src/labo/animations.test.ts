import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { dureeDeLaPoussiere, dureeDuTour } from './animations'

const lire = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf-8')

/**
 * Les animations GSAP des labos (21/12). Elles ne changent aucun nombre : ce
 * qui est vérifié ici, c'est qu'elles disent la même chose que la physique,
 * et qu'elles ne pèsent pas sur les pages qui n'en ont pas besoin.
 */
describe('les animations des laboratoires', () => {
  it('PLUS LE COURANT EST FORT, PLUS LE TOUR EST COURT', () => {
    expect(dureeDuTour(0)).toBe(Infinity)
    expect(dureeDuTour(12.5)).toBeGreaterThan(dureeDuTour(33.3))
    expect(dureeDuTour(33.3)).toBeGreaterThan(dureeDuTour(66.7))
    // Borné : toujours lisible, jamais figé.
    expect(dureeDuTour(1000)).toBe(1.5)
    expect(dureeDuTour(1)).toBe(12)
  })

  it('LA POUSSIÈRE RETOMBE PLUS LENTEMENT QUAND LA PESANTEUR EST FAIBLE', () => {
    expect(dureeDeLaPoussiere(1.6)).toBeGreaterThan(dureeDeLaPoussiere(3.7))
    expect(dureeDeLaPoussiere(3.7)).toBeGreaterThan(dureeDeLaPoussiere(9.8))
    expect(dureeDeLaPoussiere(9.8)).toBeCloseTo(0.9, 6)
  })

  it('GSAP EST CHARGÉ À LA DEMANDE, ET SE TAIT QUAND LE MOUVEMENT EST RÉDUIT', () => {
    const anim = lire('animations.ts')
    // Aucun import statique : le poids ne part qu'à l'ouverture d'un labo.
    expect(anim).not.toMatch(/^import .* from 'gsap/m)
    for (const plugin of ['MotionPathPlugin', 'MorphSVGPlugin', 'DrawSVGPlugin', 'Physics2DPlugin']) {
      expect(anim, plugin).toContain(`import('gsap/${plugin}')`)
    }
    expect(anim).toContain('if (mouvementReduit()) return')
    const labo = lire('LaboTableau.tsx')
    expect(labo).not.toMatch(/from 'gsap/)
    // Chaque plugin sert à un labo.
    for (const usage of ['motionPath:', 'morphSVG:', 'drawSVG:', 'physics2D:']) expect(labo, usage).toContain(usage)
  })
})
