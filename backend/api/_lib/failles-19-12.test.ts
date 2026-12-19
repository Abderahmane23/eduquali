import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/** Les deux failles fermées le 19/12 (migration 0092). */
const migration = readFileSync(
  new URL('../../supabase/migrations/0092_deux_failles_fermees.sql', import.meta.url),
  'utf-8',
)

describe('deux failles fermées (19/12)', () => {
  it('UN COMPTE NE CRÉE PLUS D’ÉTABLISSEMENT : seul le serveur le fait', () => {
    assert.match(migration, /drop policy if exists "etablissement : gestion par son responsable" on institutions/)
    // Le responsable garde la modification, et seulement elle.
    assert.match(migration, /for update using \(owner_id = auth\.uid\(\)\)/)
    assert.ok(!/on institutions\s+for (all|insert)/.test(migration), 'une politique rouvre la création')
  })

  it('UNE CLASSE NE RATTACHE QU’UN COMPTE ÉLÈVE', () => {
    assert.match(migration, /where phone = v_numero and role = 'STUDENT'/)
    assert.match(migration, /revoke all on function ajouter_eleves\(text, text, jsonb, uuid\) from authenticated/)
  })
})
