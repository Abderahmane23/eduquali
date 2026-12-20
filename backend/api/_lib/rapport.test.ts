import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  jetonNeuf,
  jetonValide,
  lignesDuRapport,
  periodeEnMots,
  texteWhatsApp,
  type Rapport,
} from './rapport.ts'

const RAPPORT: Rapport = {
  prenom: 'Mariama',
  semaine: '2026-12-14',
  minutes: 95,
  seances: 2,
  quiz: 1,
  examens: [{ titre: 'Mathématiques', examen: 'BAC', note: 13.5 }],
  serie: 3,
  rang: 12,
  prochaineSeance: null,
}

describe('le rapport de la semaine aux parents (20/12)', () => {
  it('LA SEMAINE SE DIT EN MOTS', () => {
    assert.equal(periodeEnMots('2026-12-14'), 'du 14 au 20 décembre')
    assert.equal(periodeEnMots('2026-12-28'), 'du 28 décembre au 3 janvier')
    assert.equal(periodeEnMots('2027-01-25'), 'du 25 au 31 janvier')
  })

  it('QUE DES FAITS COMPTÉS, AU SINGULIER COMME AU PLURIEL', () => {
    const lignes = lignesDuRapport(RAPPORT)
    assert.equal(lignes[0], '95 minutes de cours en direct (2 séances)')
    assert.equal(lignes[1], '1 quiz terminé')
    assert.equal(lignes[2], 'Examen blanc du BAC (Mathématiques) : 13,5 sur 20')
    assert.equal(lignes[3], '3 semaines de travail d’affilée')
    assert.equal(lignes[4], '12e au classement des élèves')
  })

  it('une semaine vide se dit aussi, sans ligne de série ni de rang', () => {
    const lignes = lignesDuRapport({ ...RAPPORT, minutes: 0, seances: 0, quiz: 0, examens: [], serie: 0, rang: null })
    assert.deepEqual(lignes, ['0 minute de cours en direct (0 séance)', '0 quiz terminé'])
  })

  it('LE MESSAGE WHATSAPP PORTE LE LIEN', () => {
    const texte = texteWhatsApp(RAPPORT, 'https://eduquali.com/r/abc')
    assert.match(texte, /^La semaine de Mariama sur EduQuali, du 14 au 20 décembre :/)
    assert.match(texte, /Le détail : https:\/\/eduquali\.com\/r\/abc$/)
  })

  it('un jeton de 24 caractères, sûr pour une adresse', () => {
    const jeton = jetonNeuf()
    assert.equal(jeton.length, 24)
    assert.equal(jetonValide(jeton), true)
    assert.equal(jetonValide('court'), false)
    assert.equal(jetonValide('a'.repeat(30) + '/'), false)
  })
})
