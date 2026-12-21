import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { atomes, REACTIONS } from './calculs'
import { cadreDe, ELEMENTS, FORMULES_DESSINEES, modeleDe } from './molecules'

const FORMULES = [...new Set(REACTIONS.flatMap((r) => [...r.reactifs, ...r.produits]))]

/**
 * Les dessins des molécules (21/12). Un dessin qui porte un atome de trop
 * enseigne une formule fausse : chaque modèle est compté contre sa formule.
 */
describe('les modèles des molécules', () => {
  it('CHAQUE FORMULE DES RÉACTIONS A SON DESSIN', () => {
    for (const f of FORMULES) expect(modeleDe(f), f).not.toBeNull()
    // Aucun dessin orphelin : ce qui est dessiné sert à une réaction.
    for (const f of FORMULES_DESSINEES) expect(FORMULES, f).toContain(f)
  })

  it('LE DESSIN PORTE EXACTEMENT LES ATOMES DE LA FORMULE', () => {
    for (const f of FORMULES) {
      const compte: Record<string, number> = {}
      for (const a of modeleDe(f)!.atomes) compte[a.el] = (compte[a.el] ?? 0) + 1
      expect(compte, f).toEqual(atomes(f))
    }
  })

  it('LES BOULES NE SE CHEVAUCHENT PAS, SAUF AU CONTACT D’UN SOLIDE IONIQUE', () => {
    for (const f of FORMULES) {
      const m = modeleDe(f)!
      const liees = new Set(m.liaisons.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`))
      for (const [a, b] of m.liaisons) {
        expect(m.atomes[a], f).toBeDefined()
        expect(m.atomes[b], f).toBeDefined()
      }
      for (let i = 0; i < m.atomes.length; i++) {
        for (let j = i + 1; j < m.atomes.length; j++) {
          const p = m.atomes[i]!
          const q = m.atomes[j]!
          const d = Math.hypot(p.x - q.x, p.y - q.y)
          const somme = ELEMENTS[p.el].rayon + ELEMENTS[q.el].rayon
          // Deux boules liées se touchent au plus de 2 ; les autres ne se touchent pas.
          expect(d, `${f} ${i}-${j}`).toBeGreaterThanOrEqual(liees.has(`${i}-${j}`) ? somme - 2.01 : somme - 0.5)
        }
      }
      const cadre = cadreDe(m)
      expect(cadre.largeur, f).toBeLessThanOrEqual(150)
      expect(cadre.hauteur, f).toBeLessThanOrEqual(90)
    }
  })

  it('CHAQUE MOLÉCULE A SA FORME : AUCUN DESSIN N’EST LE MÊME QU’UN AUTRE', () => {
    const signature = (f: string) => {
      const m = modeleDe(f)!
      return JSON.stringify([
        m.atomes.map((a) => [a.el, Math.round(a.x), Math.round(a.y)]),
        m.liaisons.map(([, , ordre]) => ordre),
      ])
    }
    expect(new Set(FORMULES.map(signature)).size).toBe(FORMULES.length)
  })

  it('LE LABO MONTRE LES BALANCES, ET GARDE LE TABLEAU POUR LES LECTEURS D’ÉCRAN', () => {
    const src = readFileSync(new URL('./LaboTableau.tsx', import.meta.url), 'utf-8')
    expect(src).toContain('<BalancesDesAtomes symboles={symboles} gauche={gauche} droite={droite} />')
    expect(src).toContain('<table className="sr-only">')
    expect(src).toContain('<DefsDesAtomes />')
  })
})
