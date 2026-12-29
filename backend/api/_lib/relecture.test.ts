import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * La relecture des publications (29/12, lot 6, migration 0128).
 *
 * Les cours en direct, les quiz publics et les offres d'emploi paraissent
 * tout de suite ; l'équipe les relit après. Ce fichier garde les trois
 * promesses : seule l'équipe décide, un retrait dit pourquoi et dépublie, et
 * une publication retirée puis republiée revient dans la file.
 */

const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

function route(declaration: string): string {
  const debut = worker.indexOf(declaration)
  assert.ok(debut >= 0, `route absente : ${declaration}`)
  const suite = worker.indexOf('\napp.', debut + declaration.length)
  return worker.slice(debut, suite < 0 ? undefined : suite)
}

describe('la relecture des publications', () => {
  it('seule l’équipe lit la file et décide', () => {
    for (const declaration of [
      "app.get('/operations/publications'",
      "app.post('/operations/publications/:genre/:id/decision'",
    ]) {
      assert.match(route(declaration), /const operateur = await operateurOf\(c\.get\('userId'\)\)\n {2}if \(!operateur\) return c\.json\(\{ error: 'Réservé à l’exploitation\.' \}, 403\)/, declaration)
    }
  })

  it('un retrait exige un motif, dépublie, et prévient l’auteur', () => {
    const corps = route("app.post('/operations/publications/:genre/:id/decision'")
    assert.match(corps, /if \(corps\.data\.decision === 'RETIREE' && !corps\.data\.motif\)/)
    assert.match(corps, /\{ status: genre === 'COURS_DIRECT' \? 'DRAFT' : genre === 'QUIZ' \? 'HIDDEN' : 'CLOSED' \}/)
    // Un avis (lot 7) se masque : il ne se dépublie pas.
    assert.match(corps, /\? \{ masque: true \}/)
    assert.match(corps, /from\('notifications'\)/)
  })

  it('seule une validation sort de la file : une publication retirée puis republiée revient', () => {
    const corps = route("app.get('/operations/publications'")
    assert.match(corps, /\.filter\(\(r\) => r\.decision === 'VALIDEE'\)/)
    assert.match(corps, /\.filter\(\(p\) => !validees\.has\(`\$\{p\.genre\}:\$\{p\.id\}`\)\)/)
    // Les trois lectures ne prennent que ce qui est en ligne.
    assert.equal(corps.match(/\.eq\('status', 'PUBLISHED'\)/g)?.length, 3)
  })
})
