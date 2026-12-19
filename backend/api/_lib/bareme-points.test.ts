import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Le barème des points du 19/12, tenu par la migration 0089.
 *
 * Décision du propriétaire : 100 points à la création du compte, 80 par quiz
 * terminé, 100 par séance suivie, 200 par cours acheté. Les gains vivent dans
 * des déclencheurs ; cette épreuve relit la migration et la route du
 * classement, faute de base locale où les jouer.
 */
const migration = readFileSync(
  new URL('../../supabase/migrations/0089_le_bareme_des_points.sql', import.meta.url),
  'utf-8',
)
const bienvenue = readFileSync(
  new URL('../../supabase/migrations/0023_earning.sql', import.meta.url),
  'utf-8',
)
const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/** Le corps d'une fonction SQL, jusqu'à la fin de son `$$`. */
const fonction = (nom: string) => {
  const debut = migration.indexOf(`create or replace function ${nom}(`)
  assert.ok(debut > -1, `${nom} a disparu`)
  return migration.slice(debut, migration.indexOf('$$;', debut))
}

describe('le barème des points (19/12)', () => {
  it('LA CRÉATION DU COMPTE RAPPORTE 100', () => {
    assert.match(bienvenue, /crediter_points\(\s*new\.id, 100,/)
  })

  it('UNE SÉANCE SUIVIE RAPPORTE 100, une fois, et rien au professeur', () => {
    const corps = fonction('accorder_points_presence')
    assert.match(corps, /new\.user_id,\s*100,/)
    assert.match(corps, /'seance:' \|\| new\.session_id \|\| ':' \|\| new\.user_id/)
    assert.match(corps, /new\.enrolment_id is null/)
  })

  it('UN QUIZ TERMINÉ RAPPORTE 80, quand chaque étape a sa réponse', () => {
    const corps = fonction('accorder_points_quiz')
    assert.match(corps, /new\.user_id,\s*80,/)
    assert.match(corps, /repondues >= etapes/)
    assert.match(migration, /after insert on quiz_attempts/)
  })

  it('UN COURS ACHETÉ RAPPORTE 200, et un cours offert rien', () => {
    assert.match(fonction('accorder_points_achat'), /acheteur, 200,/)
    assert.match(migration, /when \(new\.status = 'PAID' and new\.amount > 0\)/)
  })

  it('le classement ne montre que des élèves, et l’initiale du nom', () => {
    const corps = fonction('classement_eleves')
    assert.match(corps, /p\.role = 'STUDENT'/)
    assert.match(corps, /left\(coalesce\(btrim\(p\.last_name\), ''\), 1\)/)
    // Fermé à tous sauf au Worker.
    assert.match(migration, /revoke all on function classement_eleves\(integer\) from authenticated/)
  })

  it('la route rend les vingt premiers, sans l’identifiant des autres', () => {
    const debut = route.indexOf("app.get('/classement'")
    assert.ok(debut > 0, 'la route du classement a disparu')
    const corps = route.slice(debut, route.indexOf('\napp.', debut + 1))
    assert.match(corps, /rpc\('classement_eleves', \{ limite: 20 \}\)/)
    assert.match(corps, /moi: l\.user_id === userId/)
    assert.ok(!/user_id: l\.user_id/.test(corps), 'la route renvoie l’identifiant des autres')
  })
})
