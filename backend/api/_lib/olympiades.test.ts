import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

describe('saison 1 : Conakry d’abord, dix élèves par école (25/12)', () => {
  it('UNE ÉCOLE DE CONAKRY, OU DE L’UNE DE SES COMMUNES', async () => {
    const { aConakry } = await import('./olympiades.ts')
    for (const lieu of ['Conakry', 'conakry', 'Ratoma', 'Kaloum, Conakry', 'Matoto', 'Gbessia', 'Lambanyi']) {
      assert.equal(aConakry(lieu), true, lieu)
    }
    for (const lieu of ['Kindia', 'Labé', 'Nzérékoré', '', null]) assert.equal(aConakry(lieu), false, String(lieu))
    // La commune peut être dans le second champ (district).
    assert.equal(aConakry('', 'Dixinn'), true)
  })

  it('L’ÉQUIPE D’UNE ÉCOLE PORTE SON NOM, ET SA CLÉ', async () => {
    const { equipeDeLEcole, ELEVES_PAR_ECOLE } = await import('./olympiades.ts')
    assert.deepEqual(equipeDeLEcole('e1', 'Lycée Donka'), { cle: 'ecole:e1', nom: 'Lycée Donka', ecoleId: 'e1', ecoleNom: 'Lycée Donka' })
    assert.equal(ELEVES_PAR_ECOLE, 10)
  })

  it('LA ROUTE D’INSCRIPTION EXIGE CONAKRY ET DIX ÉLÈVES, PAR LA FONCTION DE 0113', () => {
    const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const i = routes.indexOf("app.post('/olympiades/inscription'")
    const route = routes.slice(i, routes.indexOf('\n})\n', i))
    assert.ok(route.includes('if (!aConakry('))
    assert.ok(route.includes('.length(ELEVES_PAR_ECOLE)'))
    assert.ok(route.includes("rpc('choisir_les_dix'"))
    const sql = readFileSync(new URL('../../supabase/migrations/0113_les_dix_eleves_de_l_ecole.sql', import.meta.url), 'utf-8')
    assert.match(sql, /array_length\(p_eleves, 1\) is distinct from 10/)
    assert.match(sql, /s\.student_user_id is not null/)
    assert.match(sql, /c\.institution_id = p_institution/)
  })
})
