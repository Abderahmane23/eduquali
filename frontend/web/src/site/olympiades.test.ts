import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { OLYMPIADES, pageDe } from './contenu'

/** Toutes les chaînes d'un objet, à plat. */
function textes(valeur: unknown): string[] {
  if (typeof valeur === 'string') return [valeur]
  if (Array.isArray(valeur)) return valeur.flatMap(textes)
  if (valeur && typeof valeur === 'object') return Object.values(valeur).flatMap(textes)
  return []
}

describe('la page des Olympiades (20/12)', () => {
  const tous = [...textes(OLYMPIADES), ...textes(pageDe('ecoles').olympiades), ...textes(pageDe('eleves').olympiades)]

  it('JAMAIS « JO » NI « OLYMPIQUE » : DES MARQUES PROTÉGÉES', () => {
    for (const t of tous) {
      expect(t, t).not.toMatch(/\bJO\b|olympique/i)
    }
  })

  it('deux phrases au plus, et aucun pourcentage', () => {
    for (const t of tous) {
      const phrases = t.split(/[.!?…](?:\s|$)/).filter((p) => p.trim().length > 0)
      expect(phrases.length, t).toBeLessThanOrEqual(2)
      expect(t, t).not.toMatch(/%/)
    }
  })

  it('LE RELAIS SE DIT EN NOMBRES : 8 ÉLÈVES SUR 10, COMME LE SERVEUR LE COMPTE', () => {
    const serveur = readFileSync('../../backend/api/_lib/olympiades.ts', 'utf-8')
    expect(serveur).toMatch(/RELAIS = \{ sur: 10, au_moins: 8 \}/)
    expect(OLYMPIADES.hero.texte).toContain('8 élèves sur 10')
  })

  it('la page est publique et dans la navigation du site', () => {
    const app = readFileSync('src/App.tsx', 'utf-8')
    expect(app).toContain('path="/olympiades"')
    expect(app).toContain('path="/r/:jeton"')
  })
})
