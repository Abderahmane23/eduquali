import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

/**
 * L'import d'élèves depuis un fichier Excel (31/12), côté serveur.
 *
 * Le site normalise déjà les numéros ; le serveur doit tenir seul, parce
 * qu'il reçoit aussi les listes collées et l'application.
 */
const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf8')
const migration = readFileSync(
  new URL('../../supabase/migrations/0137_matricule_et_numeros.sql', import.meta.url),
  'utf8',
)

test('la liste reçue accepte un matricule, 40 caractères au plus', () => {
  const schema = routes.slice(routes.indexOf('const elevesSchema = z.object({'))
  assert.match(schema.slice(0, 600), /matricule: z\.string\(\)\.trim\(\)\.max\(40\)\.optional\(\)/)
})

test('le serveur retire 00, puis 224, puis le zéro de tête, comme le site', () => {
  const ordre = ["left(v_numero, 2) = '00'", "left(v_numero, 3) = '224'", "left(v_numero, 1) = '0'"]
  const places = ordre.map((o) => migration.indexOf(o))
  assert.ok(places.every((p) => p > 0), 'les trois retraits sont écrits')
  assert.deepEqual([...places].sort((a, b) => a - b), places)
  // Chacun seulement s'il reste plus de neuf chiffres.
  assert.equal((migration.match(/length\(v_numero\) > 9 and left/g) ?? []).length, 3)
})

test('le matricule est gardé avec l’élève, et rendu dans les listes', () => {
  assert.match(migration, /add column if not exists matricule text/)
  assert.match(migration, /status, matricule\)/)
  assert.ok((routes.match(/matricule: \(\w\.matricule as string \| null\) \?\? null/g) ?? []).length >= 2)
})
