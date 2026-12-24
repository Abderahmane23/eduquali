import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Les quiz : ce qui se casserait sans bruit.
 *
 * --- La panne que ces epreuves gardent avant toutes les autres ----------
 *
 * **La correction qui part au telephone.**
 *
 * `quiz_answers.correcte` dit quelle reponse est la bonne. Si une route la
 * rend, le quiz ne mesure plus rien : il suffit de lire la reponse de l'API.
 * Et l'APK circule par Bluetooth — il se decompile en quelques minutes, donc
 * « personne ne regardera » n'est pas une hypothese tenable.
 *
 * Ce defaut-la ne leve pas, ne s'affiche pas, ne ralentit rien. L'ecran
 * marche parfaitement. On ne s'en apercoit que le jour ou tout le monde a
 * vingt sur vingt, et alors les notes de plusieurs semaines sont fausses.
 *
 * C'est pourquoi quatre des epreuves de ce fichier ne verifient qu'une chose :
 * que cette colonne ne sorte pas.
 */

const migration = (() => {
  /*
   * Sans ses commentaires.
   *
   * L'en-tete de 0062 parle longuement de `correcte`, de `correct_answer_id`
   * et de `revoke select (correcte)` — pour expliquer ce qu'on ne fait PAS.
   * Un garde qui lirait le fichier brut trouverait chacun de ces mots dans sa
   * propre justification, et passerait au vert sur du code supprime.
   *
   * Onzieme fois dans ce depot.
   */
  return readFileSync(
    new URL('../../supabase/migrations/0062_les_quiz.sql', import.meta.url),
    'utf-8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*--.*$/gm, '')
})()


/**
 * La migration qui porte le defaut courant d'une etape.
 *
 * Separee de `migration` a dessein : 0062 a cree la colonne, 0067 en a
 * change le defaut, et confondre les deux ferait relire un fichier
 * historique pour y chercher une valeur du jour.
 */
const defautCourant = readFileSync(
  new URL('../../supabase/migrations/0067_dix_secondes_par_etape.sql', import.meta.url),
  'utf-8',
)


/** La migration 0068, sans ses commentaires. */
const migration0068 = readFileSync(
  new URL(
    '../../supabase/migrations/0068_retirer_et_supprimer_un_quiz.sql',
    import.meta.url,
  ),
  'utf-8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*--.*$/gm, '')

/** Le corps d’une fonction de 0068. */
function corpsDeuxCentSoixanteHuit(nom: string): string {
  const debut = migration0068.indexOf(
    `create or replace function ${nom}`,
  )
  assert.ok(debut > 0, `la fonction ${nom} a disparu de 0068`)
  const fin = migration0068.indexOf('$$;', debut)
  assert.ok(fin > debut, `la fonction ${nom} n'est pas refermee`)
  return migration0068.slice(debut, fin)
}

/** Le corps d'une fonction de la migration, commentaires deja retires. */
function corpsDe(nom: string): string {
  const debut = migration.indexOf(`create or replace function ${nom}`)
  assert.ok(debut > 0, `la fonction ${nom} a disparu de la migration`)
  const fin = migration.indexOf('$$;', debut)
  assert.ok(fin > debut, `la fonction ${nom} n'est pas refermee`)
  return migration.slice(debut, fin)
}

const routes = (() => {
  const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  /*
   * Depuis l'en-tete du bloc, et non depuis `app.post('/quiz'`.
   *
   * Le depot d'image et le signeur `signerImagesDuQuiz` sont declares AVANT
   * la premiere route, donc une tranche qui commencait a celle-ci les
   * laissait dehors — et les epreuves de l'image passaient au vert sans rien
   * lire.
   */
  const marque = brut.indexOf('Les quiz (lot 13')
  assert.ok(marque > 0, 'le bloc des routes de quiz a disparu')

  /*
   * Et on remonte au `/*` qui ouvre ce commentaire, pas au texte reperé.
   *
   * Couper DANS un commentaire laisse la tranche sans son ouverture : le
   * retrait des commentaires ne trouve plus rien a apparier, et la prose
   * survit. L'en-tete de ce bloc dit « on ne trouvera ici ni
   * `from('quiz_steps')` ni `from('quiz_answers')` » — donc les deux chaines
   * que les gardes interdisent restaient dans la tranche, et deux epreuves
   * accusaient du code correct.
   *
   * Onzieme fois dans ce depot, et la premiere ou c'est la DECOUPE, pas le
   * motif, qui ramene la justification.
   */
  const debut = brut.lastIndexOf('/*', marque)
  assert.ok(debut > 0, 'l’en-tete du bloc des quiz n’est plus un commentaire')

  /*
   * De la premiere route de quiz jusqu'a la fin du fichier.
   *
   * Et sans commentaires, pour la meme raison : le bloc qui precede ces
   * routes explique qu'on n'y trouvera ni `from('quiz_steps')` ni
   * `from('quiz_answers')`. Il contient donc les deux chaines que le garde
   * cherche a interdire.
   */
  return brut
    .slice(debut)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('la correction ne sort jamais', () => {
  it('QUIZ_A_PASSER N’EMET PAS LA COLONNE', () => {
    /*
     * **L'epreuve la plus importante du lot.**
     *
     * C'est la seule porte de sortie des etapes vers un client. Elle rend le
     * libelle de chaque reponse, son rang et son identifiant — et rien
     * d'autre.
     *
     * Ajouter `correcte` ici serait une ligne, elle passerait toute revue
     * parce qu'elle ressemble a de la completude, et elle annulerait le
     * produit.
     */
    const corps = corpsDe('quiz_a_passer')

    assert.ok(
      !/correcte/.test(corps),
      'quiz_a_passer emet la correction : tout quiz du produit devient '
        + 'inutile, et aucun ecran ne le montrera',
    )

    // Et elle rend bien ce qu'il faut pour afficher une etape.
    assert.match(corps, /'libelle', a\.libelle/)
    assert.match(corps, /'question', s\.question/)
    assert.match(corps, /'secondes', s\.secondes/)

    // Elle ne sert que les quiz publies : sinon un identifiant devine
    // suffirait a lire le brouillon de quelqu'un.
    assert.match(corps, /status = 'PUBLISHED'/)
  })

  it('L’ESSAI DE L’AUTEUR NE L’EMET PAS NON PLUS', () => {
    /*
     * « Tester le quiz » sert a voir ce qu'un eleve verra.
     *
     * L'auteur connait ses reponses, donc les cacher ne protege pas LUI —
     * cela protege l'essai. Si l'essai recevait la correction, il
     * n'exercerait pas le meme chemin que le passage reel, et un defaut de
     * ce chemin ne se montrerait qu'en production.
     *
     * Et c'est le detour evident : « c'est son quiz, autant tout lui
     * rendre ». La ligne serait ecrite de bonne foi.
     */
    const corps = corpsDe('quiz_pour_essai')

    assert.ok(
      !/correcte/.test(corps),
      'l’essai rend la correction : il ne teste plus le chemin d’un eleve',
    )

    // Et il n'est servi qu'a son auteur, quel que soit l'etat du quiz.
    assert.match(corps, /join teachers t on t\.id = q\.teacher_id/)
    assert.match(corps, /t\.user_id = p_user/)
  })

  it('la correction se demande au serveur, et il n’ecrit rien', () => {
    /*
     * L'autre moitie du dispositif : le client ne peut pas corriger lui-meme,
     * puisqu'il n'a pas la correction. Il envoie ce qui est coche.
     *
     * `stable` est porte volontairement. Conserver les tentatives demande de
     * trancher ce que vaut une etape dont le temps est ecoule — fausse, ou
     * non repondue ? Cette question n'est pas tranchee, et ecrire des notes
     * avant de le savoir mettrait la mauvaise reponse dans des DONNEES. Une
     * donnee fausse est la chose la plus chere a corriger.
     */
    const corps = corpsDe('corriger_etape')
    assert.match(corps, /\bstable\b/)
    assert.ok(
      !/insert into|update |delete from/.test(corps),
      'corriger_etape ecrit : les tentatives sont conservees avant que le '
        + 'bareme du temps ecoule soit tranche',
    )

    /*
     * Et cocher une vraie sur deux n'est pas une demi-reussite.
     *
     * « Qui a raison entre X et Y ? » peut avoir deux bonnes reponses. Si
     * cocher l'une des deux comptait juste, l'eleve qui coche au hasard
     * reussirait une etape sur deux — l'ensemble coche doit etre exactement
     * l'ensemble des vraies.
     */
    assert.match(corps, /array_agg\(a\.id order by a\.id\) filter \(where a\.correcte\)/)
    assert.match(corps, /'correctes'/)
  })

  it('aucune route ne lit les etapes ni les reponses en direct', () => {
    /*
     * Le dispositif de 0062 tient a une condition : que personne ne
     * contourne les fonctions. `from('quiz_answers')` avec la cle de service
     * rendrait la colonne, RLS ou pas — la cle de service ignore les
     * politiques.
     */
    for (const table of ['quiz_steps', 'quiz_answers']) {
      assert.ok(
        !routes.includes(`from('${table}')`),
        `une route lit ${table} en direct : avec la cle de service, les `
          + 'politiques ne protegent plus rien',
      )
    }
  })

  it('et les deux tables n’ont aucune politique de lecture', () => {
    /*
     * RLS filtre des lignes, pas des colonnes : aucune politique ne peut
     * rendre `quiz_answers` lisible en cachant `correcte`. La seule forme
     * sure est donc l'absence de politique — RLS refuse par defaut.
     *
     * Cette epreuve garde une ABSENCE, ce qui est fragile : rien ne rappelle
     * a qui ajoute `create policy quiz_answers_lecture` que c'est interdit.
     * D'ou l'epreuve.
     */
    assert.match(migration, /alter table quiz_answers enable row level security/)
    assert.match(migration, /alter table quiz_steps enable row level security/)

    for (const table of ['quiz_steps', 'quiz_answers']) {
      assert.ok(
        !new RegExp(`create policy[\\s\\S]{0,200}on ${table}\\b`).test(migration),
        `une politique a ete posee sur ${table} : la correction redevient `
          + 'lisible par une requete directe',
      )
    }

    // `quizzes`, elle, est publique — et doit l'etre, pour le catalogue.
    assert.match(migration, /create policy quizzes_vitrine on quizzes/)
    assert.match(migration, /status = 'PUBLISHED' and visibility = 'PUBLIC'/)
  })

  it('les fonctions sont fermees aux trois roles', () => {
    /*
     * Supabase accorde `execute` a `anon` et `authenticated` **par nom** sur
     * toute nouvelle fonction de `public`. `revoke … from public` ne suffit
     * pas : les trois lignes sont necessaires.
     *
     * Deja vu en 0037 et 0044.
     */
    const fonctions = [
      'creer_quiz',
      'enregistrer_etape',
      'publier_quiz',
      'quiz_a_passer',
      'quiz_catalogue',
      'quiz_de_professeur',
      'quiz_pour_essai',
      'corriger_etape',
    ]

    for (const nom of fonctions) {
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

describe('un quiz se publie entier, ou pas du tout', () => {
  it('UNE ETAPE SANS REPONSE VRAIE NE SE PUBLIE PAS', () => {
    /*
     * Le defaut invisible a l'auteur.
     *
     * Il a saisi sa question, ses quatre reponses, et oublie de cocher la
     * bonne. Son ecran est complet. Le quiz part au catalogue, et chaque
     * eleve qui le passe rate cette etape quoi qu'il reponde.
     *
     * Ce n'est PAS une contrainte de table : la regle porte sur l'ensemble
     * des reponses d'une etape, et un `check` ne voit qu'une ligne. Un
     * trigger differe, lui, rendrait la saisie normale impossible — la
     * premiere reponse tapee est souvent la fausse.
     *
     * Donc la publication, et seulement elle.
     */
    const corps = corpsDe('publier_quiz')

    assert.match(
      corps,
      /not exists\s*\(\s*select 1 from quiz_answers a where a\.step_id = s\.id and a\.correcte/,
    )
    // Et une seule reponse n'est pas une question.
    assert.match(corps, /count\(\*\) from quiz_answers a where a\.step_id = s\.id\) < 2/)
    // Un quiz vide non plus.
    assert.match(corps, /v_etapes = 0/)

    // Le rang de l'etape fautive est rendu, pas son identifiant : c'est
    // « 3/5 » que le professeur a sous les yeux.
    assert.match(corps, /s\.position into v_fautive/)
    assert.match(routes, /etape \(\\d\+\)/)
  })

  it('plusieurs reponses peuvent etre vraies', () => {
    /*
     * La demande dit « celle(s) qui est/sont vraie(s) ». Un booleen par
     * reponse l'exprime ; un `correct_answer_id` sur l'etape ne
     * l'exprimerait pas, et s'en apercevoir apres coup voudrait dire migrer
     * des donnees — la chose la plus chere a faire tard.
     */
    assert.match(migration, /correcte {2}boolean not null default false/)
    assert.ok(
      !/correct_answer_id/.test(migration),
      'le modele ne porte plus qu’une seule bonne reponse par etape',
    )
  })

  it('l’etape et ses reponses tiennent dans une transaction', () => {
    /*
     * Une etape sans ses reponses est une etape que personne ne peut passer.
     * PostgREST n'a pas de transaction : en deux appels, une coupure entre
     * les deux laisse exactement cela en base, et rien ne le signale.
     */
    const corps = corpsDe('enregistrer_etape')
    assert.match(corps, /insert into quiz_steps/)
    assert.match(corps, /insert into quiz_answers/)

    // Et la route n'ecrit rien elle-meme.
    assert.match(routes, /rpc\('enregistrer_etape'/)
    assert.ok(!routes.includes("from('quiz_steps')"))
  })

  it('et renvoyer deux fois la meme etape ne la duplique pas', () => {
    /*
     * Une main qui glisse sur « Continuer », un reseau qui repond en retard.
     *
     * Les reponses sont effacees avant d'etre reecrites, et pas mises a jour
     * par rang : le professeur qui revient sur une etape peut en avoir
     * RETIRE une, et un `on conflict` par rang laisserait la quatrieme
     * reponse d'avant — une reponse fantome, peut-etre la vraie.
     */
    const corps = corpsDe('enregistrer_etape')
    assert.match(corps, /on conflict \(quiz_id, position\) do update/)
    assert.match(corps, /delete from quiz_answers where step_id = v_etape/)
  })
})

describe('ce que les croquis demandent, et que le code doit porter', () => {
  it('dix secondes par defaut, et jamais zero', () => {
    /*
     * Six secondes au croquis, dix depuis le 15/11.
     *
     * Les bornes sont la pour un cas banal — un champ de saisie laisse taper
     * 0, et une etape de zero seconde est un quiz qu'on ne peut pas passer.
     * Le refus est a la fois dans le schema de la route et dans la table :
     * la route pour le message, la table pour que ce soit vrai.
     *
     * --- Pourquoi 0062 garde son six -----------------------------------
     *
     * Une migration appliquee ne se reecrit pas : 0062 dit ce qui a ete
     * fait, et son `default 6` est exact. Le defaut courant vit dans 0067,
     * et ce sont les bornes — elles, inchangees — qui restent lues dans
     * 0062.
     *
     * Les deux comptent, et pour des raisons differentes : la route decide
     * quand le champ n'est pas envoye du tout (l'application Android ne
     * l'envoie pas), la colonne quand l'etape entre sans passer par l'API.
     */
    assert.match(
      migration,
      /secondes {2}integer not null default 6 check \(secondes between 3 and 300\)/,
    )
    assert.match(
      defautCourant,
      /alter column secondes set default 10/,
    )
    assert.match(routes, /secondes: z\.number\(\)\.int\(\)\.min\(3\)\.max\(300\)\.default\(10\)/)
  })

  it('l’image est facultative', () => {
    /*
     * « Upload or not an Img », et sur le troisieme croquis : « If no Img
     * showing splash ». Absente, l'ecran montre un « ? » a sa place — une
     * vignette qui dit qu'il n'y en a pas, pas un vide.
     *
     * Donc la colonne est nullable, et le garde est la pour qu'un
     * `not null` ajoute par souci de proprete ne rende pas l'image
     * obligatoire.
     */
    assert.match(migration, /^\s*image_path text,\s*$/m)
    assert.ok(
      !/image_path text not null/.test(migration),
      'l’image est devenue obligatoire : les croquis la donnent facultative',
    )
  })

  it('le type est porte des maintenant', () => {
    /*
     * La demande dit « le PREMIER type est Question-reponses ». Une seule
     * valeur aujourd'hui, mais la colonne existe : un second type ajoute
     * sans elle obligerait a migrer les lignes deja ecrites.
     */
    assert.match(migration, /kind {8}text not null default 'QA' check \(kind in \('QA'\)\)/)
  })

  it('le brouillon vit en base des la premiere etape', () => {
    /*
     * Garder les etapes en memoire jusqu'a « Terminer » serait plus simple a
     * ecrire et perdrait tout si l'application se ferme. Une saisie de huit
     * etapes perdue ne se refait pas : on renonce.
     *
     * Et il faut un chemin de retour, sinon ecrire le brouillon n'aura servi
     * a rien.
     */
    assert.match(migration, /status {6}text not null default 'DRAFT'/)
    assert.match(corpsDe('quiz_de_professeur'), /where t\.user_id = p_user/)
    assert.match(routes, /app\.get\('\/teacher\/quiz'/)
  })
})

describe('l’image d’une etape', () => {
  it('LES DEUX LECTURES SIGNENT, SINON L’IMAGE N’ARRIVE JAMAIS', () => {
    /*
     * La panne dont personne ne ferait de rapport.
     *
     * `quiz_a_passer` est du SQL : elle ne peut pas signer, donc elle rend la
     * **cle** de stockage. Une cle n'est pas lisible par un telephone.
     *
     * Sans la signature, le champ arrive rempli et l'image ne s'affiche
     * jamais — et l'ecran montre alors le « ? » prevu pour l'ABSENCE
     * d'image. Un depot reussi se lit exactement comme un depot qu'on n'a
     * pas fait.
     *
     * Les deux routes doivent donc passer par le signeur. Oublier l'une des
     * deux donnerait un essai qui marche et un passage qui ne marche pas, ou
     * l'inverse — et le professeur aurait verifie son quiz.
     */
    // Trois depuis le 20/12 : l'examen blanc se lit aussi par
    // `quiz_a_passer`, au moment ou l'eleve le commence.
    const lectures = [...routes.matchAll(/rpc\('(quiz_a_passer|quiz_pour_essai)'/g)]
    assert.equal(lectures.length, 3, 'les trois lectures de quiz ont change')

    const signatures = [...routes.matchAll(/signerImagesDuQuiz\(/g)]
    assert.equal(
      signatures.length,
      // Une declaration, et trois appels (l'examen blanc, 20/12).
      4,
      'une des deux lectures rend la cle de stockage au lieu d’une adresse : '
        + 'l’image ne s’affichera jamais, et l’ecran montrera le « ? » prevu '
        + 'pour une etape sans image',
    )

    /*
     * ET LES DEUX METTENT EN FORME SELON LE TYPE (14/12).
     *
     * Meme raison que la signature, et meme piege : oublier l'une des deux
     * donnerait un essai qui melange et un passage qui ne melange pas — ou
     * l'inverse. Le professeur verifierait son quiz sur le chemin qui marche.
     *
     * Et ici l'oubli ne se voit pas du tout : un « remettre dans l'ordre »
     * servi dans l'ordre s'affiche normalement, et donne la reponse.
     */
    const miseEnForme = [...routes.matchAll(/signerImagesDuQuiz\(quizServi\(/g)]
    assert.equal(
      miseEnForme.length,
      // Le passage, l'essai, et l'examen blanc (20/12).
      3,
      'une des deux lectures sert le quiz sans le mettre en forme : l’ordre '
        + 'vrai d’un ORDER ou l’appariement d’un MATCH part au client',
    )

    // Et la cle ne part pas au client : elle ne lui sert a rien et dit
    // comment le stockage est range.
    assert.match(routes, /delete etape\.imagePath/)
  })

  it('et une signature qui echoue n’emporte pas le quiz', () => {
    /*
     * Les neuf autres etapes restent passables, et celle-la montre son « ? ».
     *
     * Mais on le journalise : c'est un defaut de notre cote, pas une etape
     * sans image, et sans cette ligne les deux seraient indistinguables
     * depuis la production — exactement la confusion que l'epreuve
     * precedente garde.
     */
    assert.match(routes, /console\.error\('\[quiz\] image non signee'/)
  })
})

describe('le catalogue', () => {
  it('LE FILTRE EST DANS LA FONCTION, PAS DANS LA POLITIQUE', () => {
    /*
     * `quiz_catalogue` est `security definer` : les politiques de `quizzes`
     * ne s'appliquent pas a l'interieur.
     *
     * Son `where status = 'PUBLISHED' and visibility = 'PUBLIC'` n'est donc
     * pas une redite de `quizzes_vitrine` — c'est **la seule** barriere de ce
     * chemin. L'oublier publierait les brouillons de tout le monde au
     * catalogue, et l'ecran aurait l'air parfaitement normal.
     */
    const corps = corpsDe('quiz_catalogue')
    assert.match(corps, /security definer/)
    assert.match(corps, /q\.status = 'PUBLISHED'/)
    assert.match(corps, /q\.visibility = 'PUBLIC'/)
  })

  it('et un niveau ne repond pas pour un autre', () => {
    /*
     * Les niveaux sont joints par des virgules, comme sur `video_courses`.
     * Un `like '%lvl_6%'` ferait repondre « lvl_6e » a une recherche de
     * « lvl_6 », et un quiz de sixieme apparaitrait en terminale.
     *
     * Les deux cotes sont donc encadres de virgules.
     */
    assert.match(
      corpsDe('quiz_catalogue'),
      /\(',' \|\| q\.level_ids \|\| ','\) like \('%,' \|\| p_niveau \|\| ',%'\)/,
    )
  })
})

/**
 * Retirer un quiz, ou le supprimer — et la difference entre les deux.
 *
 * --- Le defaut que ces tests empechent de revenir ---------------------
 *
 * `quiz_attempts.quiz_id references quizzes (id) on delete cascade`.
 *
 * Un `delete from quizzes` efface donc, sans un mot, la note de chaque
 * eleve qui a passe le quiz. Ce sont les seules traces qu'un professeur en
 * ait : `corriger_etape` est `stable` et ne garde rien, et c'est
 * exactement pour cela que 0066 a cree cette table.
 *
 * Le geste qui detruit est a un clic de celui qui range, les deux se
 * disent « enlever ce quiz » dans la tete de celui qui le fait, et rien a
 * l'ecran ne distingue un quiz passe par trente eleves d'un quiz passe par
 * personne.
 */
describe('retirer ou supprimer un quiz', () => {
  it('UNE SUPPRESSION NE PASSE PAS SUR UN QUIZ DEJA PASSE', () => {
    const corps = corpsDeuxCentSoixanteHuit('supprimer_quiz')

    // Le compte se fait sur les tentatives, et le refus est leve.
    assert.match(corps, /from quiz_attempts/)
    assert.match(corps, /raise exception 'quiz deja passe/)

    /*
     * Et le refus vient AVANT le delete, pas apres : l'ordre est tout ce
     * qui separe un garde d’un commentaire.
     */
    assert.ok(
      corps.indexOf('raise exception \'quiz deja passe') <
        corps.indexOf('delete from quizzes'),
      'le refus est pose apres la suppression : il ne protege rien',
    )
  })

  it('et elle compte des eleves, non des lignes', () => {
    /*
     * Une tentative vit par etape : « 24 tentatives » pour huit eleves sur
     * trois etapes ne veut rien dire a qui lit le message.
     */
    assert.match(
      corpsDeuxCentSoixanteHuit('supprimer_quiz'),
      /count\(distinct user_id\)/,
    )
  })

  it('retirer ne detruit rien, et ecrit HIDDEN', () => {
    const corps = corpsDeuxCentSoixanteHuit('retirer_quiz')

    assert.match(corps, /set status = 'HIDDEN'/)
    assert.ok(
      !/delete from/.test(corps),
      'le retrait supprime quelque chose : ce devait etre le geste sur',
    )
  })

  it('les deux verifient que l’appelant est l’auteur', () => {
    /*
     * `security definer` ignore les politiques : ce `if not exists` est la
     * seule barriere de ce chemin, comme dans `publier_quiz`.
     */
    for (const nom of ['retirer_quiz', 'supprimer_quiz']) {
      const corps = corpsDeuxCentSoixanteHuit(nom)
      assert.match(corps, /join teachers t on t\.id = q\.teacher_id/)
      assert.match(corps, /errcode = '42501'/)
    }
  })
})

/*
 * Le résultat d'un quiz déjà passé (24/12, migration 0107).
 *
 * C'est le second chemin par lequel la correction sort du serveur. Le premier
 * (`repondre_etape`) la rend au moment de la réponse ; celui-ci la rend plus
 * tard, donc il doit garder la même condition : seulement pour une étape que
 * CET élève a déjà répondue.
 */
describe('le resultat d’un quiz deja passe', () => {
  const migration0107 = readFileSync(
    new URL('../../supabase/migrations/0107_mon_resultat_du_quiz.sql', import.meta.url),
    'utf-8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*--.*$/gm, '')

  it('LA BONNE REPONSE NE SORT QUE POUR UNE ETAPE DEJA REPONDUE', () => {
    // La tentative de cet élève, et de lui seul, jointe à chaque étape.
    assert.match(migration0107, /left join quiz_attempts t\s+on t\.step_id = s\.id and t\.user_id = p_user/)
    // Sans tentative : aucune correction, quel que soit le type du quiz.
    const correctes = migration0107.slice(migration0107.indexOf("'correctes', case"))
    assert.match(correctes, /^'correctes', case\s+when t\.step_id is null then null/)
  })

  it('SANS AUCUNE REPONSE DE L’ELEVE, RIEN NE SORT', () => {
    // Pas même les questions : ce chemin n'est pas une seconde lecture du quiz.
    assert.match(
      migration0107,
      /where q\.id = p_quiz\s+and exists \(\s+select 1 from quiz_attempts t\s+where t\.quiz_id = q\.id and t\.user_id = p_user\s+\)/,
    )
    assert.match(routes, /if \(!data\) return c\.json\(\{ error: 'Vous n’avez pas encore passé ce quiz\.' \}, 404\)/)
  })

  it('ON NE LIT QUE SON PROPRE RESULTAT, ET PAR LA CLE DE SERVICE SEULEMENT', () => {
    const route = routes.slice(routes.indexOf("app.get('/quiz/:id/mon-resultat'"))
    assert.ok(route.length > 0 && routes.includes("app.get('/quiz/:id/mon-resultat'"), 'la route a disparu')
    // L'élève vient du jeton, jamais de l'adresse ni du corps.
    assert.match(route.slice(0, 600), /rpc\('mon_resultat_du_quiz', \{\s+p_quiz: c\.req\.param\('id'\),\s+p_user: userId,\s+\}\)/)
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.ok(
        migration0107.includes(`revoke all on function mon_resultat_du_quiz(text, uuid) from ${role};`),
        `la fonction reste ouverte à ${role}`,
      )
    }
  })

  it('LE SCORE VIENT DES TENTATIVES INSCRITES, PAS D’UN NOUVEAU CALCUL', () => {
    // La première réponse compte (0087) : le résultat relit `juste`, il ne recorrige rien.
    assert.match(migration0107, /'juste', t\.juste/)
    assert.ok(!migration0107.includes('corriger_etape'), 'le résultat recorrige une étape')
  })
})
