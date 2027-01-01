import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { LABOS } from '../labo/defis'
import type { CoursDeMatiere, IndexDesCours } from './types'

/**
 * Les cours écrits, de la 7e à la Terminale (28/12, puis 31/12) : chaque
 * fichier de matière tient son schéma, et l'index de chaque niveau suit les
 * fichiers (`npm run lecons` le refait).
 *
 * Un dossier par niveau sous `public/lecons/`. La Terminale a trois séries ;
 * ce qui leur est commun est écrit une fois, dans `terminale-commun/`.
 */
const RACINE = 'public/lecons'

/** Le nom que chaque fichier porte dans son champ `niveau`. */
const NOMS: Record<string, string> = {
  '7e': '7e année',
  '8e': '8e année',
  '9e': '9e année',
  '10e': '10e année',
  '11e': '11e année',
  'terminale-commun': 'Terminale',
  'terminale-se': 'Terminale SE',
  'terminale-sm': 'Terminale SM',
  'terminale-ss': 'Terminale SS',
}

const matieresDe = (dossier: string) =>
  readdirSync(`${RACINE}/${dossier}`).filter((f) => f.endsWith('.json') && f !== 'index.json')
/** Un niveau compte dès qu'il a une matière : un dossier vide est en cours d'écriture. */
const dossiers = Object.keys(NOMS).filter((d) => existsSync(`${RACINE}/${d}`) && matieresDe(d).length > 0)
const lire = <T,>(chemin: string) => JSON.parse(readFileSync(`${RACINE}/${chemin}`, 'utf-8')) as T

describe('les cours écrits de chaque niveau', () => {
  it('LES NEUF MATIÈRES DE 10e SONT LÀ', () => {
    expect(matieresDe('10e').map((f) => f.replace('.json', '')).sort()).toEqual(
      ['anglais', 'chimie', 'ecm', 'francais', 'geographie', 'histoire', 'maths', 'physique', 'svt'],
    )
  })

  for (const dossier of dossiers) {
    for (const fichier of matieresDe(dossier)) {
      it(`${dossier}/${fichier} : chapitres, sections, exercices et labos tiennent le schéma`, () => {
        const cours = lire<CoursDeMatiere>(`${dossier}/${fichier}`)
        expect(cours.id).toBe(fichier.replace('.json', ''))
        expect(cours.niveau).toBe(NOMS[dossier])
        // Hors 10e, le contenu n'a pas encore été relu par un professeur :
        // l'écran le dit au lecteur.
        if (dossier !== '10e') expect(cours.aRelire, 'aRelire').toBe(true)
        expect(cours.chapitres.length).toBeGreaterThanOrEqual(3)
        const ids = cours.chapitres.map((c) => c.id)
        expect(new Set(ids).size, 'ids uniques').toBe(ids.length)
        for (const c of cours.chapitres) {
          expect(c.id, c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
          expect(c.sections.length, c.id).toBeGreaterThanOrEqual(2)
          expect(c.aRetenir.length, c.id).toBeGreaterThanOrEqual(3)
          expect(c.exercices.length, c.id).toBeGreaterThanOrEqual(3)
          for (const e of c.exercices) {
            expect(e.choix.length, `${c.id} : ${e.question}`).toBeGreaterThanOrEqual(3)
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
  }

  const niveaux = existsSync(`${RACINE}/niveaux.json`)
    ? lire<{ niveaux: { id: string; matieres: number; chapitres: number }[] }>('niveaux.json').niveaux
    : []

  it('LA LISTE DES NIVEAUX SUIT LES DOSSIERS', () => {
    const attendus = dossiers.filter((d) => d !== 'terminale-commun')
    expect(niveaux.map((n) => n.id)).toEqual(attendus)
  })

  for (const niveau of niveaux) {
    it(`${niveau.id} : l’index de l’onglet suit les fichiers, tronc commun compris`, () => {
      const index = lire<IndexDesCours>(`${niveau.id}/index.json`)
      for (const m of index.matieres) {
        const cours = lire<CoursDeMatiere>(`${m.dossier ?? niveau.id}/${m.id}.json`)
        expect(m.chapitres.map((c) => c.id)).toEqual(cours.chapitres.map((c) => c.id))
        expect(m.chapitres.map((c) => c.titre)).toEqual(cours.chapitres.map((c) => c.titre))
      }
      expect(index.matieres.length).toBe(niveau.matieres)
      expect(index.matieres.reduce((n, m) => n + m.chapitres.length, 0)).toBe(niveau.chapitres)
      // Une matière n'y paraît qu'une fois, même écrite dans le tronc commun.
      const ids = index.matieres.map((m) => m.id)
      expect(new Set(ids).size).toBe(ids.length)
    })
  }

  it('UN ONGLET « COURS » POUR L’ÉLÈVE ET LE PROFESSEUR, « COURS ÉCRITS » POUR L’ÉCOLE', () => {
    const app = readFileSync('src/App.tsx', 'utf-8')
    expect(app).toContain("{ to: '/lecons', label: 'Cours', icon: 'book' as const, aussi: ['/cours'] }")
    expect(app).toContain("{ to: '/lecons', label: 'Cours', icon: 'book' as const },")
    expect(app).toContain("{ to: '/lecons', label: 'Cours écrits', icon: 'book' as const },")
    expect(app).toContain("label: 'Mes cours vidéo'")
  })

  it('L’ÉDITEUR A SES DEUX ROUTES', () => {
    const app = readFileSync('src/App.tsx', 'utf-8')
    expect(app).toContain('path="/lecons/nouveau"')
    expect(app).toContain('path="/lecons/perso/:id/modifier"')
  })
})
