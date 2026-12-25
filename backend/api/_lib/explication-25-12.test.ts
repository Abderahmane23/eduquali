import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/*
 * L'explication d'une étape de quiz (25/12, lot 3).
 *
 * Une explication dit souvent la bonne réponse : elle suit la règle de 0062.
 * Aucune route ne lit `quiz_steps` en direct ; trois fonctions fermées font
 * le travail, et la lecture exige une réponse déjà inscrite (ou l'auteur).
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')
const routes = lire('../[[...route]].ts')
const migration = lire('../../supabase/migrations/0111_l_explication_des_etapes.sql').replace(/\r\n/g, '\n')
const sansCommentaires = (texte: string) => texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const tranche = (debut: string) => {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `${debut} a disparu`)
  return sansCommentaires(routes.slice(i, routes.indexOf('\n})\n', i)))
}

describe('l’explication d’une étape', () => {
  it('SE LIT SEULEMENT APRÈS UNE RÉPONSE INSCRITE DE CET ÉLÈVE, OU PAR L’AUTEUR', () => {
    const lecture = migration.slice(migration.indexOf('create or replace function explication_de_l_etape'), migration.indexOf('comment on function explication_de_l_etape'))
    assert.match(lecture, /select 1 from quiz_attempts t\s+where t\.step_id = s\.id and t\.user_id = p_user/)
    assert.match(lecture, /te\.user_id = p_user/)
    const resultat = migration.slice(migration.indexOf('create or replace function explications_du_quiz'), migration.indexOf('comment on function explications_du_quiz'))
    assert.match(resultat, /join quiz_attempts t on t\.step_id = s\.id and t\.user_id = p_user/)
  })

  it('S’ÉCRIT PAR L’AUTEUR SEUL, ET LES TROIS FONCTIONS SONT FERMÉES', () => {
    const ecrire = migration.slice(migration.indexOf('create or replace function ecrire_explication'), migration.indexOf('comment on function ecrire_explication'))
    assert.match(ecrire, /t\.user_id = p_user/)
    assert.match(ecrire, /raise exception 'etape inaccessible' using errcode = '42501'/)
    for (const signature of ['ecrire_explication(text, uuid, text)', 'explication_de_l_etape(text, uuid)', 'explications_du_quiz(text, uuid)']) {
      for (const role of ['public', 'anon', 'authenticated']) {
        assert.ok(migration.includes(`revoke all on function ${signature} from ${role};`), `${signature} reste ouverte à ${role}`)
      }
    }
    assert.match(migration, /check \(explication is null or char_length\(explication\) <= 600\)/)
  })

  it('LES ROUTES PASSENT PAR LES FONCTIONS, ET RENDENT L’EXPLICATION AVEC LA CORRECTION', () => {
    const correction = tranche("app.post('/quiz/etapes/:id/corriger'")
    assert.ok(correction.includes("rpc('explication_de_l_etape'"))
    assert.ok(correction.includes("explication: typeof explication === 'string' ? explication : null"))
    const enregistrement = tranche("app.post('/quiz/:id/etapes'")
    assert.ok(enregistrement.includes("rpc('ecrire_explication'"))
    // Absente du corps (le téléphone ne l'envoie pas encore) : on n'y touche pas.
    assert.ok(enregistrement.includes('if (corps.data.explication !== undefined)'))
    const resultat = tranche("app.get('/quiz/:id/mon-resultat'")
    assert.ok(resultat.includes("rpc('explications_du_quiz'"))
    assert.ok(!routes.includes(".from('quiz_steps')"))
  })
})
