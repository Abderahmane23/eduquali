import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { TableauEcole } from '../api/server'
import { semainesAffichees } from './ecole'

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

const vide = (jours: number, parSemaine: TableauEcole['parSemaine'] = []): TableauEcole =>
  ({ jours, parSemaine } as unknown as TableauEcole)

describe('le tableau de bord de l’école, même sans donnée (20/12)', () => {
  it('LE GRAPHIQUE GARDE SES SEMAINES, VIDES, QUAND LE SERVEUR N’EN REND PAS', () => {
    const quatre = semainesAffichees(vide(30), new Date(2026, 11, 20))
    expect(quatre).toHaveLength(4)
    expect(quatre.every((s) => s.places === 0 && s.presences === 0)).toBe(true)
    // Des lundis, du plus ancien au plus récent ; le dernier est cette semaine.
    expect(quatre[3].semaine).toBe('2026-12-14')
    expect(quatre[0].semaine).toBe('2026-11-23')
    expect(semainesAffichees(vide(90), new Date(2026, 11, 20))).toHaveLength(13)
  })

  it('les semaines du serveur passent telles quelles', () => {
    const reelles = [
      { semaine: '2026-12-07', places: 30, presences: 22 },
      { semaine: '2026-12-14', places: 40, presences: 31 },
    ]
    expect(semainesAffichees(vide(30, reelles))).toBe(reelles)
  })

  it('TOUTES LES CARTES S’AFFICHENT, ET LE NOM EST CELUI DE L’ÉTABLISSEMENT', () => {
    const ecran = lire('../screens/Ecole.tsx')
    const tableau = ecran.slice(ecran.indexOf('export function TableauEcole'), ecran.indexOf('function Arrivee'))
    expect(tableau).not.toContain('estVide(')
    expect(tableau).toContain('ecole={tableau?.ecole.nom')
    expect(tableau).not.toContain('session?.displayName')
    // Aucune carte ne se retire quand sa liste est vide.
    expect(ecran).not.toMatch(/if \((liste|prochaines)\.length === 0\) return null/)
    expect(ecran).not.toContain('if (semaines.length < 2) return null')
  })
})

describe('créer une classe avec ses professeurs et ses élèves (20/12)', () => {
  it('LES ÉLÈVES SE COLLENT ET UN PROFESSEUR S’INSCRIT DANS LE MÊME FORMULAIRE', () => {
    const ecran = lire('../screens/Configuration.tsx')
    const debut = ecran.indexOf('function NouvelleClasse')
    const formulaire = ecran.slice(debut, ecran.indexOf('function ClasseCard', debut))
    expect(formulaire).toContain('ecole.ajouterEleves(classeId, eleves)')
    expect(formulaire).toContain('<AjouterProfesseur')
    expect(formulaire).toContain('lireListeCollee(colle)')
  })
})
