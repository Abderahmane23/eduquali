import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Revue de performance du 29/12, lot D, côté serveur : la pastille lit un
 * compteur, la moyenne des notes vient de la base, la couverture d'un cours
 * est gardée au bord du réseau.
 */
const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const migration = readFileSync(
  new URL('../../supabase/migrations/0133_moyennes_des_avis.sql', import.meta.url),
  'utf-8',
)

const corps = (debut: string) => {
  const i = worker.indexOf(debut)
  assert.ok(i > 0, `${debut} introuvable`)
  const fin = worker.slice(i + 10).search(/\n(app\.(get|post|patch|delete)\(|async function |function )/)
  return worker.slice(i, fin === -1 ? undefined : i + 10 + fin)
}

describe('la pastille des quiz', () => {
  it('a sa route, qui rend un nombre et demande une session', () => {
    const route = corps("app.get('/eleve/quiz-a-faire'")
    assert.match(route, /if \(!userId\) return c\.json\(\{ error: 'Connectez-vous\.' \}, 401\)/)
    assert.match(route, /nombre: quizzes\.filter/)
  })

  it('compte avec la même liste que le catalogue', () => {
    assert.match(corps("app.get('/quiz',"), /quizDuCatalogue\(userId/)
    assert.match(corps("app.get('/eleve/quiz-a-faire'"), /quizDuCatalogue\(userId/)
  })
})

describe('la moyenne des notes', () => {
  it('vient de la vue, fermée au public', () => {
    assert.match(migration, /create or replace view avis_cours_moyennes/)
    assert.match(migration, /where masque = false/)
    assert.match(migration, /revoke all on avis_cours_moyennes from public, anon, authenticated/)
  })

  it('n’est plus refaite en lisant chaque avis', () => {
    const notes = corps('async function notesDesCours')
    assert.match(notes, /from\('avis_cours_moyennes'\)/)
    assert.doesNotMatch(notes, /from\('avis_cours'\)/)
    const fiche = corps('async function avisDuCours')
    assert.match(fiche, /from\('avis_cours_moyennes'\)/)
    assert.match(fiche, /\.eq\('user_id', userId\)\.maybeSingle\(\)/)
  })
})

describe('la couverture d’un cours', () => {
  it('est gardée au bord du réseau, et relue de là', () => {
    const route = corps("app.get('/courses/:id/cover'")
    assert.match(route, /bord\.match\(cle\)/)
    assert.match(route, /bord\.put\(cle, reponse\.clone\(\)\)/)
  })
})

describe('les adresses des parties, par lot (lot E, 26)', () => {
  it('dix au plus, numéros vérifiés, validité qui couvre tout le lot', () => {
    const route = corps("app.post('/courses/items/:id/envoi/adresses'")
    assert.match(route, /if \(!userId\) return c\.json\(\{ error: 'Connectez-vous\.' \}, 401\)/)
    assert.match(route, /ressourceDe\(c\.req\.param\('id'\), teacherId\)/)
    assert.match(route, /\.max\(PARTIES_PAR_LOT\)/)
    assert.match(route, /numeros\.some\(\(n\) => !partieValable\(n, octets\)\)/)
    assert.match(route, /const validite = 600 \* numeros\.length/)
    assert.match(worker, /const PARTIES_PAR_LOT = 10/)
  })
})
