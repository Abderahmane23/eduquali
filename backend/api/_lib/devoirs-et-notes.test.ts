import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Les devoirs, les notes et les exercices — les promesses de la migration 0047.
 *
 * Ce fichier garde les choix que quelqu'un corrigerait de bonne foi, parce
 * qu'ils ont l'air d'oublis. Chacun en est un dans l'autre sens.
 */
const migration = readFileSync(
  'supabase/migrations/0047_devoirs_et_notes.sql',
  'utf8',
)
const worker = readFileSync('api/[[...route]].ts', 'utf8')

/**
 * Un bout de code privé de ses commentaires.
 *
 * Nécessaire, et pas par élégance : les commentaires de ce dépôt **nomment**
 * ce qu'ils expliquent. Celui qui justifie l'absence de filtre sur `ENDED`
 * écrit « `ENDED` compris », et un garde qui cherche le mot dans le texte
 * entier accuse donc sa propre explication. La seule façon de le calmer
 * serait d'effacer l'explication — soit l'inverse de ce qu'on veut.
 *
 * (La même leçon qu'avec `earningsOf` côté mobile, le même jour.)
 */
function sansCommentaires(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((ligne) => {
      const coupe = ligne.indexOf('//')
      return coupe < 0 ? ligne : ligne.slice(0, coupe)
    })
    .join('\n')
}

/** Le corps d'une politique nommée, des parenthèses de `using`/`with check`. */
function politique(nom: string): string {
  const debut = migration.indexOf(`create policy ${nom} on`)
  assert.notEqual(debut, -1, `la politique ${nom} n’existe pas`)
  const fin = migration.indexOf('\n\n', debut)
  return migration.slice(debut, fin === -1 ? undefined : fin)
}

describe('Ce sur quoi une note porte', () => {
  it('un devoir porte son barème, et c’est ce qui permet une moyenne', () => {
    /*
     * La raison pour laquelle le modèle est « par devoir » et non « par
     * matière » : une moyenne a besoin d'un dénominateur. Retirer
     * `max_score` rendrait le modèle équivalent au deuxième, et la moyenne
     * deviendrait une moyenne de nombres sans unité.
     */
    assert.match(migration, /create table if not exists assignments/)
    assert.match(migration, /max_score\s+integer not null default 20/)
    assert.match(migration, /check \(max_score between 1 and 100\)/)
  })

  it('une note est numérique, jamais flottante', () => {
    // Une note s'additionne et se divise. Un demi-point perdu en virgule
    // flottante se retrouve dans une moyenne que quelqu'un contestera.
    assert.match(migration, /score\s+numeric\(5, 2\) not null/)
    assert.doesNotMatch(migration, /score\s+(real|double precision|float)/)
  })

  it('une note par élève et par devoir', () => {
    // Sans cette unicité, corriger une note créerait une seconde ligne et la
    // moyenne compterait les deux.
    assert.match(migration, /unique \(assignment_id, student_id\)/)
  })

  it('elle s’accroche à la liste du professeur, pas à un enfant', () => {
    /*
     * `teacher_students` et non `children`, et ce n'est pas un détail : un
     * professeur ne peut pas désigner un `children` — `/roster` ne lui donne
     * qu'un prénom, sans identifiant, par décision de confidentialité.
     *
     * Et `teacher_students` marche **avant** le compte : un professeur note
     * un élève saisi par son numéro, et la note apparaît le jour où ce
     * numéro s'inscrit.
     */
    assert.match(
      migration,
      /student_id\s+text not null references teacher_students \(id\)/,
    )
    assert.doesNotMatch(
      migration,
      /references children \(id\)/,
      'une note pointe un `children` : le professeur n’a aucun moyen d’en '
        + 'désigner un, et la note ne pourrait jamais être posée',
    )
  })
})

describe('Le barème est tenu par la base', () => {
  it('par un déclencheur, parce qu’un check ne traverse pas deux tables', () => {
    assert.match(migration, /create trigger assignment_grades_bareme/)
    assert.match(migration, /before insert or update of score, assignment_id/)
    assert.match(migration, /execute function note_dans_le_bareme\(\)/)
  })

  it('et la fonction du déclencheur est fermée aux trois rôles', () => {
    /*
     * Elle est `security definer`, donc appelable depuis le navigateur avec
     * la seule clé publique si on ne la révoque pas. Postgres vérifie le
     * droit d'exécution **à la création du déclencheur**, pas à chaque
     * déclenchement : le révoquer ensuite ne casse rien.
     *
     * `fonctions-fermees.test.ts` le vérifie aussi, pour toutes les
     * fonctions du dépôt. Répété ici parce que c'est la raison pour laquelle
     * ces trois lignes existent, et qu'un relecteur les supprimerait en les
     * croyant inutiles.
     */
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.match(
        migration,
        new RegExp(`revoke all on function note_dans_le_bareme\\(\\) from ${role}`),
        `la fonction du déclencheur reste appelable par ${role}`,
      )
    }
  })

  it('la route transmet le refus du déclencheur en clair', () => {
    // Le message dit « bareme » : sans ce branchement, le professeur verrait
    // « 500 » pour un 22 sur 20.
    assert.match(worker, /error\.message\?\.includes\('bareme'\)/)
    assert.match(worker, /Une note dépasse le barème du devoir/)
  })
})

describe('Qui lit une note', () => {
  it('l’auteur, et le compte par lequel l’élève est joint', () => {
    const lecture = politique('assignment_grades_lecture')
    assert.match(lecture, /a\.teacher_id = my_teacher_id\(\)/)
    assert.match(lecture, /s\.student_user_id = auth\.uid\(\)/)
  })

  it('UNE NOTE DONNÉE RESTE LISIBLE APRÈS LE DÉPART DE L’ÉLÈVE', () => {
    /*
     * **L'asymétrie voulue, et celle qu'on corrigerait par erreur.**
     *
     * La politique d'écriture exige `status <> 'ENDED'` : on ne note pas
     * quelqu'un qui a quitté la classe. La politique de **lecture** ne
     * l'exige pas, et c'est délibéré — une note déjà donnée appartient à
     * l'élève, et la cacher le jour où il change de professeur serait une
     * perte silencieuse.
     *
     * Les deux politiques se ressemblent à quelques mots près. Rendre la
     * lecture « cohérente » avec l'écriture effacerait un trimestre de notes
     * pour tous ceux qui ont changé de classe, sans message, sans erreur, et
     * sans que personne ne sache quand.
     */
    const lecture = politique('assignment_grades_lecture')
    assert.doesNotMatch(
      lecture,
      /ENDED/,
      'la lecture d’une note est conditionnée au statut de la relation : '
        + 'un élève qui quitte sa classe perd toutes ses notes, en silence',
    )

    const ecriture = politique('assignment_grades_ecriture')
    assert.match(
      ecriture,
      /s\.status <> 'ENDED'/,
      'l’écriture ne vérifie plus que la relation est vivante : on peut '
        + 'noter quelqu’un qui a quitté la classe',
    )
  })

  it('et un exercice fait reste consultable, pour la même raison', () => {
    const lecture = politique('assignments_lecture')
    assert.doesNotMatch(lecture, /ENDED/)
  })

  it('les deux tables sont ouvertes au rôle `authenticated`', () => {
    /*
     * Sans ces droits, RLS est correct et chaque requête rend quand même
     * « permission denied for table ». Deux migrations s'y sont trompées
     * (0037, 0044) et le compteur d'affichages comme la boutique à points
     * sont restés cassés plusieurs jours.
     */
    for (const table of ['assignments', 'assignment_grades']) {
      assert.match(
        migration,
        new RegExp(
          `grant select, insert, update, delete on ${table}\\s+to authenticated`,
        ),
        `${table} n’est accordée à personne : toute requête rendra 500`,
      )
    }
  })

  it('et RLS est active sur les deux', () => {
    for (const table of ['assignments', 'assignment_grades']) {
      assert.match(
        migration,
        new RegExp(`alter table ${table}\\s+enable row level security`),
        `${table} sans RLS, et accordée à authenticated : tout le monde lit `
          + 'les notes de tout le monde',
      )
    }
  })
})

describe('L’exercice dans l’application', () => {
  it('sa forme suit son type, et la base le tient', () => {
    /*
     * Un `EXERCISE` sans `exercise_kind` ne sait pas se dessiner, et l'écran
     * afficherait un cadre vide sans dire pourquoi. Un `NOTE` qui en porte
     * une est un devoir ordinaire qu'un écran prendrait pour un exercice.
     */
    assert.match(
      migration,
      /check \(\(kind = 'EXERCISE'\) = \(exercise_kind is not null\)\)/,
    )
  })

  it('les deux formes demandées, et pas d’autres', () => {
    assert.match(migration, /'MATCH_CARDS', 'MULTIPLE_CHOICE'/)
  })

  it('la route refuse les deux incohérences, avant la base', () => {
    /*
     * La contrainte suffirait — mais elle rendrait une erreur Postgres
     * qu'aucun écran ne sait lire, et le professeur verrait « 500 » pour une
     * case oubliée.
     */
    assert.match(worker, /d\.kind === 'EXERCISE' && !d\.exerciseKind/)
    assert.match(worker, /d\.kind === 'NOTE' && d\.exerciseKind/)
  })

  it('il se partage par son identifiant, pas par une copie', () => {
    /*
     * Recopier l'énoncé dans le message en ferait deux versions, dont une se
     * figerait le jour où le professeur le corrige.
     */
    assert.match(
      migration,
      /alter table chat_messages\s+add column if not exists assignment_id text/,
    )
    assert.match(worker, /assignmentId: z\.string\(\)\.min\(1\)\.optional\(\)/)
  })

  it('et on ne partage que le sien', () => {
    /*
     * La politique de lecture ouvre les devoirs d'un professeur à **tous ses
     * élèves**, ce qui est voulu. Mais cela veut dire qu'un élève pourrait
     * coller dans le groupe un exercice qu'il n'a pas écrit. La clé étrangère
     * ne dit rien de la propriété, et aucune politique sur `chat_messages` ne
     * pourrait l'exprimer : elle porterait sur une colonne d'une autre table.
     */
    assert.match(worker, /Cet exercice n\\u2019est pas le vôtre/)
    assert.match(worker, /devoir\.teacher_id !== teacherId/)
  })

  it('la pièce jointe se lit, sinon elle s’écrit et disparaît', () => {
    // Une colonne écrite que personne ne lit est le même défaut qu'un
    // formulaire sans bouton : rien ne plante, et la fonction n'existe pas.
    assert.match(worker, /const exerciceDe = /)
    assert.match(worker, /exercise: exerciceDe\(m\)/)
  })
})

describe('Ce que la famille lit', () => {
  it('une note non posée vaut null, et non zéro', () => {
    /*
     * « Pas encore noté » et « a eu zéro » sont deux choses, et les confondre
     * accuse un enfant. Même règle que la moyenne, les revenus et le
     * catalogue : un vide n'est pas un échec.
     */
    assert.match(worker, /score: note \? Number\(note\.score\) : null/)
  })

  it('chaque note part avec son barème', () => {
    // Un écran qui affiche « 15 » sans « /20 » ne dit rien : 15 sur 20 et 15
    // sur 100 ne sont pas la même copie.
    assert.match(worker, /maxScore: bareme/)
  })

  it('la moyenne vient du module, et le détail du calcul l’accompagne', () => {
    assert.match(worker, /average: moyenneSur20\(chiffrees\)/)
    assert.match(worker, /\.\.\.cumul\(chiffrees\)/)
  })

  it('les notes d’un élève parti sont incluses', () => {
    /*
     * La route lit `teacher_students` **sans** filtrer le statut. Ajouter
     * `.neq('status', 'ENDED')` ici referait la perte que la politique de
     * lecture évite — la politique ne protège pas d'une route trop zélée.
     */
    const route = sansCommentaires(
      worker.slice(
        worker.indexOf("app.get('/students/grades'"),
        worker.indexOf('// --- Le professeur et sa classe'),
      ),
    )
    assert.ok(route.length > 0, 'la route /students/grades est introuvable')
    assert.match(route, /from\('teacher_students'\)/)
    assert.doesNotMatch(
      route,
      /ENDED/,
      'la porte de la famille filtre les relations terminées : les notes '
        + 'd’un trimestre fini disparaissent du téléphone',
    )
  })
})
