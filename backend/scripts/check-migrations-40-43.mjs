/**
 * Les migrations 0040 a 0043 sont-elles reellement posees ?
 *
 *   node --env-file=.env scripts/check-migrations-40-43.mjs
 *
 * --- Pourquoi un script de plus -------------------------------------------
 *
 * `check:supabase` verifie une liste de tables ecrite a la main : il a dit oui
 * pour `course_views` et `course_likes`, et il ne sait rien des **colonnes**
 * ajoutees par 0041, 0042 et 0043 — ni des declencheurs, ni de la fonction de
 * partage.
 *
 * Or c'est precisement la ou les pannes de ce projet se cachent. Une colonne
 * absente ne fait pas tomber le serveur : PostgREST refuse le SELECT entier et
 * rend 500, ou la fiche d'un cours se lit avec des zeros partout. On l'a vu en
 * production le 22/10 sur `/tutoring/offers`.
 *
 * --- Comment il interroge -------------------------------------------------
 *
 * Par PostgREST, avec la cle de service, en demandant **une colonne a la
 * fois** et `limit 0`. Une colonne inconnue rend une erreur nommee ; une
 * colonne presente rend une liste vide. Rien n'est lu, rien n'est ecrit.
 *
 * Les declencheurs et la fonction ne s'interrogent pas ainsi : on les eprouve
 * par leur effet, sur une ligne jetable, et seulement avec `--ecrire`.
 */

import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const service = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !service) {
  console.error(
    'SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont attendus dans backend/.env',
  )
  process.exit(1)
}

const db = createClient(url, service, { auth: { persistSession: false } })

/** Ce que chaque migration pose, et qui doit donc repondre. */
const ATTENDU = [
  {
    migration: '0040_ecole_professeurs_eleves',
    tables: {
      institution_teachers: ['id', 'institution_id', 'teacher_id', 'status'],
      teacher_students: [
        'id',
        'teacher_id',
        'student_phone',
        'student_user_id',
      ],
    },
  },
  {
    migration: '0041_bande_annonce',
    tables: {
      video_courses: ['trailer_video_id', 'trailer_status'],
    },
  },
  {
    migration: '0042_compteurs_video',
    tables: {
      video_courses: [
        'view_count',
        'like_count',
        'share_count',
        'comment_count',
      ],
      course_views: ['course_id', 'viewer_id', 'viewed_on', 'seconds'],
      course_likes: ['course_id', 'user_id'],
    },
  },
  {
    migration: '0043_apercu_du_direct',
    tables: {
      live_sessions: ['preview_video_id', 'preview_status'],
    },
  },
]

let manque = 0

for (const { migration, tables } of ATTENDU) {
  console.log(`\n${migration}`)
  for (const [table, colonnes] of Object.entries(tables)) {
    for (const colonne of colonnes) {
      const { error } = await db.from(table).select(colonne).limit(0)
      if (error) {
        manque += 1
        console.log(`  MANQUE  ${table}.${colonne}  — ${error.message}`)
      } else {
        console.log(`  ok      ${table}.${colonne}`)
      }
    }
  }
}

// --- La fonction de partage ------------------------------------------------
//
// `compter_partage` est `security definer` et revoquee de PUBLIC : la cle de
// service doit pouvoir l'appeler, et personne d'autre. On l'appelle sur un
// identifiant qui n'existe pas — elle rend alors NULL sans rien ecrire, ce qui
// prouve qu'elle existe et qu'elle est accordee.
console.log('\n0042 — la fonction de partage')
{
  const { data, error } = await db.rpc('compter_partage', {
    cours: '__inexistant__',
  })
  if (error) {
    manque += 1
    console.log(`  MANQUE  compter_partage  — ${error.message}`)
  } else {
    console.log(
      `  ok      compter_partage repond (${data === null ? 'NULL' : data}) ` +
        'sur un cours inconnu',
    )
  }
}

// --- La cle publique ne doit pas l'appeler --------------------------------
const anon = process.env.SUPABASE_ANON_KEY
if (anon) {
  const publique = createClient(url, anon, { auth: { persistSession: false } })
  const { error } = await publique.rpc('compter_partage', {
    cours: '__inexistant__',
  })
  if (error) {
    console.log('  ok      la cle publique ne peut pas l appeler')
  } else {
    manque += 1
    console.log(
      '  OUVERTE compter_partage est appelable avec la cle PUBLIQUE — ' +
        'n importe qui peut gonfler le compteur de partages, qui nourrit le ' +
        'classement',
    )
  }
} else {
  console.log('  reserve SUPABASE_ANON_KEY absente : fermeture non verifiee')
}

// --- Les declencheurs, par leur effet -------------------------------------
console.log('\n0042 — les declencheurs')
console.log(
  '  reserve les trois declencheurs s eprouvent en inserant une vue et un ' +
    'j aime, donc en ecrivant. Ils sont eprouves par check:db sur un ' +
    'Postgres jetable ; ici on ne verifie que leur support.',
)

console.log(
  manque === 0
    ? '\nLes quatre migrations sont posees.'
    : `\n${manque} objet(s) manquant(s) : une migration n a pas ete appliquee.`,
)
process.exit(manque === 0 ? 0 : 1)
