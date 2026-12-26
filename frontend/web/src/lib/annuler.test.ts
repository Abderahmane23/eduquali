import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { annulerLeGeste, DELAI_POUR_ANNULER, differer, lireLesGestes } from './annuler'

/**
 * « Annuler » pendant cinq secondes sur les gestes qui détruisent (lot 6, 26/12).
 */
const cache = (cle: string) => lireLesGestes().attente?.cle === cle || lireLesGestes().caches.has(cle)

describe('le geste différé', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    annulerLeGeste()
  })
  afterEach(() => vi.useRealTimers())

  it('RIEN NE PART AVANT CINQ SECONDES ; ENSUITE, UNE FOIS, ET L’ÉLÉMENT RESTE CACHÉ', async () => {
    const faire = vi.fn(() => Promise.resolve())
    const apres = vi.fn()
    differer({ cle: 'eleve:1', texte: 'Retiré.', faire, apres })
    expect(cache('eleve:1')).toBe(true)
    vi.advanceTimersByTime(DELAI_POUR_ANNULER - 1)
    expect(faire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(faire).toHaveBeenCalledTimes(1)
    await vi.runAllTimersAsync()
    expect(apres).toHaveBeenCalledTimes(1)
    // Une liste encore en cache ne le réaffiche pas.
    expect(cache('eleve:1')).toBe(true)
  })

  it('« ANNULER » : RIEN N’EST ENVOYÉ, ET L’ÉLÉMENT REVIENT', () => {
    const faire = vi.fn(() => Promise.resolve())
    differer({ cle: 'quiz:2', texte: 'Supprimé.', faire })
    annulerLeGeste()
    vi.advanceTimersByTime(DELAI_POUR_ANNULER * 2)
    expect(faire).not.toHaveBeenCalled()
    expect(cache('quiz:2')).toBe(false)
  })

  it('UN SECOND GESTE ENVOIE LE PREMIER', () => {
    const premier = vi.fn(() => Promise.resolve())
    const second = vi.fn(() => Promise.resolve())
    differer({ cle: 'a', texte: 'A', faire: premier })
    differer({ cle: 'b', texte: 'B', faire: second })
    expect(premier).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
    expect(lireLesGestes().attente?.cle).toBe('b')
  })

  it('UN REFUS DU SERVEUR : L’ÉLÉMENT REVIENT, ET LA BARRE DIT POURQUOI', async () => {
    differer({ cle: 'cours:3', texte: 'Supprimé.', faire: () => Promise.reject(new Error('Trois familles ont payé ce cours.')) })
    vi.advanceTimersByTime(DELAI_POUR_ANNULER)
    await Promise.resolve()
    await Promise.resolve()
    expect(cache('cours:3')).toBe(false)
    expect(lireLesGestes().refus).toBe('Trois familles ont payé ce cours.')
  })
})

describe('les gestes qui détruisent', () => {
  const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

  it('SEPT GESTES ONT LEUR « ANNULER », ET LA CONFIRMATION SUR PLACE EST PARTIE', () => {
    for (const [ecran, cle] of [
      ['screens/ClasseEcole.tsx', 'cle: `eleve:${id}:${eleve.id}`'],
      ['screens/Configuration.tsx', 'cle: `professeur:${p.id}`'],
      ['screens/Dossier.tsx', 'cle: `experience:${id}`'],
      ['screens/MesSeancesProf.tsx', 'cle: `seance:${seance.id}`'],
      ['screens/Quiz.tsx', 'cle: `quiz:${quizId}`'],
      ['screens/CourseStudio.tsx', 'cle: `cours:${cours.id}`'],
      ['screens/MesFiches.tsx', 'cle: `fiche:${id}`'],
    ]) {
      const code = lire(ecran)
      expect(code, ecran).toContain(cle)
      expect(code, ecran).not.toMatch(/Confirmer l’annulation|Confirmer la suppression|setARetirer|setConfirme\(/)
    }
  })

  it('LA BARRE VIT DANS L’APPLICATION, ET SON TRAIT DURE LE DÉLAI PROMIS', () => {
    expect(lire('App.tsx')).toContain('{visiteur ? null : <BarreAnnuler />}')
    expect(DELAI_POUR_ANNULER).toBe(5000)
    expect(lire('styles/app.css')).toContain('animation: annuler-temps 5s linear forwards;')
    // La suppression du compte garde sa confirmation forte.
    expect(lire('components/MonCompte.tsx')).not.toContain('differer(')
  })
})
