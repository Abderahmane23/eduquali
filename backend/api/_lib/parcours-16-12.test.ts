import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Le parcours complet des trois comptes (16/12) : ce qu'il a trouvé côté
 * serveur et base, et qui ne doit pas revenir.
 */
const route = readFileSync('api/[[...route]].ts', 'utf-8')
const corpsDe = (tete: string): string => {
  const debut = route.indexOf(tete)
  assert.ok(debut > 0, tete)
  return route.slice(debut, route.indexOf('\n})\n', debut))
}

describe('l’argent', () => {
  it('les revenus d’un professeur ne comptent que les achats payés', () => {
    const sql = readFileSync(
      'supabase/migrations/0084_les_revenus_ne_comptent_que_le_paye.sql',
      'utf-8',
    )
    const videos = sql.slice(sql.indexOf('videos as ('), sql.indexOf('contrats as ('))
    assert.match(videos, /cp\.status = 'PAID'/)
  })

  it('un achat refusé ou abandonné se paie de nouveau', () => {
    const achat = corpsDe("app.post('/purchases'")
    assert.match(achat, /existing\.status === 'FAILED' \|\| existing\.status === 'CANCELLED'/)
    assert.match(achat, /provider_ref: null/)
  })

  it('une place annulée se reprend, siège compris, et le montant est rendu', () => {
    const place = corpsDe("app.post('/live/enrol'")
    assert.match(place, /deja\.status !== 'CANCELLED'/)
    assert.ok(
      place.indexOf("rpc('claim_session_seat'") < place.indexOf('if (deja) {'),
      'le siège est repris avant la place',
    )
    assert.match(place, /amount: Number\(achatLie\?\.amount \?\? prix\)/)
  })

  it('une école ne paie pas une formule individuelle', () => {
    const abonnement = corpsDe("app.post('/abonnement'")
    assert.match(abonnement, /role === 'INSTITUTION'/)
  })
})

describe('le direct', () => {
  it('se lance seulement avec une identité et un diplôme vérifiés, comme sur le mobile', () => {
    for (const tete of ["app.post('/live/instant'", "app.post('/live/courses'"]) {
      assert.match(corpsDe(tete), /await piecesManquantes\(teacherId\)/, tete)
    }
    assert.match(route, /identity_status === 'VERIFIED'/)
    assert.match(route, /diploma_status === 'VERIFIED'/)
  })

  it('une séance terminée ne se rouvre pas, et on n’y entre plus', () => {
    for (const tete of ["app.post('/live/sessions/:id/open'", "app.post('/live/sessions/:id/token'"]) {
      assert.match(corpsDe(tete), /status === 'DONE'/, tete)
    }
  })
})

describe('les droits d’une école, dans la base', () => {
  const sql = readFileSync(
    'supabase/migrations/0085_une_ecole_ne_voit_que_les_siens.sql',
    'utf-8',
  )

  it('elle ne place dans une classe que ses professeurs actifs', () => {
    const gestion = sql.slice(sql.indexOf('create policy classes_matieres_gestion'))
    assert.match(gestion, /with check \([\s\S]*teacher_id in \([\s\S]*institution_teachers[\s\S]*status = 'ACTIVE'/)
  })

  it('elle ne lit que les élèves qu’elle a ajoutés', () => {
    const lecture = sql.slice(sql.indexOf('create policy teacher_students_lecture'))
    assert.match(lecture, /teacher_students\.added_by = auth\.uid\(\)/)
  })
})
