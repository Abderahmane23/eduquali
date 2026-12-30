import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Un cours gratuit s'ouvre (30/12) : la base le laisse lire à tout compte
 * connecté, et l'achat à 0 GNF reste refusé.
 */
const migration = readFileSync(
  new URL('../../supabase/migrations/0134_cours_gratuit_ouvert.sql', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')
const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

describe('un cours gratuit', () => {
  it('garde les trois chemins de lecture d’avant', () => {
    assert.match(migration, /owner_teacher_id = my_teacher_id\(\)/)
    assert.match(migration, /has_bought_course\(v\.id\)/)
    assert.match(migration, /se\.student_id = my_student_id\(\)/)
  })

  it('s’ouvre à tout compte connecté, s’il est publié et à 0 GNF', () => {
    const gratuit = migration.slice(migration.indexOf('-- Un cours publié et gratuit'))
    assert.match(gratuit, /auth\.uid\(\) is not null/)
    assert.match(gratuit, /v\.status = 'PUBLISHED'/)
    assert.match(gratuit, /coalesce\(v\.price, 0\) = 0/)
  })

  it('remplace l’ancienne politique au lieu de s’y ajouter', () => {
    assert.match(migration, /drop policy if exists "element : l auteur, les acheteurs, les inscrits" on course_items;/)
    assert.equal((migration.match(/create policy/g) ?? []).length, 1)
  })

  it('ne s’achète toujours pas', () => {
    assert.match(worker, /if \(price <= 0\) \{\n\s+return c\.json\(\{ error: 'Ce cours n’a pas de prix\.' \}, 409\)/)
  })
})
