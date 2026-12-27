import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { defisDuJour } from './defis'
import { candidatsComplexes } from './labos/complexes.regles'
import { candidatsDroites } from './labos/droites.regles'
import { candidatsGenetique } from './labos/genetique.regles'
import { candidatsOptique } from './labos/optique.regles'
import { candidatsTangente } from './labos/tangente.regles'

/*
 * Les textes des labos (revue du 24/12, lot 6) : un seul mot pour une même
 * chose, des indices qui disent la règle et non le geste, et aucune promesse
 * que le produit ne mesure pas.
 */
const lire = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')
const SOURCES = [
  ...readdirSync('src/labo/labos').filter((f) => !f.includes('.test.')).map((f) => `labo/labos/${f}`),
  'labo/defis.ts',
  'labo/explications.ts',
  'labo/communs.tsx',
  'labo/LaboTableau.tsx',
]
/** Ce qu'un élève lit dans un fichier : ses lignes, sans les commentaires ni les noms du code. */
const textes = (chemin: string) =>
  lire(chemin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((ligne) => !/^\s*(\/\/|\*)/.test(ligne))

describe('les textes des labos', () => {
  it('UN SEUL MOT : « COEFFICIENT DIRECTEUR », JAMAIS « PENTE »', () => {
    const tous = [...candidatsDroites(), ...candidatsTangente()]
    for (const c of tous) {
      expect(c.consigne, c.consigne).not.toMatch(/pente/i)
      expect(c.indice, c.indice).not.toMatch(/pente/i)
    }
    // Le labo des fonctions, sur quatre mois de défis.
    for (let j = 0; j < 120; j++) {
      const jour = new Date(Date.UTC(2026, 11, 1 + j)).toISOString().slice(0, 10)
      for (const d of defisDuJour(jour).fonctions) {
        expect(`${d.consigne} ${d.indice}`, jour).not.toMatch(/pente/i)
      }
    }
    // Et à l'écran : la phrase sous la tangente.
    expect(lire('labo/labos/Tangente.tsx')).toContain('Le coefficient directeur est positif : la fonction monte.')
    for (const source of SOURCES) {
      const visibles = textes(source).filter((l) => /['"`>].*\bpente\b/i.test(l) && !/genre: 'pente'|pente\(|const pentes|of pentes/.test(l))
      expect(visibles, source).toEqual([])
    }
  }, 30_000)

  it('UN INDICE DIT LA RÈGLE, PAS LE GESTE', () => {
    const indices = [...candidatsOptique(), ...candidatsGenetique(), ...candidatsDroites(), ...candidatsComplexes()].map((c) => c.indice)
    for (const geste of ['Éloignez l’objet', 'Placez l’objet entre', 'croisez deux fleurs roses', 'Croisez deux lignées pures', '3, 4 et 5']) {
      expect(indices.some((i) => i.includes(geste)), geste).toBe(false)
    }
    expect(indices).toContain('L’image rétrécit quand l’objet s’éloigne : à d = 2f, elle a la taille de l’objet.')
    expect(indices).toContain('Chaque descendant doit recevoir un allèle différent de chaque parent.')
    // Au collège, on n'écrit pas « Δx » ; et Δ est le discriminant dans le labo voisin.
    expect(indices.some((i) => i.includes('Δx'))).toBe(false)
  })

  it('LE FRANÇAIS DU COURS, ET PAS UN CALQUE', () => {
    const indices = candidatsComplexes().map((c) => c.indice)
    // « symétrique par rapport à », et non « se reflète dans ».
    expect(indices.some((i) => i.includes('se reflète'))).toBe(false)
    expect(indices.some((i) => i.includes('symétrique par rapport à l’axe des réels'))).toBe(true)
    // « à un quart de tour près » se lisait comme une tolérance : les quatre valeurs sont écrites.
    expect(indices.some((i) => i.includes('à un quart de tour près'))).toBe(false)
    expect(indices.some((i) => i.includes('π/4, 3π/4, −π/4 ou −3π/4'))).toBe(true)
    // « charger » est un mot de machine : on ouvre une équation, une phrase, une réaction.
    for (const source of SOURCES) {
      expect(textes(source).filter((l) => /pour charger/.test(l)), source).toEqual([])
    }
    expect(lire('labo/labos/Balance.tsx')).toContain('Touchez un défi du jour pour ouvrir son équation.')
  })

  it('LA CHOUETTE AU PLAFOND NE PARLE PAS D’UN GAIN, ET NE COMPTE PAS EN DUR', () => {
    const communs = lire('labo/communs.tsx')
    expect(communs).toContain('Vous avez déjà vos ${POINTS_DU_JOUR} points de labo du jour : les défis suivants se jouent sans points.')
    expect(communs).not.toContain('Vous avez gagné vos')
    // Le nombre de défis vient de `DEFIS_PAR_JOUR`, nulle part d'un « Cinq » écrit à la main.
    expect(communs).not.toMatch(/Cinq nouveaux défis/)
    expect(communs).toContain('Les ${DEFIS_PAR_JOUR} défis du jour sont réussis. De nouveaux défis vous attendent demain.')
  })

  it('AUCUNE PROMESSE NON MESURÉE SUR L’ÉCRAN VIDE DES EXAMENS', () => {
    const examens = lire('screens/Examens.tsx')
    expect(examens).not.toContain('chaque semaine')
    // Le sous-texte sous « Aucun examen blanc » est parti (27/12, le croquis).
    expect(examens).not.toContain('Les professeurs n’en ont pas encore publié.')
  })
})
