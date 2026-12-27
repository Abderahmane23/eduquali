import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Le suivi des minutes (27/12) : obligatoire chez le professeur et à l'école,
 * et la fiche d'un élève pour son école.
 */
const lireMigration = (nom: string) =>
  readFileSync(new URL(`../../supabase/migrations/${nom}`, import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const minutes = lireMigration('0116_les_minutes_suivies.sql')
const fiche = lireMigration('0117_la_fiche_d_un_eleve_pour_l_ecole.sql')
const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const corps = (nom: string) => {
  const i = routes.indexOf(nom)
  assert.ok(i > 0, `${nom} introuvable`)
  return routes.slice(i, routes.indexOf('\napp.', i + nom.length))
}

describe('les minutes suivies', () => {
  it('LA MÊME RÈGLE PARTOUT : PLAFONNÉES À LA DURÉE, SÉANCES TERMINÉES, PLACES CONFIRMÉES', () => {
    for (const sql of [minutes, fiche]) {
      assert.match(sql, /least\(\s+coalesce\(\(select sum\(coalesce\(a\.minutes, 0\)\)/)
      assert.match(sql, /s\.starts_at \+ make_interval\(mins => s\.duration_minutes\) <= now\(\)/)
      assert.match(sql, /status = 'CONFIRMED'/)
    }
  })

  it('L’ÉCOLE : SES ÉLÈVES ACTIFS, SES PROFESSEURS ACTIFS, UNE PLACE COMPTÉE UNE FOIS', () => {
    assert.match(minutes, /where cs\.status = 'ACTIVE'/)
    assert.match(minutes, /and it\.status = 'ACTIVE'/)
    assert.match(minutes, /select distinct on \(enrolment_id\)/)
  })

  it('LES ROUTES SONT GARDÉES, ET LES MINUTES ARRIVENT SUR LEUR LIGNE', () => {
    const prof = corps("app.get('/prof/minutes'")
    assert.match(prof, /if \(!teacherId\) return c\.json\(\{ error: 'Réservé au professeur\.' \}, 403\)/)
    assert.match(prof, /p_jours: fenetreDe\(c\.req\.query\('jours'\)\)/)
    assert.match(corps("app.get('/institution/tableau'"), /minutesSuivies: lues \? \(lues\.parClasse\?\.\[k\.id\]\?\.suivies \?\? 0\) : null/)
    assert.match(corps("app.get('/institution/presence'"), /minutesSuivies: parSeance \? \(parSeance\[s\.id\]\?\.suivies \?\? 0\) : null/)
  })
})

describe('la fiche d’un élève pour son école', () => {
  it('SEULEMENT UN ÉLÈVE DE CETTE ÉCOLE, ET RIEN DE SON COMPTE S’IL EST SEULEMENT INVITÉ', () => {
    assert.match(fiche, /where cs\.id = p_eleve\s+and c\.institution_id = p_institution/)
    assert.match(fiche, /join ligne l on l\.student_user_id = pr\.id\s+where l\.status = 'ACTIVE'/)
    assert.match(fiche, /select case when not exists \(select 1 from ligne\) then null else/)
    const route = corps("app.get('/institution/eleves/:id'")
    assert.match(route, /if \(!data\) return c\.json\(\{ error: 'Cet élève n’est pas dans vos classes\.' \}, 404\)/)
    assert.match(route, /p_institution: institutionId/)
  })

  it('LES COURS DE SES PROFESSEURS SEULEMENT : UN COURS EXTÉRIEUR NE REMONTE PAS', () => {
    assert.match(fiche, /and lc\.teacher_id in \(select teacher_id from profs\)/)
    assert.match(fiche, /and q\.teacher_id in \(select teacher_id from profs\)/)
  })
})
