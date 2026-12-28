import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ASTRES } from './calculs'
import { LABOS } from './defis'
import { INTRODUCTIONS } from './introductions'
import { CANDIDATS_PAR_LANGUE } from './labos/phrase.regles'
import { forceDeLaVitesse, vitesseDeLaForce } from './labos/projectile.regles'

/**
 * Les notes du propriétaire sur le labo, le 28/12 : moins de texte, une
 * entrée (définition, objectif, premier geste) avant les cinq défis, des
 * mesures sur les axes, la masse et la taille de la bille, les planètes, le
 * choix de la langue, la force de poussée.
 */
const lire = (chemin: string) => readFileSync(`src/labo/${chemin}`, 'utf-8')

describe('le labo du 28/12', () => {
  it('CHAQUE LABO A SA DÉFINITION, SON OBJECTIF ET SON PREMIER GESTE, COURTS', () => {
    for (const labo of LABOS) {
      const intro = INTRODUCTIONS[labo.id]
      expect(intro, labo.id).toBeDefined()
      for (const phrase of [intro.definition, intro.objectif, intro.geste]) {
        expect(phrase.split(/\s+/).length, `${labo.id} : ${phrase}`).toBeLessThanOrEqual(20)
      }
    }
  })

  it('LES DÉFIS PARAISSENT APRÈS LE PREMIER GESTE', () => {
    const tableau = lire('LaboTableau.tsx')
    expect(tableau).toContain("data-debut={commence ? 'fait' : 'attendu'}")
    expect(tableau).toContain('onPointerDownCapture={commencer}')
  })

  it('LES PLANÈTES ÉTUDIÉES, CHACUNE AVEC SON g, SANS DOUBLON', () => {
    expect(ASTRES.map((a) => a.id)).toEqual(['terre', 'lune', 'mars', 'venus', 'jupiter', 'saturne'])
    expect(new Set(ASTRES.map((a) => a.g)).size).toBe(ASTRES.length)
  })

  it('LA BILLE A UNE MASSE ET UN DIAMÈTRE, ET LA CHUTE SE LIT SECONDE PAR SECONDE', () => {
    const tableau = lire('LaboTableau.tsx')
    expect(tableau).toContain('titre="Poids de la bille"')
    expect(tableau).toContain('<summary className="labo__pli-titre">Seconde par seconde</summary>')
  })

  it('LA FORCE DE POUSSÉE DONNE LA VITESSE AU DÉPART', () => {
    expect(vitesseDeLaForce(100)).toBe(20)
    expect(forceDeLaVitesse(20)).toBe(100)
  })

  it('LA LANGUE SE CHOISIT, ET LES DÉFIS SUIVENT', () => {
    expect(CANDIDATS_PAR_LANGUE.fr().every((c) => c.cible?.startsWith('fr-'))).toBe(true)
    expect(CANDIDATS_PAR_LANGUE.en().every((c) => c.cible?.startsWith('en-'))).toBe(true)
  })

  it('L’AXE DE LA LENTILLE PORTE SES MESURES', () => {
    expect(lire('labos/Optique.tsx')).toContain("cm === 60 ? '60 cm' : cm")
  })
})
