import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { TEMOIGNAGES } from './contenu'

/**
 * L'accueil du site (28/12), dans l'ordre demandé par le propriétaire : la
 * mission et l'animation, les témoignages, un labo à essayer, les cours
 * vidéo et leurs messages aux élèves.
 */
const accueil = readFileSync('src/site/AccueilDuSite.tsx', 'utf-8')
const animation = readFileSync('src/site/AnimationDuHero.tsx', 'utf-8')

describe('l’accueil du site', () => {
  it('LES SECTIONS DANS L’ORDRE DEMANDÉ', () => {
    const reperes = ['<AnimationDuHero />', 'TEMOIGNAGES.liste', '<LaboTableau mode="visiteur" />', 'POUR_L_ELEVE.map']
    const places = reperes.map((r) => accueil.indexOf(r))
    for (const p of places) expect(p).toBeGreaterThan(-1)
    expect([...places].sort((a, b) => a - b)).toEqual(places)
  })

  it('LA MISSION EN PREMIER', () => {
    expect(accueil).toContain('<p className="etiquette">Notre mission</p>')
    expect(accueil).toContain('before="Le savoir, par des Guinéens, " accented="pour les Guinéens."')
  })

  it('L’ANIMATION : L’ASSISTANT, LE LABO, LE COURS, L’EXERCICE', () => {
    expect(animation).toContain("const SCENES = ['chat', 'labo', 'cours', 'exercice'] as const")
    expect(animation).toContain('Labo · Chute libre →')
    expect(animation).toContain('Faire les 4 exercices')
    expect(animation).toContain("prefers-reduced-motion: reduce")
  })

  it('LES TROIS TÉMOIGNAGES DONNÉS', () => {
    expect(TEMOIGNAGES.liste.map((t) => t.nom)).toEqual(['Ibrahim Sylla', 'Mariam Condé', 'Mamadou Sako'])
  })

  it('LES MESSAGES AUX ÉLÈVES', () => {
    expect(accueil).toContain('Apprenez avec votre professeur, et faites-le gagner plus.')
    expect(accueil).toContain('Ne manquez plus un cours, même absent de l’école.')
  })
})
