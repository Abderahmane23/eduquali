import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Lot 4 (26/12) : ce qui attend le professeur, et la santé de l'école.
 *
 * « Professeur : “À corriger” et “Élèves à relancer” en tête de l'accueil,
 * chiffres réels. École : trois chiffres de santé cliquables en tête. »
 */
const migration = readFileSync(
  new URL('../../supabase/migrations/0115_ce_qui_attend_le_professeur_et_l_ecole.sql', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')
const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

const corps = (nom: string) => {
  const i = routes.indexOf(nom)
  assert.ok(i > 0, `${nom} introuvable`)
  const j = routes.indexOf('\napp.', i + nom.length)
  return routes.slice(i, j)
}

describe('ce qui attend le professeur', () => {
  it('UNE QUESTION « RATÉE » A AU MOINS CINQ RÉPONSES, ET MOINS DE LA MOITIÉ JUSTES', () => {
    assert.match(migration, /where e\.essais >= 5\s+and e\.justes \* 2 < e\.essais/)
    // Seulement ses quiz publiés : un brouillon n'a pas encore d'élèves.
    assert.match(migration, /q\.teacher_id in \(select id from prof\)\s+and q\.status = 'PUBLISHED'/)
  })

  it('UN ÉLÈVE EST À RELANCER SI SA DERNIÈRE SÉANCE A ÉTÉ MANQUÉE, PAS UNE PLUS ANCIENNE', () => {
    assert.match(migration, /select distinct on \(student_id\) student_id, user_id, starts_at, suivies, duration_minutes\s+from places\s+order by student_id, starts_at desc/)
    // Manquée : moins du quart de la séance suivi, d'après la présence comptée par le serveur.
    assert.match(migration, /where d\.suivies \* 4 < d\.duration_minutes/)
    assert.match(migration, /s\.starts_at >= now\(\) - interval '14 days'/)
  })

  it('LA ROUTE EST GARDÉE, ET UNE LECTURE QUI ÉCHOUE N’ÉTEINT PAS LES AUTRES', () => {
    const a = corps("app.get('/prof/a-faire'")
    assert.match(a, /if \(!userId\) return c\.json\(\{ error: 'Connectez-vous\.' \}, 401\)/)
    assert.match(a, /if \(!teacherId\) return c\.json\(\{ error: 'Réservé au professeur\.' \}, 403\)/)
    assert.match(a, /partiel: Boolean\(videos\.error \|\| pieces\.error \|\| questions\.error \|\| eleves\.error\)/)
    // Les retours de l'équipe, avec leur motif.
    assert.match(a, /\.not\('revue_motif', 'is', null\)/)
    assert.match(a, /\.eq\('status', 'REJECTED'\)/)
  })

  it('LA RELANCE : SEULEMENT LES ÉLÈVES DE LA LISTE, UNE PAR JOUR, SANS SMS, SANS REPROCHE', () => {
    const r = corps("app.post('/prof/relancer'")
    assert.match(r, /service\.rpc\('eleves_a_relancer', \{ p_user: userId \}\)/)
    assert.match(r, /corps\.data\.studentIds\.filter\(\(id\) => permis\.has\(id\)\)/)
    assert.match(r, /id: `relance-prof:\$\{teacherId\}:\$\{e\.user_id as string\}:\$\{jour\}`/)
    assert.match(r, /ignoreDuplicates: true/)
    assert.doesNotMatch(r, /sms|Sms|SMS\(/)
    // Le texte dit qui attend, et comment rattraper : jamais « absent ».
    assert.doesNotMatch(r, /absen/i)
    assert.match(r, /se rattrape sur l’enregistrement/)
    // La fonction SQL reconnaît le même identifiant pour « déjà relancé aujourd'hui ».
    assert.match(migration, /'relance-prof:' \|\| \(select id from prof limit 1\) \|\| ':' \|\| d\.user_id::text/)
  })
})

describe('la santé de l’école', () => {
  it('LES QUIZ TERMINÉS GARDENT LES BORNES DU TABLEAU : SES ÉLÈVES ACTIFS, SES PROFESSEURS ACTIFS', () => {
    assert.match(migration, /and cs\.status = 'ACTIVE'/)
    assert.match(migration, /and it\.status = 'ACTIVE'/)
    assert.match(migration, /q\.teacher_id in \(select teacher_id from profs\)/)
    assert.match(migration, /where pl\.reference like 'quiz:%'/)
  })

  it('UNE LECTURE ÉCHOUÉE SE DIT « — », PAS ZÉRO', () => {
    assert.match(corps("app.get('/institution/tableau'"), /quiz: \{ termines: typeof termines === 'number' \? termines : null \}/)
    assert.match(corps("app.get('/institution/presence'"), /quizTermines: parEleve \? \(parEleve\[e\.id\] \?\? 0\) : null/)
  })
})
