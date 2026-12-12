import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Ce qu'une ecole et un professeur voient de leur vitrine.
 *
 * --- Pourquoi ces chiffres existent --------------------------------------
 *
 * Le bandeau d'une ecole portait « postes pourvus », « en attente » et
 * « GNF par mois ». Retires le 25/10 : un directeur sait ce que ses contrats
 * lui coutent, il les a signes. Ce qu'il ne sait pas, c'est **si on le
 * voit**.
 *
 * Et le meme manque cote professeur : il voyait les vues de ses cours
 * (`video_courses.view_count`, 0042) mais pas les consultations de sa fiche,
 * qui sont pourtant ce qui precede une reservation.
 */

const worker = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')

/** Le fichier sans ses commentaires : une regle citee en prose ne compte pas. */
const code = worker
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')

function route(methode: string, chemin: string): string {
  const debut = code.indexOf(`app.${methode}('${chemin}'`)
  assert.ok(debut > 0, `${methode} ${chemin} introuvable`)
  const suite = code.slice(debut + 10).search(/\napp\.(get|post|patch|delete)\(/)
  return suite === -1 ? code.slice(debut) : code.slice(debut, debut + 10 + suite)
}

describe('les trois compteurs s ecrivent sous le jeton du lecteur', () => {
  /*
   * **Le point le plus important de ce fichier.**
   *
   * Les trois fonctions de 0046 lisent `auth.uid()` pour savoir qui regarde.
   * Appelees avec la cle de service, `auth.uid()` est nul : elles rendent
   * `false` et ne comptent rien, **sans lever**.
   *
   * C'est le defaut que 0037 et 0044 ont introduit sur `redeem_shop_item` et
   * `enregistrer_affichage`, et qui a casse la boutique a points et le
   * compteur « Affichages » pendant des semaines sans qu'aucune epreuve ne le
   * dise. `_lib/roles-appelants.test.ts` le garde en general ; ici on fige
   * les trois nouvelles.
   */
  for (const [chemin, fonction] of [
    ['/institutions/:id/profile-view', 'enregistrer_vue_ecole'],
    ['/teachers/:id/profile-view', 'enregistrer_vue_prof'],
    ['/promotions/:id/click', 'enregistrer_clic'],
  ]) {
    it(`${chemin} appelle ${fonction} avec asUser`, () => {
      const bloc = route('post', chemin)
      assert.match(bloc, /asUser\(tokenOf\(c\)\)\.rpc\(/)
      assert.match(bloc, new RegExp(`'${fonction}'`))
      assert.doesNotMatch(
        bloc,
        /asService\(\)/,
        'sous la cle de service, auth.uid() est nul : la fonction rendrait '
          + 'false et le compteur resterait a zero, sans erreur',
      )
    })

    it(`${chemin} refuse un visiteur sans compte`, () => {
      // Decide le 25/10 : « un visiteur sans compte ne compte pas ». On
      // refuse dans la route plutot que de laisser la fonction rendre
      // `false`, pour que le client sache que son appel n'avait pas lieu.
      assert.match(route('post', chemin), /if \(!userId\) return c\.json/)
    })
  }

  it('et un deuxieme appel le meme jour n est pas une erreur', () => {
    /*
     * `counted: false` et non un 409. La personne avait deja ouvert la fiche
     * aujourd'hui : l'ecran n'a rien a corriger, et un code d'erreur le
     * ferait reessayer.
     */
    for (const chemin of [
      '/institutions/:id/profile-view',
      '/teachers/:id/profile-view',
      '/promotions/:id/click',
    ]) {
      assert.match(route('post', chemin), /counted: data === true/)
    }
  })
})

describe('les cinq chiffres d une ecole', () => {
  const stats = route('get', '/institutions/stats')

  it('reserve a un etablissement', () => {
    assert.match(stats, /institutionIdOf\(userId\)/)
    assert.match(stats, /Reserve a un etablissement/)
  })

  it('la fenetre est nommee une fois, et rendue au client', () => {
    /*
     * `windowDays` dans la reponse : l'ecran ecrit « sur 30 jours » a partir
     * de ce chiffre plutot que de le retaper. Le jour ou la fenetre change,
     * la phrase suit — sinon elle mentirait, et une legende qui ment sur un
     * chiffre le rend inutilisable.
     */
    assert.match(code, /const FENETRE_JOURS = 30/)
    assert.match(stats, /windowDays: FENETRE_JOURS/)
    assert.match(stats, /FENETRE_JOURS \* 86_400_000/)
  })

  it('LES NOUVEAUX ELEVES SONT COMPTES OU ILS ARRIVENT', () => {
    /*
     * --- Cette epreuve gardait un chiffre qui valait toujours zero ------
     *
     * Elle exigeait `enrolment_requests` avec `status = 'ACCEPTED'`, et son
     * raisonnement etait bon : mieux vaut compter les inscriptions acceptees
     * que les demandes recues, parce qu'une ecole qui lit « douze » et n'en
     * voit arriver que trois ne croit plus aucun des cinq chiffres.
     *
     * **Mais sa premisse etait fausse.** Rien ne peut creer une ligne dans
     * `enrolment_requests` : les seules routes qui l'ecrivent ne sont
     * appelees par aucun client, sur aucune des deux applications. La tuile
     * « Nouveaux eleves » ne pouvait donc **jamais** dire autre chose que
     * zero, et cette epreuve passait au vert en le garantissant.
     *
     * Et le pire n'est pas le zero : une ecole qui venait d'importer trente
     * eleves par la page de configuration le lisait juste apres. Le chiffre
     * ne manquait pas d'information — il contredisait ce qu'elle venait de
     * faire, et on en conclut que l'import a echoue.
     *
     * Le compte lit donc la table ou les eleves arrivent reellement.
     */
    assert.match(stats, /from\('institution_class_students'\)/)
    assert.match(stats, /institution_classes!inner\(institution_id\)/)
    assert.match(stats, /\.gte\('created_at', depuis\)/)

    /*
     * Les `INVITED` comptent, et ce n'est pas une facilite.
     *
     * Un eleve inscrit par son ecole EST un eleve nouveau pour elle, qu'il
     * ait deja ouvert l'application ou non. Ne compter que les `ACTIVE`
     * ramenerait le meme defaut en plus discret : un chiffre qui reste a zero
     * pendant que le travail est fait.
     *
     * `ENDED` est exclu — un eleve parti n'est pas une arrivee.
     */
    assert.match(stats, /\.neq\('status', 'ENDED'\)/)
    assert.ok(
      !/\.eq\('status', 'ACTIVE'\)/.test(stats),
      'le compte exclut les eleves invites : il restera a zero tant qu’ils '
        + 'n’ouvrent pas l’application, pendant que l’ecole les a bien '
        + 'inscrits',
    )
  })

  it('et il ne compte plus une table que rien ne remplit', () => {
    /*
     * Le garde de l'ancien defaut, dans l'autre sens.
     *
     * `enrolment_requests` existe depuis la migration `0004` et n'a jamais
     * eu d'ecran. Y revenir — parce que le nom est plus joli, ou parce qu'une
     * relecture trouve le nouveau compte bizarre — ramenerait un chiffre
     * structurellement nul.
     *
     * Le jour ou ces inscriptions auront un ecran, cette epreuve tombera, et
     * ce sera le bon moment pour en reparler.
     */
    assert.ok(
      !/from\('enrolment_requests'\)/.test(stats),
      'les chiffres d’une ecole comptent `enrolment_requests`, que rien ne '
        + 'remplit : la tuile ne pourra jamais dire autre chose que zero',
    )
  })

  it('les nouveaux professeurs sont les contrats du mois', () => {
    assert.match(stats, /from\('work_contracts'\)/)
    assert.match(stats, /\.gte\('created_at', depuis\)/)
  })

  it('les vues et les clics comptent les campagnes terminees aussi', () => {
    /*
     * Pas de `.eq('status', 'ACTIVE')` sur cette lecture : une campagne
     * terminee a quand meme ete vue, et l'ecole l'a payee. La masquer
     * ferait baisser un total d'un mois sur l'autre sans raison visible.
     */
    const promos = stats.slice(stats.indexOf("from('promotions')"))
    const jusquAuProchain = promos.slice(0, promos.indexOf('),'))
    assert.match(jusquAuProchain, /views, click_count/)
    assert.doesNotMatch(jusquAuProchain, /status/)
  })
})

describe('les deux chiffres d un professeur', () => {
  const stats = route('get', '/teachers/stats')

  it('reserve a un professeur', () => {
    assert.match(stats, /teacherIdOf\(userId\)/)
    assert.match(stats, /Reserve a un professeur/)
  })

  it('la somme des vues de cours se fait sur le serveur', () => {
    /*
     * Et non sur le telephone : il ne connait que les cours qu'il a en
     * cache. Un total calcule dessus serait plus bas que la realite — donc
     * faux **au detriment du professeur**, qui est paye a la vue. C'est le
     * sens de l'erreur qui compte ici, pas sa taille.
     */
    assert.match(stats, /from\('video_courses'\)/)
    assert.match(stats, /\.eq\('teacher_id', teacherId\)/)
    assert.match(stats, /reduce\(\(n, v\) => n \+ \(v\.view_count \?\? 0\)/)
  })
})

describe('une mise en avant est privee par defaut', () => {
  it('le schema le decide, et non la route', () => {
    /*
     * `.default('PRIVATE')` et non `.optional()` : un champ absent prend la
     * valeur sure, et la route n'a pas a se souvenir de choisir. Deux
     * endroits decident — ici et le `default` de la colonne — et tous les
     * deux decident de cacher.
     */
    const schema = code.slice(code.indexOf('const promotionSchema = z.object({'))
    const bloc = schema.slice(0, schema.indexOf('})'))
    assert.match(bloc, /visibility: z\.enum\(\['PRIVATE', 'PUBLIC'\]\)/)
    assert.match(bloc, /\.default\('PRIVATE'\)/)
    assert.doesNotMatch(
      bloc,
      /visibility[^\n]*optional\(\)/,
      'un champ absent laisserait la route choisir, et un defaut qui publie '
        + 'se decouvre trop tard',
    )
  })

  it('et la valeur recue est bien ecrite', () => {
    assert.match(route('post', '/promotions'), /visibility: recu\.data\.visibility/)
  })
})

describe('le flux respecte la portee', () => {
  const flux = route('get', '/promotions/feed')

  it('sans relation, il ne sert que les publiques', () => {
    assert.match(flux, /\.eq\('visibility', 'PUBLIC'\)/)
  })

  it('avec relations, il ajoute celles de ses ecoles', () => {
    assert.match(flux, /ecolesDeMesRelations\(service, userId\)/)
    assert.match(flux, /visibility\.eq\.PUBLIC,institution_id\.in\./)
  })

  it('une demande en attente n ouvre aucune porte', () => {
    /*
     * Une famille qui a ecrit a six ecoles n'est pas dans la confidence des
     * six. Seule une inscription **acceptee** et un contrat **actif** font
     * une relation : les deux ont une ligne en base, rien n'est devine.
     */
    const aide = code.slice(code.indexOf('async function ecolesDeMesRelations'))
    const corps = aide.slice(0, aide.indexOf('\n}'))
    assert.match(corps, /\.eq\('status', 'ACTIVE'\)/)
    assert.match(corps, /\.eq\('status', 'ACCEPTED'\)/)
    assert.doesNotMatch(corps, /'SENT'|'VIEWED'|'PENDING'/)
  })
})
