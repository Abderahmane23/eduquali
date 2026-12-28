import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { LABOS } from '../labo/defis'
import type { CoursDeMatiere, IndexDesCours } from './types'

/**
 * Les cours de 10e (28/12) : chaque fichier de matière tient son schéma, et
 * l'index de l'onglet suit les fichiers (`npm run lecons` le refait).
 */
const DOSSIER = 'public/lecons/10e'
const fichiers = existsSync(DOSSIER) ? readdirSync(DOSSIER).filter((f) => f.endsWith('.json') && f !== 'index.json') : []
const lire = <T,>(f: string) => JSON.parse(readFileSync(`${DOSSIER}/${f}`, 'utf-8')) as T

describe('les cours de 10e à lire', () => {
  it('LES NEUF MATIÈRES SONT LÀ', () => {
    expect(fichiers.map((f) => f.replace('.json', '')).sort()).toEqual(
      ['anglais', 'chimie', 'ecm', 'francais', 'geographie', 'histoire', 'maths', 'physique', 'svt'],
    )
  })

  for (const fichier of fichiers) {
    it(`${fichier} : chapitres, sections, exercices et labos tiennent le schéma`, () => {
      const cours = lire<CoursDeMatiere>(fichier)
      expect(cours.id).toBe(fichier.replace('.json', ''))
      expect(cours.niveau).toBe('10e année')
      const ids = cours.chapitres.map((c) => c.id)
      expect(new Set(ids).size, 'ids uniques').toBe(ids.length)
      for (const c of cours.chapitres) {
        expect(c.id, c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
        expect(c.sections.length, c.id).toBeGreaterThanOrEqual(2)
        expect(c.aRetenir.length, c.id).toBeGreaterThanOrEqual(3)
        expect(c.exercices.length, c.id).toBeGreaterThanOrEqual(3)
        for (const e of c.exercices) {
          expect(e.bonne, `${c.id} : ${e.question}`).toBeGreaterThanOrEqual(0)
          expect(e.bonne, `${c.id} : ${e.question}`).toBeLessThan(e.choix.length)
        }
        if (c.labo) expect(LABOS.map((l) => l.id), `${c.id} : labo`).toContain(c.labo)
        // Le produit vouvoie : pas de « tu » adressé au lecteur. Les paroles
        // citées entre guillemets (un dialogue à rapporter) et l'anglais ne
        // comptent pas ; « ton » est souvent le nom (« le ton d'une lettre »).
        // Le discours rapporté cite des paroles au « tu » : c'est son sujet.
        if (cours.id !== 'anglais' && c.id !== 'discours-rapporte') {
          const texte = JSON.stringify(c).replace(/«[^»]*»/g, '').replace(/“[^”]*”/g, '')
          // Des bornes Unicode : `\b` coupe un mot à chaque lettre accentuée.
          expect(texte, `${c.id} tutoie`).not.toMatch(/(?<![\p{L}])(tu|toi|ta|tes)(?![\p{L}\-’'])/iu)
        }
      }
    })
  }

  it('L’INDEX DE L’ONGLET SUIT LES FICHIERS', () => {
    const index = lire<IndexDesCours>('index.json')
    for (const m of index.matieres) {
      const cours = lire<CoursDeMatiere>(`${m.id}.json`)
      expect(m.chapitres.map((c) => c.id)).toEqual(cours.chapitres.map((c) => c.id))
      expect(m.chapitres.map((c) => c.titre)).toEqual(cours.chapitres.map((c) => c.titre))
    }
    expect(index.matieres.length).toBe(fichiers.length)
  })

  it('UN ONGLET « COURS » POUR L’ÉLÈVE ET LE PROFESSEUR', () => {
    const app = readFileSync('src/App.tsx', 'utf-8')
    expect(app).toContain("{ to: '/lecons', label: 'Cours', icon: 'book' as const, aussi: ['/cours'] }")
    expect(app).toContain("{ to: '/lecons', label: 'Cours', icon: 'book' as const },")
    expect(app).toContain("label: 'Mes cours vidéo'")
  })
})
