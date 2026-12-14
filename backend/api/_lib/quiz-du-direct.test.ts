import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Un quiz attaché à un cours en direct (demande du 30/10).
 *
 * --- Les deux refus qui comptent, et pourquoi ils sont en base --------
 *
 * Un quiz attaché doit être **le sien** et **publié**. Les deux se vérifient
 * dans `attacher_quiz_au_direct`, et non dans la route.
 *
 * Ce n'est pas une préférence de style : il existe déjà deux chemins
 * d'écriture — la création du cours, et la route d'attache — et il en
 * viendra un troisième le jour où un cours se modifiera. Un contrôle écrit
 * dans la route serait à recopier à chaque fois, et c'est le troisième qui
 * l'oublierait.
 *
 * Ce que chaque refus évite :
 *
 *   * **pas le sien** — un professeur annoncerait le travail d'un autre sur
 *     son cours payant. Ce n'est pas une fuite : un quiz publié est public.
 *     C'est une appropriation ;
 *   * **pas publié** — un brouillon attaché serait annoncé aux familles qui
 *     réservent, et `quiz_a_passer` ne sert que les quiz publiés : elles
 *     verraient « Quiz introuvable » **après avoir payé une place**. Le
 *     défaut ne se découvre qu'après l'achat.
 */
const migration = (() => {
  /*
   * Sans ses commentaires : l'en-tête du fichier explique longuement les deux
   * refus, et un garde qui lirait le source brut trouverait chaque mot qu'il
   * cherche dans sa propre justification.
   */
  return readFileSync(
    new URL('../../supabase/migrations/0063_quiz_du_direct.sql', import.meta.url),
    'utf-8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*--.*$/gm, '')
})()

function corpsDe(nom: string): string {
  const debut = migration.indexOf(`create or replace function ${nom}`)
  assert.ok(debut > 0, `la fonction ${nom} a disparu`)
  const fin = migration.indexOf('$$;', debut)
  assert.ok(fin > debut, `la fonction ${nom} n'est pas refermee`)
  return migration.slice(debut, fin)
}

const routes = (() => {
  const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  /*
   * De la CRÉATION du cours jusqu'à la fin de la route d'attache.
   *
   * La première version partait de la route d'attache — et `quizRefuse` vit
   * dans la création, qui vient avant. La tranche ne contenait donc pas la
   * moitié de ce que ces épreuves gardent, et deux d'entre elles accusaient
   * du code présent.
   */
  const marque = brut.indexOf("app.post('/live/courses', async (c) => {")
  assert.ok(marque > 0, 'la route de création a disparu')
  assert.ok(
    brut.indexOf("app.post('/live/courses/:id/quiz'") > marque,
    'la route d’attache a disparu, ou a changé de place',
  )

  /*
   * On remonte au `/**` qui ouvre son commentaire, pas au texte repéré :
   * couper DANS un commentaire laisse la tranche sans son ouverture, le
   * retrait des commentaires n'apparie plus rien, et la prose survit.
   *
   * Déjà arrivé trois fois le 30/10.
   */
  const debut = brut.lastIndexOf('/**', marque)
  const fin = brut.indexOf("app.get('/live/courses/mine'", marque)
  assert.ok(fin > debut, 'la fin du bloc est introuvable')

  return brut
    .slice(debut, fin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('on n’attache que son propre quiz, et publie', () => {
  it('LES DEUX REFUS SONT DANS LA FONCTION', () => {
    const corps = corpsDe('attacher_quiz_au_direct')

    // Le cours est le sien : la jointure sur `teachers.user_id` le dit.
    assert.match(corps, /join teachers t on t\.id = c\.teacher_id/)
    assert.match(corps, /t\.user_id = p_user/)
    assert.match(corps, /cours inaccessible/)

    // Et le quiz est le sien ET publie.
    assert.match(corps, /q\.teacher_id = v_prof/)
    assert.match(corps, /q\.status = 'PUBLISHED'/)
  })

  it('et un seul message pour les trois cas de refus', () => {
    /*
     * Pas le vôtre, pas publié, inexistant — un seul message.
     *
     * Les distinguer dirait à un professeur si tel identifiant de quiz existe
     * et à qui il appartient. C'est peu, et c'est gratuit à éviter : la même
     * règle vaut déjà pour l'invitation d'un professeur par une école.
     */
    assert.match(corpsDe('attacher_quiz_au_direct'), /quiz indisponible/)
    assert.equal(
      [...routes.matchAll(/doit être le vôtre et publié/g)].length,
      1,
      'le refus se formule de deux façons : l’une des deux finira par en '
        + 'dire plus que l’autre',
    )
  })

  it('on peut détacher, et c’est un nul', () => {
    // Une bascule qui ne va que dans un sens n'est pas un réglage.
    const corps = corpsDe('attacher_quiz_au_direct')
    assert.match(corps, /if p_quiz is null then/)
    assert.match(corps, /set quiz_id = null/)
    assert.match(routes, /quizId: z\.string\(\)[^\n]*\.nullable\(\)/)
  })
})

describe('un refus d’attache ne défait pas le cours', () => {
  it('LE COURS RESTE, ET LA RÉPONSE LE DIT', () => {
    /*
     * PostgREST n'a pas de transaction : si l'attache échoue, le cours est
     * déjà écrit.
     *
     * On pourrait le supprimer pour « revenir en arrière ». Ce serait pire :
     * le professeur a saisi son titre, son prix, ses créneaux, et il
     * perdrait tout à cause d'un quiz **facultatif**.
     *
     * Le cours reste donc sans quiz, et `quizRefuse` le dit — sans quoi le
     * quiz serait silencieusement absent, et découvert par les familles.
     */
    /*
     * Dans la REPONSE, et pas seulement declare.
     *
     * `match(/quizRefuse/)` passait au vert quand le champ etait retire du
     * `c.json(...)` : la variable restait declaree et assignee plus haut. Le
     * quiz etait alors silencieusement absent, et l'ecran n'avait aucun
     * moyen de le dire — ce que cette epreuve existe pour empecher.
     */
    assert.match(routes, /sessionsCreated: bilan\.created,[\s\S]{0,120}quizRefuse,/)
    assert.ok(
      !/\.delete\(\)/.test(routes),
      'un refus d’attache supprime le cours : le professeur perd ses '
        + 'créneaux à cause d’un champ facultatif',
    )
    assert.match(routes, /Votre cours est créé/)
  })
})

describe('ce qu’une famille voit annoncé est ce qu’elle pourra passer', () => {
  it('UN QUIZ MASQUÉ APRÈS COUP N’EST PLUS ANNONCÉ', () => {
    /*
     * Un professeur peut masquer un quiz (`HIDDEN`) après l'avoir attaché.
     * Sans filtre, la grille continuerait de l'annoncer — « Quiz inclus » sur
     * la vignette — et `quiz_a_passer`, qui ne sert que les quiz publiés,
     * refuserait de le rendre. Annoncé d'un côté, refusé de l'autre, et
     * découvert par une famille qui a payé sa place.
     *
     * --- Où vit ce filtre, et pourquoi il a déménagé ----------------
     *
     * Il était dans une fonction SQL, `quiz_du_direct`, **que rien
     * n'appelait** — `check:fonctions` l'a dit. Et le commentaire de la route
     * affirmait pendant ce temps qu'un « écran de détail » s'en servait : un
     * écran qui n'existe pas. La règle dormait dans une fonction morte
     * pendant que la grille annonçait sans filtrer.
     *
     * Elle est maintenant dans `GET /live/sessions`, le seul endroit qui en a
     * besoin. Cette épreuve garde donc la règle, et non sa forme.
     */
    const grille = (() => {
      const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
      const marque = brut.indexOf("app.get('/live/sessions', async (c) => {")
      assert.ok(marque > 0, 'la grille publique a disparu')
      const debut = brut.lastIndexOf('/**', marque)
      const fin = brut.indexOf("app.get('/live/courses/:id/sessions'", marque)
      assert.ok(fin > debut, 'la fin de la grille est introuvable')
      return brut
        .slice(debut, fin)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '')
    })()

    // L'état du quiz est lu…
    assert.match(grille, /quizzes \( id, status, visibility \)/)
    // …et il décide de ce qui est annoncé.
    assert.match(grille, /attache\.status === 'PUBLISHED'/)
    assert.match(grille, /attache\.visibility === 'PUBLIC'/)
    assert.match(grille, /servable \? String\(cours\.quiz_id\) : null/)
  })

  it('et la fonction morte n’est pas revenue', () => {
    /*
     * `quiz_du_direct` portait la bonne règle et n'avait aucun appelant. La
     * remettre « pour faire propre » remettrait aussi le piège : deux
     * endroits pour une règle, dont un que personne n'exécute.
     *
     * Le jour où un écran de détail la redemandera, il y aura **deux**
     * lecteurs — et c'est alors qu'une fonction en base sera le bon choix.
     */
    assert.ok(
      !/create or replace function quiz_du_direct/.test(migration),
      'quiz_du_direct est revenue : une regle a un seul lecteur n’a pas '
        + 'besoin d’une fonction, elle a besoin d’etre appliquee la ou on lit',
    )
  })

  it('et supprimer un quiz n’efface pas des séances payées', () => {
    /*
     * `on delete set null`, et pas `cascade`.
     *
     * Un `cascade` ici effacerait des séances réservées le jour où un
     * professeur nettoie ses brouillons de quiz. Le cours doit perdre son
     * quiz, et rien d'autre.
     */
    assert.match(
      migration,
      /add column if not exists quiz_id text\s*references quizzes \(id\) on delete set null/,
    )
  })
})

describe('les fonctions sont fermées aux trois rôles', () => {
  it('aucune n’est appelable depuis un client', () => {
    /*
     * Supabase accorde `execute` à `anon` et `authenticated` **par nom** sur
     * toute nouvelle fonction de `public`. `revoke … from public` ne suffit
     * pas. Déjà vu en 0037 et 0044.
     */
    for (const nom of ['attacher_quiz_au_direct']) {
      for (const role of ['public', 'anon', 'authenticated']) {
        assert.ok(
          new RegExp(`revoke all on function ${nom}\\([^)]*\\) from ${role};`)
            .test(migration),
          `${nom} reste appelable par ${role}`,
        )
      }
    }
  })
})
