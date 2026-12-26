import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { bruit, fbm } from './chute3d/bruit'

/*
 * Lot 3.6 (25/12) : la chute libre en 3D. Le navigateur de vitest ne dessine
 * pas en WebGL : la scène est jouée au banc (Chrome), ici on garde ses règles
 * de poids et de repli.
 */
const lire = (chemin: string) => readFileSync(`src/labo/${chemin}`, 'utf-8')

describe('la chute libre immersive', () => {
  it('THREE.JS N’ARRIVE QU’AVEC CE LABO, ET LE DESSIN À PLAT RESTE EN REPLI', () => {
    const enveloppe = lire('chute3d/ChuteImmersive.tsx')
    expect(enveloppe).toContain("void import('./scene')")
    expect(enveloppe).not.toMatch(/^import .* from 'three'/m)
    expect(enveloppe).toContain("if (etat === 'repli') return <>{repli}</>")
    expect(lire('LaboTableau.tsx')).not.toMatch(/from 'three'/)
    expect(lire('LaboTableau.tsx')).toContain('<ChuteImmersive')
  })

  it('LE DESSIN RESTE LÉGER : PIXELS PLAFONNÉS, RIEN HORS DE L’ÉCRAN, AUCUNE IMAGE', () => {
    const scene = lire('chute3d/scene.ts')
    expect(scene).toContain('Math.min(window.devicePixelRatio || 1, 1.5)')
    expect(scene).toContain('new IntersectionObserver(')
    expect(scene).toContain("document.addEventListener('visibilitychange', onglet)")
    // On ne redessine que si quelque chose bouge.
    expect(scene).toContain('if (anime || sale) {')
    expect(scene).not.toMatch(/TextureLoader|\.jpg|\.png|\.webp/)
    expect(scene).toContain('rendu.dispose()')
  })

  it('LE MOUVEMENT RÉDUIT COUPE LA ROTATION, LE ZOOM ET LA POUSSIÈRE', () => {
    const scene = lire('chute3d/scene.ts')
    expect(scene).toContain("if (phase === 'espace' && !options.reduit)")
    expect(scene).toContain("if (phase !== 'surface' || options.reduit) return")
    expect(lire('chute3d/ChuteImmersive.tsx')).toContain("matchMedia?.('(prefers-reduced-motion: reduce)')")
  })

  it('TROIS ASTRES QUI SONT AUSSI DE VRAIS BOUTONS', () => {
    const enveloppe = lire('chute3d/ChuteImmersive.tsx')
    expect(enveloppe).toContain('aria-hidden="true"')
    expect(enveloppe).toContain('role="group" aria-label="Choisir un astre"')
    for (const nom of ["nom: 'Terre'", "nom: 'Lune'", "nom: 'Mars'"]) expect(enveloppe).toContain(nom)
  })

  it('LE BRUIT EST CONTINU ET BORNÉ : LES COULEURS NE SAUTENT PAS', () => {
    for (let i = 0; i < 200; i++) {
      const x = i * 0.173, y = i * 0.091, z = i * 0.057
      const v = fbm(x, y, z)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
      // Un pas minuscule change à peine la valeur.
      expect(Math.abs(bruit(x, y, z) - bruit(x + 1e-4, y, z))).toBeLessThan(0.01)
    }
  })
})
