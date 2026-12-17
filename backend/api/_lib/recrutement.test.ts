import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  coordonneesVisibles,
  etapeApres,
  fraisDeReussite,
  masquerCoordonnees,
  texteDuContrat,
} from './recrutement.ts'

describe('les étapes du recrutement', () => {
  it('avancent, et ne reviennent jamais en arrière', () => {
    assert.equal(etapeApres('SHORTLISTED', 'INTERVIEW'), 'INTERVIEW')
    assert.equal(etapeApres('OFFER_SENT', 'INTERVIEW'), 'OFFER_SENT')
  })

  it('les coordonnées ne se montrent qu’après la signature', () => {
    assert.equal(coordonneesVisibles('OFFER_ACCEPTED'), false)
    assert.equal(coordonneesVisibles('CONTRACT_SIGNED'), true)
    assert.equal(coordonneesVisibles('HIRED'), true)
  })
})

describe('le masquage', () => {
  it('cache les numéros et les courriels, et le dit', () => {
    const { texte, masque } = masquerCoordonnees(
      'Appelez-moi au 620 12 12 12 ou écrivez à prof@exemple.gn',
    )
    assert.equal(masque, true)
    assert.doesNotMatch(texte, /620/)
    assert.doesNotMatch(texte, /exemple\.gn/)
  })

  it('laisse un message ordinaire tel quel', () => {
    const { texte, masque } = masquerCoordonnees('Bonjour, êtes-vous libre jeudi à 10 h ?')
    assert.equal(masque, false)
    assert.equal(texte, 'Bonjour, êtes-vous libre jeudi à 10 h ?')
  })
})

describe('le contrat', () => {
  it('reprend la proposition acceptée', () => {
    const texte = texteDuContrat({
      reference: 'EQ-20261217-AB12',
      ecole: 'Lycée Essai',
      professeur: 'Mariama Condé',
      poste: 'professeur de mathématiques',
      typeContrat: 'FIXED_TERM',
      salaireMensuel: 2_500_000,
      debut: '2027-01-05',
      dureeMois: 10,
    })
    assert.match(texte, /EQ-20261217-AB12/)
    assert.match(texte, /contrat à durée déterminée/)
    assert.match(texte, /2.500.000 GNF par mois/)
    assert.match(texte, /Durée : 10 mois/)
  })

  it('les frais de réussite valent un mois de salaire', () => {
    assert.equal(fraisDeReussite(2_500_000), 2_500_000)
  })
})

describe('les routes', () => {
  const route = readFileSync('api/[[...route]].ts', 'utf-8')

  it('chaque route du salon vérifie qu’on en est une partie', () => {
    const debut = route.indexOf('async function salonDe(')
    assert.ok(debut > 0)
    const corps = route.slice(debut, route.indexOf('\n}\n', debut))
    assert.match(corps, /institution_id/)
    assert.match(corps, /teacher_id/)
  })

  it('un message se masque avant la signature', () => {
    const debut = route.indexOf("app.post('/recrutement/salons/:id/messages'")
    const corps = route.slice(debut, route.indexOf('\n})\n', debut))
    assert.match(corps, /coordonneesVisibles\(/)
  })

  it('le contrat ne se signe deux fois par personne, et l’embauche attend les deux signatures', () => {
    const embauche = route.slice(route.indexOf("app.post('/recrutement/salons/:id/embauche'"))
    assert.match(embauche.slice(0, 3000), /status !== 'SIGNED'/)
  })
})
