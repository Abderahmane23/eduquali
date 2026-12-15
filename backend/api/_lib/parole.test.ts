import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { aQuiLaReprendre, droitsDeLEleve, placeDeLIdentite } from './parole.ts'

const place = 'place-6f1c8a6e-0000-4000-8000-000000000001'
const autre = 'place-6f1c8a6e-0000-4000-8000-000000000002'

describe('la place, lue dans l’identité', () => {
  it('rend l’inscription d’un élève', () => {
    assert.equal(placeDeLIdentite(place), '6f1c8a6e-0000-4000-8000-000000000001')
  })

  it('ne rend rien pour le professeur, ni pour une identité fabriquée', () => {
    for (const faux of [
      'prof-6f1c8a6e-0000-4000-8000-000000000001',
      'place-',
      "place-1' or '1'='1",
      'place-6f1c8a6e',
      42,
      undefined,
    ]) {
      assert.equal(placeDeLIdentite(faux), null, String(faux))
    }
  })
})

describe('les droits d’un élève', () => {
  it('avec la parole : le micro, et rien d’autre', () => {
    const droits = droitsDeLEleve(true)
    assert.equal(droits.canPublish, true)
    // Ni la caméra ni l'écran d'un mineur : seulement sa voix.
    assert.deepEqual(droits.canPublishSources, ['MICROPHONE'])
  })

  it('sans la parole : plus rien ne se publie', () => {
    const droits = droitsDeLEleve(false)
    assert.equal(droits.canPublish, false)
    assert.deepEqual(droits.canPublishSources, [])
  })

  it('dans les deux cas, l’élève voit, entend, lève la main et écrit', () => {
    for (const parole of [true, false]) {
      const droits = droitsDeLEleve(parole)
      assert.equal(droits.canSubscribe, true)
      assert.equal(droits.canPublishData, true)
    }
  })
})

describe('un élève parle à la fois', () => {
  it('donner la parole la reprend à l’élève qui l’avait', () => {
    assert.deepEqual(
      aQuiLaReprendre(
        [
          { identity: autre, canPublish: true },
          { identity: place, canPublish: false },
        ],
        place,
      ),
      [autre],
    )
  })

  it('jamais au professeur, ni à celui qui la reçoit', () => {
    assert.deepEqual(
      aQuiLaReprendre(
        [
          { identity: 'prof-6f1c8a6e-0000-4000-8000-00000000000a', canPublish: true },
          { identity: place, canPublish: true },
        ],
        place,
      ),
      [],
    )
  })
})

describe('la route', () => {
  const route = readFileSync('api/[[...route]].ts', 'utf-8')
  const debut = route.indexOf("app.post('/live/sessions/:id/parole'")
  const corps = route.slice(debut, route.indexOf('\n})\n', debut))
  const livekit = readFileSync('api/_lib/livekit.ts', 'utf-8')

  it('existe', () => {
    assert.ok(debut > 0)
  })

  it('vérifie la place en base, payée et de cette séance', () => {
    assert.match(corps, /from\('session_enrolments'\)/)
    assert.match(corps, /\.eq\('session_id', sessionId\)/)
    assert.match(corps, /status !== 'CONFIRMED'/)
  })

  it('le professeur de la séance donne ; un élève ne fait que rendre la sienne', () => {
    assert.match(corps, /sessionForTeacher\(sessionId, userId\)/)
    assert.match(corps, /!parole && eleve\?\.user_id === userId/)
  })

  it('reprend la parole aux autres avant de la donner', () => {
    assert.ok(
      corps.indexOf('aQuiLaReprendre') < corps.lastIndexOf('droitsDeLEleve(parole)'),
    )
  })

  it('le jeton de service nomme la salle visée : LiveKit l’exige pour en modifier un participant', () => {
    assert.match(livekit, /serviceToken\(\s*typeof corps\.room === 'string' \? corps\.room : undefined,?\s*\)/)
    assert.match(livekit, /\.\.\.\(room \? \{ room \} : \{\}\)/)
  })

  it('passe par les droits LiveKit, plus par un message que personne ne lisait', () => {
    assert.match(livekit, /'UpdateParticipant'/)
    assert.doesNotMatch(route, /type: 'floor'/)
  })
})
