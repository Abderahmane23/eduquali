import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  TAILLE_EQUIPE_DE_VILLE,
  cleDeVille,
  dansLaSemaine,
  equipeDeVille,
  fenetreDInscription,
  equipeDe,
  relaisComplet,
  resultatsDEpreuve,
  semaineDeLaSaison,
  tableauDesMedailles,
  TOUR_DE_GUINEE,
  villeDuTour,
  type Equipe,
} from './olympiades.ts'

function equipe(cle: string, nom: string, ecoleId: string | null = null): Equipe {
  return { cle, nom, ecoleId, ecoleNom: ecoleId ? `École ${ecoleId}` : null }
}

describe('les Olympiades EduQuali (20/12)', () => {
  it('LE RELAIS : 8 ÉLÈVES SUR 10 AU MOINS', () => {
    assert.equal(relaisComplet(8, 10), true)
    assert.equal(relaisComplet(7, 10), false)
    assert.equal(relaisComplet(4, 5), true)
    assert.equal(relaisComplet(0, 0), false)
  })

  it('L’ÉQUIPE : LA CLASSE, SINON LA VILLE', () => {
    assert.equal(
      equipeDe({ classeId: 'c1', classeNom: 'Terminale A', ecoleId: 'e1', ecoleNom: 'Lycée X' }).nom,
      'Terminale A · Lycée X',
    )
    assert.equal(equipeDe({ ville: 'Kindia' }).nom, 'Indépendants de Kindia')
    assert.equal(equipeDe({ ville: 'Kérouané' }).cle, equipeDe({ ville: 'kerouane' }).cle)
    assert.equal(cleDeVille(''), 'guinee')
  })

  it('UNE ÉQUIPE SANS RELAIS NE MARQUE PAS, MÊME AVEC DE BONNES NOTES', () => {
    const membres = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}`)
    const equipes = new Map([
      ['a', { equipe: equipe('a', 'A'), membres: membres('a', 10) }],
      ['b', { equipe: equipe('b', 'B'), membres: membres('b', 10) }],
    ])
    const notes = new Map<string, number>()
    membres('a', 8).forEach((m) => notes.set(m, 12))
    membres('b', 7).forEach((m) => notes.set(m, 19))
    const r = resultatsDEpreuve(equipes, notes)
    assert.equal(r[0].equipe.cle, 'a')
    assert.equal(r[0].medaille, 'OR')
    assert.equal(r[0].moyenne, 12)
    assert.equal(r[1].relais, false)
    assert.equal(r[1].medaille, null)
  })

  it('moins de cinq élèves : on court, sans médaille', () => {
    const equipes = new Map([['p', { equipe: equipe('p', 'P'), membres: ['x', 'y'] }]])
    const r = resultatsDEpreuve(equipes, new Map([['x', 20], ['y', 20]]))
    assert.equal(r[0].relais, true)
    assert.equal(r[0].medaille, null)
  })

  it('LE TABLEAU : L’OR D’ABORD, ET LA VILLE ATTEINTE SUR LE TOUR', () => {
    const tableau = tableauDesMedailles([
      [
        { equipe: equipe('a', 'A', 'e1'), membres: 10, participants: 9, relais: true, moyenne: 14, medaille: 'ARGENT' },
        { equipe: equipe('b', 'B', 'e2'), membres: 10, participants: 10, relais: true, moyenne: 15, medaille: 'OR' },
      ],
      [
        { equipe: equipe('a', 'A', 'e1'), membres: 10, participants: 9, relais: true, moyenne: 16, medaille: 'OR' },
      ],
    ])
    assert.equal(tableau[0].cle, 'a')
    assert.equal(tableau[0].etapes, 2)
    assert.equal(tableau[0].ville, 'Coyah')
    assert.equal(tableauDesMedailles([[
      { equipe: equipe('v', 'V'), membres: 10, participants: 10, relais: true, moyenne: 10, medaille: 'OR' },
    ]], true).length, 0)
  })

  it('VINGT VILLES, DE CONAKRY À NZÉRÉKORÉ', () => {
    assert.equal(TOUR_DE_GUINEE.length, 20)
    assert.equal(villeDuTour(0), 'Conakry')
    assert.equal(villeDuTour(99), 'Nzérékoré')
  })

  it('la saison 1 : vingt semaines, du 11 janvier au 30 mai 2027', () => {
    assert.equal(semaineDeLaSaison('2027-01-11', '2027-05-30', new Date('2027-01-11T08:00:00Z')), 1)
    assert.equal(semaineDeLaSaison('2027-01-11', '2027-05-30', new Date('2027-05-30T20:00:00Z')), 20)
    assert.equal(semaineDeLaSaison('2027-01-11', '2027-05-30', new Date('2026-12-20T08:00:00Z')), null)
  })

  it('LES ÉQUIPES DE VILLE : QUINZE AU PLUS, DANS L’ORDRE D’INSCRIPTION', () => {
    assert.equal(TAILLE_EQUIPE_DE_VILLE, 15)
    assert.equal(equipeDeVille('Kindia', 'BAC', 0, 10).nom, 'Indépendants de Kindia')
    assert.equal(equipeDeVille('Conakry', 'BAC', 14, 40).cle, 'ville:conakry:BAC:1')
    assert.equal(equipeDeVille('Conakry', 'BAC', 15, 40).cle, 'ville:conakry:BAC:2')
    assert.equal(equipeDeVille('Conakry', 'BAC', 15, 40).nom, 'Indépendants de Conakry · équipe 2')
    assert.notEqual(equipeDeVille('Labé', 'BEPC', 0, 5).cle, equipeDeVille('Labé', 'BAC', 0, 5).cle)
  })

  it('UNE ÉPREUVE NE S’OUVRE QUE PENDANT SA SEMAINE', () => {
    assert.equal(dansLaSemaine('2027-01-11', new Date('2027-01-11T00:00:00Z')), true)
    assert.equal(dansLaSemaine('2027-01-11', new Date('2027-01-17T23:59:00Z')), true)
    assert.equal(dansLaSemaine('2027-01-11', new Date('2027-01-18T00:00:00Z')), false)
    assert.equal(dansLaSemaine('2027-01-11', new Date('2027-01-10T23:00:00Z')), false)
  })

  it('LA QUESTION « PARTICIPEZ-VOUS ? » : SEPT JOURS AVANT, JUSQU’À LA FIN DE LA PREMIÈRE SEMAINE', () => {
    assert.equal(fenetreDInscription('2027-01-11', new Date('2027-01-04T00:00:00Z')), true)
    assert.equal(fenetreDInscription('2027-01-11', new Date('2027-01-03T23:00:00Z')), false)
    assert.equal(fenetreDInscription('2027-01-11', new Date('2027-01-17T23:00:00Z')), true)
    assert.equal(fenetreDInscription('2027-01-11', new Date('2027-01-18T00:00:00Z')), false)
  })
})
