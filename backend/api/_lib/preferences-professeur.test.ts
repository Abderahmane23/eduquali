import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { colonnesDesPreferences, creneauValide, momentsDe } from './preferences-professeur.ts'

describe('« Compléter mon profil » du professeur s’enregistre (19/12)', () => {
  it('LES QUATRE RÉPONSES TROUVENT LEUR COLONNE', () => {
    const c = colonnesDesPreferences({
      serviceTypes: ['HOME', 'FULL_TIME'],
      mobility: 'MOVE',
      tutoringHours: { MON: ['08:00-12:00'], SAT: ['14:00-20:00'] },
      workHours: { TUE: ['07:30-13:00'] },
    })
    assert.equal(c.service_types, 'HOME,FULL_TIME')
    assert.equal(c.mobility, 'MOVE')
    assert.deepEqual(JSON.parse(c.tutoring_hours!), { MON: ['08:00-12:00'], SAT: ['14:00-20:00'] })
    assert.equal(c.tutoring_days, 'MON,SAT')
    assert.equal(c.tutoring_slots, 'MORNING,AFTERNOON,EVENING')
    assert.deepEqual(JSON.parse(c.work_hours!), { TUE: ['07:30-13:00'] })
  })

  it('UNE RÉPONSE ABSENTE NE REMET RIEN À ZÉRO', () => {
    assert.deepEqual(colonnesDesPreferences({ mobility: 'STAY' }), { mobility: 'STAY' })
    assert.deepEqual(colonnesDesPreferences({}), {})
  })

  it('ce qui n’est pas valide est écarté', () => {
    const c = colonnesDesPreferences({
      serviceTypes: ['HOME', 'PIRATE'],
      mobility: 'AILLEURS',
      tutoringHours: { MON: ['12:00-08:00', '-', 'MORNING'], XXX: ['08:00-09:00'], TUE: 'matin' },
    })
    assert.equal(c.service_types, 'HOME')
    assert.equal(c.mobility, null)
    assert.deepEqual(JSON.parse(c.tutoring_hours!), { MON: ['MORNING'] })
    assert.equal(c.tutoring_days, 'MON')
  })

  it('les plages et les moments', () => {
    assert.equal(creneauValide('08:00-12:00'), true)
    assert.equal(creneauValide('08:70-12:00'), false)
    assert.equal(creneauValide('18:00-24:00'), true)
    assert.deepEqual(momentsDe('08:00-12:00'), ['MORNING'])
    assert.deepEqual(momentsDe('11:00-13:00'), ['MORNING', 'AFTERNOON'])
    assert.deepEqual(momentsDe('19:00-21:00'), ['EVENING'])
  })

  it('LA ROUTE EXISTE ET N’ÉCRIT QUE CES COLONNES', () => {
    const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const bloc = route.slice(route.indexOf("app.put('/teacher/preferences'"))
    assert.ok(bloc.length > 0 && route.includes("app.put('/teacher/preferences'"))
    assert.match(bloc.slice(0, 1500), /colonnesDesPreferences\(/)
  })
})
