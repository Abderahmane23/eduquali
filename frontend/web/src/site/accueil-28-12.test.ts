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
    expect(accueil).toMatch(/<DrapeauGuineen \/>\s+Notre mission/)
    // Le drapeau de la Guinée : rouge, jaune, vert.
    expect(accueil).toContain('fill="#ce1126"')
    expect(accueil).toContain('fill="#fcd116"')
    expect(accueil).toContain('fill="#009460"')
    expect(accueil).toContain('before="Le savoir, par des Guinéens, " accented="pour les Guinéens."')
  })

  it('L’ANIMATION : L’ASSISTANT, LE LABO, LE COURS, L’EXERCICE', () => {
    // Quatre scènes, vingt secondes par tour (revue du 28/12 : « trop rapide »).
    const durees = [...animation.matchAll(/duree: (\d+)/g)].map((m) => Number(m[1]))
    expect(durees).toHaveLength(4)
    expect(durees.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(17800)
    expect(animation).toContain('Labo · Chute libre →')
    // Le vrai chapitre, et l'assistant qui écrit avant de répondre.
    expect(animation).toContain('Ec = ½ × m × v²')
    expect(animation).toContain('<Ecrit de=')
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
