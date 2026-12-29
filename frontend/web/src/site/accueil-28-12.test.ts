import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ACCUEIL, FONCTIONNALITES, TEMOIGNAGES } from './contenu'
import { DEFIS_PAR_JOUR, LABOS } from '../labo/defis'

/**
 * L'accueil du site (28/12 au soir) : la mission et trois portes, puis une
 * section par public — élèves et apprenants, professeurs ou formateurs,
 * écoles et cabinets — avec les témoignages et le labo entre les deux.
 */
const accueil = readFileSync('src/site/AccueilDuSite.tsx', 'utf-8')
const animation = readFileSync('src/site/AnimationDuHero.tsx', 'utf-8')

describe('l’accueil du site', () => {
  it('LES SECTIONS DANS L’ORDRE DEMANDÉ', () => {
    const reperes = [
      '<AnimationDuHero />',
      'id="apprendre"',
      'TEMOIGNAGES.liste',
      '<LaboTableau mode="visiteur" />',
      'id="enseigner"',
      'id="etablissements"',
    ]
    const places = reperes.map((r) => accueil.indexOf(r))
    for (const p of places) expect(p).toBeGreaterThan(-1)
    expect([...places].sort((a, b) => a - b)).toEqual(places)
  })

  it('LA MISSION EN PREMIER', () => {
    expect(accueil).toMatch(/<DrapeauGuineen \/>\s+\{page\.hero\.surTitre\}/)
    expect(ACCUEIL.hero.surTitre).toBe('Notre mission')
    // Le drapeau de la Guinée : rouge, jaune, vert.
    expect(accueil).toContain('fill="#ce1126"')
    expect(accueil).toContain('fill="#fcd116"')
    expect(accueil).toContain('fill="#009460"')
    expect(ACCUEIL.hero.titre.avant).toBe('Le savoir, par des Guinéens, ')
    expect(ACCUEIL.hero.titre.surligne).toBe('pour les Guinéens.')
  })

  it('L’ANIMATION : L’ASSISTANT, LE LABO, LE COURS, L’EXERCICE, LA CARTE MENTALE', () => {
    // Quatre scènes, vingt secondes par tour (revue du 28/12 : « trop rapide ») ;
    // la cinquième, « document → carte mentale », au lot 7 (29/12).
    const durees = [...animation.matchAll(/duree: (\d+)/g)].map((m) => Number(m[1]))
    expect(durees).toHaveLength(5)
    expect(animation).toContain("{ id: 'carte', duree: 5400, barre: 'Fiches · Carte mentale' }")
    expect(animation).toContain('Faire la carte mentale')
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

  it('TROIS PORTES, ET UNE SECTION PAR PUBLIC', () => {
    expect(ACCUEIL.hero.portes.map((p) => p.vers)).toEqual(['#apprendre', '#enseigner', '#etablissements'])
    expect(ACCUEIL.apprendre.etiquette).toBe('Élèves et apprenants')
    expect(ACCUEIL.enseigner.etiquette).toBe('Professeurs ou formateurs')
    expect(ACCUEIL.etablissements.colonnes.map((c) => c.titre)).toEqual(['Écoles', 'Cabinets de formation'])
  })

  it('RIEN D’INVENTÉ : LES LABOS ET LES DÉFIS SONT COMPTÉS', () => {
    expect(LABOS).toHaveLength(16)
    expect(DEFIS_PAR_JOUR).toBe(5)
    expect(ACCUEIL.labo.texte).toMatch(/^Seize labos, et cinq nouveaux défis/)
    // Ce qui n'existe pas encore ne s'écrit pas.
    const tout = JSON.stringify(ACCUEIL) + JSON.stringify(FONCTIONNALITES)
    expect(tout).not.toMatch(/terminale|20\+|secteurs|audio/)
  })

  it('LA PAGE DES FONCTIONNALITÉS : HUIT BLOCS FERMÉS', () => {
    // Le Studio IA entre le 28/12 (lot 2), avec sa vraie capture.
    expect(FONCTIONNALITES.liste.map((f) => f.titre)).toEqual([
      'Assistant IA',
      'Studio IA',
      'Labos',
      'Olympiades',
      'Cours en direct',
      'Cours vidéo',
      'Examens et quiz',
      'Classes virtuelles',
    ])
    const page = readFileSync('src/site/Fonctionnalites.tsx', 'utf-8')
    expect(page).toContain('<details className="fonction" id={f.cle}>')
    expect(page).not.toContain('<details className="fonction" open')
  })
})
