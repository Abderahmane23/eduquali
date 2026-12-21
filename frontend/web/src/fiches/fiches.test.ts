import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { EXEMPLE_DE_FICHES } from './exemple'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

/**
 * Les fiches d'un cours (lot 3) et l'exemple du site (lot 4), 21/12.
 */
describe('les fiches d’un cours', () => {
  it('L’EXEMPLE DU SITE TIENT LES MÊMES BORNES QUE CE QUE LE SERVEUR GARDE', () => {
    const e = EXEMPLE_DE_FICHES
    expect(e.resume.length).toBeGreaterThan(0)
    expect(e.carte.branches.length).toBeGreaterThanOrEqual(3)
    expect(e.carte.branches.length).toBeLessThanOrEqual(6)
    expect(e.carte.branches.every((b) => b.titre.length <= 40 && b.idees.length > 0)).toBe(true)
    expect(e.fiches.length).toBeGreaterThanOrEqual(4)
    expect(e.qcm.length).toBeGreaterThanOrEqual(3)
    for (const q of e.qcm) {
      expect(q.juste, q.question).toBeGreaterThanOrEqual(0)
      expect(q.juste, q.question).toBeLessThan(q.reponses.length)
      expect(new Set(q.reponses.map((r) => r.toLowerCase())).size, q.question).toBe(q.reponses.length)
    }
  })

  it('« MES FICHES » EST DANS EXAMENS BLANCS, ET L’ASSISTANT EN FAIT À PARTIR D’UNE PHOTO', () => {
    const app = lire('App.tsx')
    expect(app).toContain('<Route path="/fiches" element={<Guard><MesFiches /></Guard>} />')
    expect(lire('screens/MesFiches.tsx')).toContain('<EnteteQuizEleve />')
    expect(lire('components/EnteteEleve.tsx')).toContain("{ to: '/fiches', mot: 'Mes fiches' }")
    expect(lire('App.tsx')).toContain("aussi: ['/quiz', '/olympiades/equipe', '/fiches']")
    expect(lire('screens/Assistant.tsx')).toContain('Faire des fiches de ce cours')
  })

  it('LE SITE MONTRE UN EXEMPLE MARQUÉ COMME TEL, SANS APPEL À L’IA', () => {
    expect(lire('site/PagePublique.tsx')).toContain('<ExempleDeFiches />')
    expect(lire('fiches/ExempleDeFiches.tsx')).toContain('<FichesDuCours contenu={EXEMPLE_DE_FICHES} exemple />')
    expect(lire('fiches/FichesDuCours.tsx')).toContain('fiches-cours__exemple')
    expect(lire('fiches/exemple.ts')).not.toContain('fiches.creer')
  })
})
