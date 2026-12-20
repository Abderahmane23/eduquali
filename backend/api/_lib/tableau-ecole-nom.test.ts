import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

describe('le tableau de bord porte le nom de l’établissement (20/12)', () => {
  it('LA ROUTE LIT institutions.name ET LE REND DANS ecole.nom', () => {
    const debut = route.indexOf("app.get('/institution/tableau'")
    const bloc = route.slice(debut, route.indexOf('\napp.', debut + 10))
    assert.match(bloc, /from\('institutions'\)\.select\('name'\)/)
    assert.match(bloc, /nom: \(fiche\?\.name/)
  })
})
