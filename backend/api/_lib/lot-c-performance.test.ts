import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/** Lot C de la série du 30/12 : serveur et base (revue de performance du 29/12). */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const worker = lire('../[[...route]].ts')

describe('lot C — serveur et base', () => {
  it('11. les quatre index manquants', () => {
    const m = lire('../../supabase/migrations/0132_index_manquants.sql')
    for (const index of ['point_ledger (reference)', 'institutions (owner_id)', 'institution_class_students (class_id, status)', 'frais_apprenants (institution_id)']) {
      assert.ok(m.includes(index), index)
    }
  })

  it('12. les points de l’élève se lisent par `owner_id`', () => {
    assert.doesNotMatch(worker, /from\('point_ledger'\)\.select\('delta'\)\.eq\('user_id'/)
  })

  it('13. ouvrir une vidéo : trois lectures en parallèle, et le jeton Stream réutilisé', () => {
    assert.match(worker, /const \[\{ data: profil \}, teacherIdLu, \{ data: element, error \}\] = await Promise\.all\(\[/)
    const stream = lire('./stream.ts')
    assert.match(stream, /if \(garde && garde\.expiresAt - maintenant > ttl \/ 2\)/)
  })

  it('14. photo, annonces et images de quiz : une adresse stable une heure', () => {
    const r2 = lire('./r2.ts')
    assert.match(r2, /query: \[\['response-cache-control', 'private, max-age=3600'\]\]/)
    assert.ok((worker.match(/documents\.lectureEnCache\(cle\)/g) ?? []).length >= 4)
  })

  it('15. un seul client de service, et les garde-fous de l’assistant ensemble', () => {
    assert.match(lire('./db.ts'), /clientDeService \?\?= createClient\(/)
    assert.match(worker, /const \[cout, \{ data: utilises \}, parJour\] = await Promise\.all\(\[/)
  })
})
