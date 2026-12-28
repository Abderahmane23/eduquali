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
    // Le moteur commun (lot 3.8) porte ces règles pour tous les labos en 3D.
    const moteur = lire('monde3d/moteur.ts')
    expect(moteur).toContain('Math.min(window.devicePixelRatio || 1, 1.5)')
    expect(moteur).toContain('new IntersectionObserver(')
    expect(moteur).toContain("document.addEventListener('visibilitychange', onglet)")
    // On ne redessine que si quelque chose bouge.
    expect(moteur).toContain('if (anime || sale) {')
    expect(moteur).toContain('rendu.dispose()')
    for (const scene of ['chute3d/scene.ts', 'tir3d/scene.ts']) {
      expect(lire(scene)).toContain('creerMoteur(toile, {')
      expect(lire(scene)).not.toMatch(/new WebGLRenderer|TextureLoader|\.jpg|\.png|\.webp/)
      expect(lire(scene)).toContain('moteur.detruire()')
    }
  })

  it('LE MOUVEMENT RÉDUIT COUPE LA ROTATION, LE ZOOM ET LA POUSSIÈRE', () => {
    const scene = lire('chute3d/scene.ts')
    expect(scene).toContain("if (phase === 'espace' && !options.reduit)")
    expect(scene).toContain("if (phase !== 'surface' || options.reduit) return")
    expect(lire('chute3d/ChuteImmersive.tsx')).toContain("matchMedia?.('(prefers-reduced-motion: reduce)')")
  })

  it('SIX ASTRES QUI SONT AUSSI DE VRAIS BOUTONS (28/12 : VÉNUS, JUPITER, SATURNE)', () => {
    const enveloppe = lire('chute3d/ChuteImmersive.tsx')
    expect(enveloppe).toContain('aria-hidden="true"')
    expect(enveloppe).toContain('role="group" aria-label="Choisir un astre"')
    expect(enveloppe).toContain('ASTRES.map((a) => ({')
    const calculs = lire('calculs.ts')
    for (const nom of ["nom: 'Terre'", "nom: 'Lune'", "nom: 'Mars'", "nom: 'Vénus'", "nom: 'Jupiter'", "nom: 'Saturne'"]) {
      expect(calculs).toContain(nom)
    }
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

describe('le tir du projectile immersif (lot 3.8)', () => {
  it('LE STADE N’ARRIVE QU’AVEC CE LABO, LE DESSIN À PLAT RESTE EN REPLI', () => {
    const enveloppe = lire('tir3d/TirImmersif.tsx')
    expect(enveloppe).toContain("void import('./scene')")
    expect(enveloppe).not.toMatch(/^import .* from 'three'/m)
    expect(enveloppe).toContain("if (etat === 'repli') return <>{repli}</>")
    const labo = lire('labos/Projectile.tsx')
    expect(labo).not.toMatch(/from 'three'/)
    expect(labo).toContain('<TirImmersif')
    expect(labo).toContain('<svg viewBox="0 0 360 200" role="img" aria-label={description}>')
  })

  it('LA SCÈNE MONTRE LA PHYSIQUE DU LABO, ELLE NE LA REFAIT PAS', () => {
    const scene = lire('tir3d/scene.ts')
    expect(scene).toContain("import { dureeDuVol, G, position, type EtatProjectile } from '../labos/projectile.regles'")
    expect(scene).not.toMatch(/9\.8|9,8/)
  })

  it('LE MOUVEMENT RÉDUIT : UNE SEULE VUE, NI SUIVI NI REBOND', () => {
    const scene = lire('tir3d/scene.ts')
    expect(scene).toContain("let plan: 'tireur' | 'large' = options.reduit ? 'large' : 'tireur'")
    expect(scene).toContain('if (!options.reduit) {')
    expect(lire('tir3d/TirImmersif.tsx')).toContain("matchMedia?.('(prefers-reduced-motion: reduce)')")
  })

  it('LES ÉTIQUETTES GARDENT LEUR TAILLE À L’ÉCRAN, ET THREE.JS GARDE SON NOM', () => {
    expect(lire('tir3d/scene.ts')).toContain('sizeAttenuation = false')
    expect(readFileSync('vite.config.ts', 'utf-8')).toContain("id.includes('/node_modules/three/') ? 'three' : undefined")
  })
})
