import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  ajouterSemaines,
  BADGES,
  badgesDe,
  niveauAtteint,
  calculerSerie,
  compterActivites,
  estUneActivite,
  lundiDe,
  objectifDeLaSemaine,
} from './progression.ts'

// Mercredi 16 décembre 2026 ; son lundi est le 14.
const MERCREDI = new Date('2026-12-16T10:00:00Z')

describe('la progression de l’élève (20/12)', () => {
  it('UNE SEMAINE COMMENCE LE LUNDI, À L’HEURE DE CONAKRY', () => {
    assert.equal(lundiDe(MERCREDI), '2026-12-14')
    assert.equal(lundiDe(new Date('2026-12-14T00:00:00Z')), '2026-12-14')
    assert.equal(lundiDe(new Date('2026-12-20T23:59:00Z')), '2026-12-14')
    assert.equal(ajouterSemaines('2026-12-14', -2), '2026-11-30')
  })

  it('LA SÉRIE COMPTE LES SEMAINES D’AFFILÉE, LA SEMAINE EN COURS COMPRISE', () => {
    const s = calculerSerie(['2026-11-30', '2026-12-07', '2026-12-14'], MERCREDI)
    assert.equal(s.semaines, 3)
    assert.equal(s.actifCetteSemaine, true)
    assert.equal(s.enDanger, false)
  })

  it('une semaine en cours encore vide ne casse rien : la série est « en danger »', () => {
    const s = calculerSerie(['2026-11-30', '2026-12-07'], MERCREDI)
    assert.equal(s.semaines, 2)
    assert.equal(s.enDanger, true)
  })

  it('UN GEL PAR MOIS RELIE DEUX SEMAINES ACTIVES', () => {
    // Manquée : la semaine du 30/11 (novembre). Gel de novembre.
    const s = calculerSerie(['2026-11-16', '2026-11-23', '2026-12-07', '2026-12-14'], MERCREDI)
    assert.equal(s.semaines, 4)
    assert.deepEqual(s.gels, ['2026-11-30'])
  })

  it('deux semaines manquées dans le même mois cassent la série', () => {
    const s = calculerSerie(['2026-11-02', '2026-11-23', '2026-12-14'], MERCREDI)
    // 14/12 actif, 07/12 manquée (gel de décembre), 30/11 manquée : rompu.
    assert.equal(s.semaines, 1)
  })

  it('un gel ne fait pas commencer une série', () => {
    assert.equal(calculerSerie([], MERCREDI).semaines, 0)
    assert.equal(calculerSerie(['2026-11-30'], MERCREDI).semaines, 1)
  })

  it('L’OBJECTIF DE LA SEMAINE : DEUX ACTIVITÉS', () => {
    assert.deepEqual(objectifDeLaSemaine(0), { fait: 0, cible: 2, atteint: false })
    assert.deepEqual(objectifDeLaSemaine(5), { fait: 2, cible: 2, atteint: true })
  })

  it('SEULS LES QUIZ ET LES SÉANCES FONT AVANCER LA SÉRIE', () => {
    assert.equal(estUneActivite('quiz:q1:u1'), true)
    assert.equal(estUneActivite('seance:s1:u1'), true)
    assert.equal(estUneActivite('parrainage:u2'), false)
    assert.equal(estUneActivite('contest:c1'), false)
    assert.equal(estUneActivite(null), false)
  })

  it('les compteurs viennent du grand livre', () => {
    const c = compterActivites(
      [
        { reference: 'quiz:q1:u', created_at: '2026-12-15T09:00:00Z' },
        { reference: 'seance:s1:u', created_at: '2026-12-08T09:00:00Z' },
        { reference: 'parrainage:x', created_at: '2026-12-15T09:00:00Z' },
      ],
      MERCREDI,
    )
    assert.equal(c.quizTermines, 1)
    assert.equal(c.seances, 1)
    assert.equal(c.cetteSemaine, 1)
    assert.deepEqual(c.semainesActives, ['2026-12-07', '2026-12-14'])
  })

  it('SIX BADGES À QUATRE NIVEAUX, CHACUN DIT LA MARCHE SUIVANTE', () => {
    const badges = badgesDe({
      seances: 1, quizTermines: 0, examens: 4, meilleureNote: 12.5, lotsBoutique: 3, serie: 4,
      questionsDuJour: 21,
    })
    assert.equal(badges.length, 7)
    const parId = Object.fromEntries(badges.map((b) => [b.id, b]))
    // La boutique est masquée (20/12) : ses lots ne donnent plus de badge.
    assert.equal(parId.boutique, undefined)
    assert.equal(parId.seances!.niveau, 'bronze')
    assert.equal(parId.seances!.seuil, 3)
    assert.equal(parId.seances!.pourLObtenir, 'Suivez 3 séances en direct pour l’argent.')
    assert.equal(parId.quiz!.niveau, null)
    assert.equal(parId.quiz!.obtenu, false)
    assert.equal(parId.quiz!.pourLObtenir, 'Terminez un quiz pour le bronze.')
    assert.equal(parId.serie!.niveau, 'argent')
    assert.equal(parId.note!.niveau, 'argent')
    assert.equal(parId.questions!.niveau, 'argent')
    assert.equal(parId.questions!.titre, 'Questions du jour · argent')
    // Le platine : plus de marche, et la phrase le dit.
    assert.equal(parId.examens!.niveau, 'platine')
    assert.equal(parId.examens!.seuil, null)
    for (const b of badges) assert.match(b.pourLObtenir, /\.$/)
    // La fenêtre du badge (21/12) : les quatre paliers et leur tâche.
    assert.deepEqual(parId.quiz!.paliers.map((p) => p.tache), [
      'Terminez un quiz.', 'Terminez 3 quiz.', 'Terminez 10 quiz.', 'Terminez 25 quiz.',
    ])
    assert.deepEqual(parId.note!.paliers.map((p) => p.atteint), [true, true, false, false])
  })

  it('UN DÉFI DU LABO COMPTE DANS LA SÉRIE ET DANS SON BADGE, PAS DANS L’OBJECTIF', () => {
    const c = compterActivites(
      [
        { reference: 'labo:ohm:allumer:u1', created_at: '2026-12-21T09:00:00Z' },
        { reference: 'labo:chute:lune:u1', created_at: '2026-12-21T09:05:00Z' },
      ],
      new Date('2026-12-21T12:00:00Z'),
    )
    assert.equal(c.defisLabo, 2)
    assert.equal(c.cetteSemaine, 0)
    assert.deepEqual(c.semainesActives, ['2026-12-21'])
    const labo = badgesDe({
      seances: 0, quizTermines: 0, examens: 0, meilleureNote: null, lotsBoutique: 0, serie: 0, defisLabo: 5,
    }).find((b) => b.id === 'labo')!
    assert.equal(labo.niveau, 'bronze')
    assert.equal(labo.pourLObtenir, 'Réussissez 25 défis du labo pour l’argent.')
  })

  it('LES SEUILS MONTENT, ET LE NIVEAU SUIT LA VALEUR', () => {
    for (const b of BADGES) {
      for (let i = 1; i < 4; i++) assert.ok(b.seuils[i]! > b.seuils[i - 1]!, b.id)
    }
    assert.equal(niveauAtteint([3, 21, 60, 180], 2), null)
    assert.equal(niveauAtteint([3, 21, 60, 180], 3), 'bronze')
    assert.equal(niveauAtteint([3, 21, 60, 180], 59), 'argent')
    assert.equal(niveauAtteint([3, 21, 60, 180], 60), 'or')
    assert.equal(niveauAtteint([3, 21, 60, 180], 500), 'platine')
  })

  it('LA QUESTION DU JOUR COMPTE DANS LA SÉRIE, ET DANS ELLE SEULE', () => {
    const c = compterActivites(
      [
        { reference: 'question-du-jour:2026-12-08', created_at: '2026-12-08T09:00:00Z' },
        { reference: 'question-du-jour:2026-12-15', created_at: '2026-12-15T09:00:00Z' },
      ],
      MERCREDI,
    )
    assert.deepEqual(c.semainesActives, ['2026-12-07', '2026-12-14'])
    assert.equal(c.quizTermines, 0)
    assert.equal(c.questionsDuJour, 2)
    assert.equal(c.cetteSemaine, 0)
    assert.equal(calculerSerie(c.semainesActives, MERCREDI).semaines, 2)
  })
})
