import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { compterDemandes, notificationDeDemande, quoiValide } from './demandes.ts'

const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
const migration = readFileSync(
  new URL('../../supabase/migrations/0095_demandes_et_quiz_de_bienvenue.sql', import.meta.url),
  'utf-8',
)
const bloc = (debut: string) => {
  const i = route.indexOf(debut)
  assert.ok(i > -1, `${debut} a disparu`)
  return route.slice(i, route.indexOf('\napp.', i + debut.length))
}

describe('demander à son professeur (20/12)', () => {
  it('TROIS DEMANDES POSSIBLES, ET RIEN D’AUTRE', () => {
    assert.equal(quoiValide('QUIZ'), true)
    assert.equal(quoiValide('COURS_VIDEO'), true)
    assert.equal(quoiValide('SEANCE'), true)
    assert.equal(quoiValide('ARGENT'), false)
    assert.equal(quoiValide(undefined), false)
  })

  it('la notification nomme l’élève par son prénom, ou dit « Un élève »', () => {
    assert.match(notificationDeDemande('QUIZ', 'Mariama').body, /^Mariama aimerait un quiz de vous/)
    assert.match(notificationDeDemande('SEANCE', null).body, /^Un élève aimerait une séance en direct/)
  })

  it('les demandes se comptent par type', () => {
    assert.deepEqual(
      compterDemandes([{ quoi: 'QUIZ' }, { quoi: 'QUIZ' }, { quoi: 'COURS_VIDEO' }, { quoi: 'AUTRE' }]),
      { quiz: 2, coursVideo: 1, seance: 0 },
    )
  })

  it('LA ROUTE : UN ÉLÈVE CONNECTÉ, UNE LIGNE PAR TYPE, LE PROFESSEUR PRÉVENU UNE FOIS', () => {
    const b = bloc("app.post('/professeurs/:id/demandes'")
    assert.match(b, /quoiValide\(/)
    assert.match(b, /onConflict: 'teacher_id,user_id,quoi'/)
    assert.match(b, /from\('notifications'\)\.insert/)
    assert.match(b, /if \(!deja\)/)
  })

  it('le tableau du professeur ne compte que les trente derniers jours', () => {
    const b = bloc("app.get('/teacher/demandes'")
    assert.match(b, /30 \* 86_400_000/)
    assert.match(b, /compterDemandes\(/)
  })

  it('la table n’est lisible que du serveur', () => {
    assert.match(migration, /alter table demandes_aux_professeurs enable row level security/)
    assert.ok(!/create policy/.test(migration))
  })
})

describe('le quiz de bienvenue (20/12)', () => {
  it('CINQ QUESTIONS, CHACUNE AVEC UNE SEULE BONNE RÉPONSE', () => {
    for (let n = 1; n <= 5; n += 1) {
      const justes = migration.match(new RegExp(`'bienvenue-${n}', \\d, '[^']*(?:’[^']*)*', true\\)`, 'g')) ?? []
      assert.equal(justes.length, 1, `question ${n}`)
    }
    assert.match(migration, /'bienvenue-eduquali', null, 'Découvrir EduQuali en 5 questions'/)
  })

  it('un quiz sans professeur est celui d’EduQuali', () => {
    assert.match(migration, /alter table quizzes alter column teacher_id drop not null/)
  })
})

describe('les chiffres réels d’activité (20/12)', () => {
  it('LA ROUTE EST PUBLIQUE, MISE EN CACHE, ET NE COMPTE QUE CE QUI EXISTE', () => {
    const b = bloc("app.get('/activite'")
    assert.match(b, /Cache-Control', 'public, max-age=600'/)
    assert.match(b, /from\('live_sessions'\)/)
    assert.match(b, /from\('quizzes'\)/)
    assert.match(b, /from\('video_courses'\)/)
    assert.match(b, /from\('jobs'\)/)
  })
})
