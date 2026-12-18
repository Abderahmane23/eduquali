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

describe('les règles tranchées le 17/12', () => {
  const lireSql = (f: string) => readFileSync(`supabase/migrations/${f}`, 'utf-8')

  it('la part du direct est ce qui a été encaissé, pas le prix du jour', () => {
    const sql = lireSql('0086_le_direct_compte_ce_qui_est_encaisse.sql')
    const direct = sql.slice(sql.indexOf('with direct as ('), sql.indexOf('videos as ('))
    assert.match(direct, /from course_purchases cp/)
    assert.match(direct, /cp\.status = 'PAID'/)
    assert.doesNotMatch(direct, /lc\.price/)
  })

  it('une école : facture au vrai nombre d’élèves, renouvellement à la fin de la période', () => {
    const sql = lireSql('0087_abonnement_ecole_et_premiere_reponse.sql')
    assert.doesNotMatch(sql, /greatest\(v_eleves, 1\)/)
    assert.match(sql, /coalesce\(max\(finit_le\), now\(\)\)/)
    assert.match(sql, /and commence_le <= now\(\)/)
  })

  it('un quiz : la première réponse compte, l’essai n’est qu’à l’auteur', () => {
    const sql = lireSql('0087_abonnement_ecole_et_premiere_reponse.sql')
    assert.match(sql, /on conflict \(user_id, step_id\) do nothing/)
    const corriger = corpsDe("app.post('/quiz/etapes/:id/corriger'")
    assert.match(corriger, /rpc\('auteur_de_l_etape'/)
    assert.match(corriger, /corps\.data\.expire \? \[\] : corps\.data\.cochees/)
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

describe('la classe', () => {
  it('un élève déjà inscrit, ajouté par son numéro, en est prévenu', () => {
    const ajout = corpsDe("app.post('/institution/classes/:id/eleves'")
    assert.ok(
      ajout.indexOf('await prevenirLesInscrits(') > ajout.indexOf("rpc('ajouter_eleves'"),
      'prévenu après l’ajout',
    )
    const aide = corpsDe('async function prevenirLesInscrits(')
    assert.match(aide, /\.eq\('status', 'ACTIVE'\)/)
    assert.match(aide, /\.gte\('created_at', depuis\)/)
    assert.match(aide, /route: '\/discussions'/)
  })
})

describe('l’emploi sur le téléphone (18/12)', () => {
  it('un professeur retire sa candidature sur le serveur, et lui seul', () => {
    const retrait = corpsDe("app.post('/applications/:id/retirer'")
    assert.match(retrait, /\.eq\('teacher_id', teacherId\)/)
    assert.match(retrait, /status === 'HIRED'/)
    assert.match(retrait, /status: 'WITHDRAWN'/)
  })

  it('une offre publiée du téléphone garde sa certification et sa date de début', () => {
    const publier = corpsDe("app.post('/jobs'")
    assert.match(publier, /requires_certification: offre\.requiresCertification/)
    assert.match(publier, /start_date: offre\.startDate \?\? null/)
  })

  it('une école peut sortir un candidat de sa présélection', () => {
    assert.match(route, /statut: z\.enum\(\['VIEWED', 'SHORTLISTED', 'REJECTED'\]\)/)
  })

  it('un salon dit de quelle candidature il vient', () => {
    const salons = corpsDe("app.get('/recrutement/salons'")
    assert.match(salons, /application_id/)
    assert.match(salons, /candidatureId: l\.application_id/)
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
