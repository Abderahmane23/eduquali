import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Les avis sur les cours (29/12, lot 7, migration 0129).
 *
 * Seul un élève qui a acheté le cours le note ; le site public ne montre que
 * ses initiales ; un avis masqué par l'équipe ne compte plus dans la moyenne.
 */

const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const migration = readFileSync(new URL('../../supabase/migrations/0129_avis_des_cours.sql', import.meta.url), 'utf-8')

function route(declaration: string): string {
  const debut = worker.indexOf(declaration)
  assert.ok(debut >= 0, `route absente : ${declaration}`)
  const suite = worker.indexOf('\napp.', debut + declaration.length)
  return worker.slice(debut, suite < 0 ? undefined : suite)
}

describe('les avis sur les cours', () => {
  it('une note de 1 à 5, un avis par élève et par cours', () => {
    assert.match(migration, /note +smallint not null check \(note between 1 and 5\)/)
    assert.match(migration, /unique \(course_id, user_id\)/)
    assert.match(migration, /check \(kind in \('COURS_DIRECT', 'QUIZ', 'OFFRE', 'AVIS'\)\)/)
  })

  it('seul un élève qui a acheté le cours le note', () => {
    const corps = route("app.post('/courses/:id/avis'")
    assert.match(corps, /const achetes = await coursAchetesPar\(userId, \[courseId\]\)/)
    assert.match(corps, /if \(!achetes\.has\(courseId\)\)/)
    assert.match(corps, /\{ onConflict: 'course_id,user_id' \}/)
  })

  it('le site ne montre que les initiales, et rien des avis masqués', () => {
    assert.match(worker, /initiales: initialesDe\(profil\?\.first_name, profil\?\.last_name\)/)
    assert.match(worker, /const visibles = tous\.filter\(\(a\) => !a\.masque\)/)
    // La sortie publique ne porte ni le nom ni l'identifiant de l'auteur.
    const fonction = worker.slice(worker.indexOf('async function avisDuCours('), worker.indexOf("app.get('/courses/:id/avis'"))
    const sortie = fonction.slice(fonction.indexOf('avis: visibles.slice(0, 30)'), fonction.indexOf('monAvis:'))
    assert.doesNotMatch(sortie, /first_name:|last_name:|user_id|userId/)
  })

  it('les initiales s’écrivent « A. B. »', () => {
    const source = worker.slice(worker.indexOf('function initialesDe('), worker.indexOf('/** La moyenne et le nombre'))
    const initialesDe = new Function(`${source.replace(/: unknown/g, '').replace(/: string/g, '')}; return initialesDe`)() as (
      p: unknown,
      n: unknown,
    ) => string
    assert.equal(initialesDe('aïssatou', 'Bah'), 'A. B.')
    assert.equal(initialesDe('', null), 'Élève')
  })
})

describe('un avis masqué le reste (revue de sécurité, 29/12)', () => {
  it('republier ne lève pas le masquage, et le retrait ne s’efface pas', () => {
    const corps = route("app.post('/courses/:id/avis'")
    assert.match(corps, /const masque = existant\?\.masque === true/)
    assert.doesNotMatch(corps, /masque: false,/)
    assert.match(corps, /\.eq\('decision', 'VALIDEE'\)/)
  })
  it('un avis masqué puis republié revient dans la file, et seule l’équipe le rouvre', () => {
    assert.match(worker, /!a\.masque \|\| Date\.parse\(String\(a\.updated_at\)\) > \(retraits\.get\(String\(a\.id\)\) \?\? Infinity\)/)
    assert.match(worker, /if \(genre === 'AVIS' && corps\.data\.decision === 'VALIDEE'\) \{\n\s+await service\.from\('avis_cours'\)\.update\(\{ masque: false \}\)/)
  })
})
