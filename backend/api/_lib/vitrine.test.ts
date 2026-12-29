import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * La vitrine des cours video, et ce qu'elle ne doit jamais rendre.
 *
 * --- Pourquoi ce fichier existe -------------------------------------------
 *
 * Deux routes nouvelles rendent un cours a **qui ne l'a pas achete** :
 * `/courses` et `/courses/:id/detail`. Elles passent par la cle de service,
 * donc RLS ne les arrete pas — c'est tout leur objet, puisque
 * `course_chapters` et `course_items` sont fermees aux non-acheteurs depuis la
 * migration 0010.
 *
 * Ce qui protege le contenu n'est donc plus la base : c'est la **liste de
 * colonnes** de ces deux requetes. Un `select('*')` y donnerait le cours
 * entier, gratuitement, a n'importe qui — et rien ne leverait.
 *
 * C'est exactement la raison pour laquelle la bande-annonce est un decoupage
 * et non un lecteur qui s'arrete : « ce qu'on y gagnerait n'est pas une
 * capture d'ecran, c'est le cours entier ».
 */

const worker = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')

/** Le source sans ses commentaires : un exemple en commentaire ne compte pas. */
const code = worker
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')

/** Le corps d'une route, de sa declaration a la suivante. */
function route(chemin: string): string {
  const debut = code.indexOf(`app.get('${chemin}'`)
  assert.ok(debut > 0, `${chemin} introuvable`)
  const suite = code.slice(debut + 10).search(/\napp\.(get|post|patch|delete)\(/)
  return suite === -1 ? code.slice(debut) : code.slice(debut, debut + 10 + suite)
}

/**
 * Ce qui donne acces a une video, et ne doit jamais sortir de ces routes.
 *
 * `provider_video_id` est l'identifiant chez Cloudflare : avec lui on demande
 * une adresse de lecture. `storage_path` est le fichier chez R2.
 */
const SOURCES = ['provider_video_id', 'storage_path', 'video_paths']

describe('la vitrine ne rend aucune source lisible', () => {
  for (const chemin of ['/courses', '/courses/:id/detail']) {
    it(`${chemin} ne cite aucune colonne de source`, () => {
      const corps = route(chemin)
      for (const colonne of SOURCES) {
        assert.doesNotMatch(
          corps,
          new RegExp(colonne),
          `${chemin} rend « ${colonne} » : le cours entier devient gratuit, ` +
            'et la bande-annonce ne sert plus a rien',
        )
      }
    })

    it(`${chemin} choisit ses colonnes, et ne prend pas tout`, () => {
      /*
       * `select('*')` est la facon dont cette fuite arrivera : quelqu'un
       * ajoutera une colonne a la fiche, trouvera la liste penible, et
       * remplacera. Le jour ou une colonne de source naitra, elle sortira.
       */
      const corps = route(chemin)
      assert.doesNotMatch(
        corps,
        /\.select\(\s*['"`]\*/,
        `${chemin} prend toutes les colonnes : toute colonne ajoutee demain ` +
          'sortira sans que personne ne le decide',
      )
    })
  }

  it('la fiche nomme explicitement ce qu’elle lit des elements', () => {
    // Les titres et les durees, et rien d'autre. C'est la table des matieres,
    // pas le livre.
    const corps = route('/courses/:id/detail')
    assert.match(
      corps,
      /\.select\('id, chapter_id, kind, title, position, duration_seconds'\)/,
    )
  })
})

describe('les deux chemins vers le programme disent la meme chose', () => {
  /*
   * Il y en a deux, et c'est assume.
   *
   * Le site lit la vue `course_item_titles` (migration 0010), accordee a
   * `anon` : elle n'expose que l'identifiant, le chapitre, le genre, le titre,
   * la duree et le rang, pour les cours en vente.
   *
   * Le telephone lit `/courses/:id/detail`, parce qu'il n'a aucun chemin de
   * lecture Supabase pour les cours — son catalogue passe par ce Worker.
   *
   * Ce qui doit rester vrai : les deux rendent **les memes colonnes**. Si la
   * vue en gagne une que la route ignore, le site montre quelque chose que le
   * telephone ne montre pas, et personne ne le verra — chaque cote affichera
   * une liste, et elle aura l'air complete. C'est exactement le defaut qui a
   * rendu les deux catalogues disjoints.
   */
  const migration = readFileSync(
    new URL('../../supabase/migrations/0010_course_content.sql', import.meta.url),
    'utf-8',
  ).replace(/\r\n/g, '\n')

  /** Les colonnes de la vue publique, dans l'ordre de sa declaration. */
  function colonnesDeLaVue(): string[] {
    const debut = migration.indexOf('create or replace view course_item_titles')
    assert.ok(debut > 0, 'la vue course_item_titles a disparu')
    const corps = migration.slice(
      migration.indexOf('select', debut) + 'select'.length,
      migration.indexOf('from course_items', debut),
    )
    return corps
      .split(',')
      .map((ligne) => ligne.trim().replace(/^ci\./, ''))
      .filter((nom) => nom !== '')
  }

  /** Les colonnes que la route lit sur `course_items`. */
  function colonnesDeLaRoute(): string[] {
    const corps = route('/courses/:id/detail')
    const m = /from\('course_items'\)[\s\S]*?\.select\('([^']+)'\)/.exec(corps)
    assert.ok(m, 'la route ne lit plus course_items par un select nomme')
    return m[1].split(',').map((nom) => nom.trim())
  }

  it('la vue et la route exposent le meme ensemble', () => {
    const vue = new Set(colonnesDeLaVue())
    const routeColonnes = new Set(colonnesDeLaRoute())

    assert.ok(vue.size >= 5, `la vue ne lit presque rien : ${[...vue]}`)

    const manquantes = [...vue].filter((nom) => !routeColonnes.has(nom))
    const enTrop = [...routeColonnes].filter((nom) => !vue.has(nom))

    assert.deepEqual(
      manquantes,
      [],
      'la vue publique expose ces colonnes et la route du telephone non : ' +
        'le site montre quelque chose que le telephone cache',
    )
    assert.deepEqual(
      enTrop,
      [],
      'la route du telephone expose ces colonnes et la vue publique non : ' +
        'verifiez qu aucune ne donne acces a la video',
    )
  })

  it('aucune des deux ne sort du cadre d un cours en vente', () => {
    // La vue filtre sur `status = 'PUBLISHED'` ; la route doit le faire
    // aussi, sans quoi un brouillon se lirait par un chemin et pas par
    // l'autre.
    assert.match(migration, /where v\.status = 'PUBLISHED'/)
    assert.match(route('/courses/:id/detail'), /PUBLISHED/)
  })
})

describe('la vitrine ne montre que ce qui est en vente', () => {
  for (const chemin of ['/courses', '/courses/:id/detail']) {
    it(`${chemin} filtre sur PUBLISHED`, () => {
      // Un brouillon n'a pas de vitrine : il n'appartient qu'a son auteur, et
      // le montrer reviendrait a publier a sa place.
      assert.match(route(chemin), /PUBLISHED/)
    })
  }

  it('la liste est bornee', () => {
    /*
     * Sans borne, la route grossit avec le catalogue sans que personne ne
     * s'en apercoive : elle restera rapide pendant deux ans, puis rendra
     * quatre mille cours sur une connexion guineenne.
     *
     * --- Pourquoi cette assertion a change le 25/10 ---------------------
     *
     * Elle cherchait `.limit(100)`, c'est-a-dire **la forme** de la borne et
     * non son existence. Elle etait donc verte en gardant exactement ce qui
     * posait probleme : une borne que personne ne pouvait demander plus
     * petite, et au-dela de laquelle un cours disparaissait en silence.
     *
     * Une garde qui fige une valeur empeche de la corriger ; une garde qui
     * exige une borne laisse choisir laquelle. C'est la seconde qu'on veut,
     * et la premiere qu'on ecrit par reflexe.
     *
     * Le detail de la pagination est eprouve plus bas, dans « la vitrine se
     * demande par page ».
     */
    assert.match(
      route('/courses'),
      /\.limit\(/,
      'la vitrine n a plus aucune borne : elle rendra tout le catalogue',
    )
  })
})

describe('« achete » vient de la base, pas du client', () => {
  it('la vitrine se lit sans compte, et personne n’a rien achete', () => {
    /*
     * `coursAchetesPar` rend un ensemble vide sans `userId`. C'est le bon
     * defaut : la vitrine doit se lire sans se connecter, et un `purchased`
     * a vrai par defaut ouvrirait le lecteur a tout le monde.
     */
    const fonction = code.slice(code.indexOf('async function coursAchetesPar'))
    assert.match(fonction, /if \(!userId \|\| ids\.length === 0\) return new Set\(\)/)
  })

  it('elle lit course_purchases, et l’élève appelant', () => {
    const fonction = code.slice(
      code.indexOf('async function coursAchetesPar'),
      code.indexOf('function ficheCourte'),
    )
    assert.match(fonction, /from\('course_purchases'\)/)
    // `parent_id` jusqu'au 30/10 : la colonne s'appelle `student_id`
    // depuis 0064, ou la table `parents` est devenue `students`.
    assert.match(fonction, /\.eq\('student_id'/)
  })
})

describe('le net est calcule par le serveur', () => {
  it('avec le taux du serveur, et non par le client', () => {
    /*
     * Le taux vivait a quatre endroits qui ne se parlaient pas, et trois
     * disaient 0,20 quand le quatrieme disait 0,30. Le serveur tranche : si
     * le telephone calculait, il pourrait annoncer « il vous revient
     * 40 000 » sur une vente qui en rend 35 000.
     */
    const fonction = code.slice(code.indexOf('function ficheCourte'))
    assert.match(fonction, /Math\.round\(prix \* \(1 - COURSE_COMMISSION\)\)/)
  })
})

describe('la vitrine se demande par page', () => {
  /**
   * Le corps de `GET /courses`, commentaires retires.
   *
   * Les commentaires de cette route nomment forcement `.limit(100)` pour
   * expliquer son retrait : une garde qui leve sur sa propre justification
   * apprend a desactiver les gardes.
   */
  const route = (() => {
    const debut = code.indexOf("app.get('/courses', async (c) => {")
    assert.ok(debut > 0, 'GET /courses introuvable')
    const suite = code.slice(debut + 10).search(/\napp\.(get|post|patch|delete)\(/)
    return code.slice(debut, suite === -1 ? undefined : debut + 10 + suite)
  })()

  it('la borne n’est plus ecrite en dur', () => {
    /*
     * --- Le defaut, et pourquoi il etait muet --------------------------
     *
     * `.limit(100)`, en dur. **Aucun client n'envoyait jamais `limit`** : le
     * telephone recevait donc cent lignes avec leurs jointures pour en
     * afficher dix, sur une connexion guineenne.
     *
     * Et surtout : le cent-unieme cours publie aurait disparu de la vitrine,
     * en silence. Un professeur aurait paye, publie, et n'aurait jamais
     * figure nulle part — sans un mot a l'ecran ni dans un journal.
     */
    assert.doesNotMatch(
      route,
      /\.limit\(100\)/,
      'la borne en dur est revenue : le cent-unieme cours redevient '
        + 'invisible, en silence',
    )
    assert.match(route, /const PAGE_MAX = 100/)
    assert.match(route, /const PAGE_PAR_DEFAUT = 20/)
    assert.match(route, /Math\.min\(demande, PAGE_MAX\)/)
  })

  it('un curseur, et non un decalage', () => {
    /*
     * La liste est ordonnee par `created_at` descendant. Un cours publie
     * entre deux pages decalerait tout un `offset` : l'usager verrait deux
     * fois la meme ligne, ou en sauterait une — et ce genre de defaut passe
     * pour une impression.
     */
    assert.match(route, /c\.req\.query\('before'\)/)
    assert.doesNotMatch(
      route,
      /\.range\(|offset/,
      'un decalage a remplace le curseur : la pagination sautera des lignes',
    )

    /*
     * Et depuis le 26/10, le curseur porte **les deux colonnes de l'ordre**.
     *
     * Cette epreuve cherchait `.lt('created_at', avant)` en clair. C'etait
     * juste tant que l'ordre tenait a une seule colonne — le lot 6 en a
     * ajoute une seconde (`visibility`), et un curseur sur la seule date
     * ferait apparaitre un cours prive de la page 1 avant un cours public de
     * la page 2.
     *
     * La forme et ses cas de frontiere vivent dans `vitrine-ordre.test.ts`.
     * Ici on verifie seulement que la route passe bien par ce module, et non
     * qu'elle a refait le filtre a la main.
     */
    assert.match(route, /lireCurseur\(c\.req\.query\('before'\)\)/)
    assert.match(route, /filtreApres\(curseur\)/)
  })

  it('la suite se sait sans un second appel', () => {
    // Une ligne de plus que demandee : sa presence seule dit qu'il y en a
    // d'autres. Un `count` exact couterait une seconde requete pour une
    // information dont l'ecran n'a pas besoin.
    assert.match(route, /\.limit\(taille \+ 1\)/)
    assert.match(route, /const suite = brut\.length > taille/)
    assert.match(route, /brut\.slice\(0, taille\)/)
  })

  it('et la ligne excedentaire ne part pas au client', () => {
    /*
     * Elle sert a compter, pas a afficher. L'envoyer donnerait vingt-et-une
     * cartes pour une page de vingt, et le defaut ne se verrait qu'en les
     * comptant a la main.
     */
    assert.match(route, /courses: lignes\.map/)
    assert.doesNotMatch(route, /courses: brut\.map/)
  })

  it('le curseur suivant est explicite, meme quand il n’y en a pas', () => {
    /*
     * `null` et non absent : un client qui lit un champ manquant ne sait pas
     * s'il est au bout de la liste ou si le serveur a change de forme.
     */
    assert.match(route, /nextBefore: suite/)
    assert.match(route, /: null,/)
  })
})

describe('la vitrine a une vignette, tiree de la video', () => {
  /**
   * Le corps de `GET /courses/:id/cover`, commentaires retires.
   */
  const cover = (() => {
    const debut = code.indexOf("app.get('/courses/:id/cover'")
    assert.ok(debut > 0, 'GET /courses/:id/cover introuvable')
    const suite = code.slice(debut + 10).search(/\napp\.(get|post|patch|delete)\(/)
    return code.slice(debut, suite === -1 ? undefined : debut + 10 + suite)
  })()

  it('elle redirige, elle ne relaie pas les octets', () => {
    /*
     * Relayer ferait passer chaque image par le Worker, qui facture au temps
     * de calcul, pour un fichier que Cloudflare sert deja mieux que nous
     * depuis son reseau.
     */
    // Une redirection écrite à la main depuis le 29/12, pour être gardée au
    // bord du réseau : c'est toujours une 302 vers la capture de Stream.
    assert.match(cover, /status: 302,\s*headers: \{ Location: lecture\.thumbnail/)
    assert.doesNotMatch(
      cover,
      /arrayBuffer|\.body|fetch\(/,
      'la route relaie les octets : chaque image devient du temps de calcul',
    )
  })

  it('elle prend la premiere video **prete**', () => {
    /*
     * `provider_status = 'READY'` : une video en transfert n'a pas encore de
     * capture, et la demander rendrait un 404 pendant les minutes ou le
     * professeur regarde justement son cours apparaitre.
     */
    assert.match(cover, /\.eq\('provider_status', 'READY'\)/)
    assert.match(cover, /\.not\('provider_video_id', 'is', null\)/)
    assert.match(cover, /\.order\('position', \{ ascending: true \}\)/)
  })

  it('elle est publique, comme le titre et le prix', () => {
    /*
     * C'est une vitrine : la couverture d'un cours en vente se voit sans
     * compte, et c'est ce qui donne envie de l'acheter. Le jeton signe ne
     * donne acces qu'a cette image, jamais au flux video — qui a sa propre
     * route et son propre jeton.
     */
    assert.doesNotMatch(
      cover,
      /if \(!userId\)/,
      'la vignette demande un compte : un visiteur verrait des tuiles vides, '
        + 'et c est precisement lui qu il faut convaincre',
    )
  })

  it('le cache est court, et pour une raison', () => {
    /*
     * Dix minutes. Une redirection mise en cache une heure survivrait au
     * remplacement de la video par le professeur : la vitrine montrerait
     * l'ancien cours, et il n'aurait aucun moyen de le corriger.
     */
    assert.match(cover, /max-age=600/)
  })

  it('un echec rend 404, et non 500', () => {
    /*
     * Pour un client qui charge une image, les deux se valent — il n'affiche
     * rien. Mais un 500 remplirait les journaux d'une alerte pour une
     * couverture manquante, qui n'est pas une panne.
     */
    assert.match(cover, /'Vignette indisponible\.' \}, 404/)
    assert.doesNotMatch(cover, /\}, 500\)/)
  })

  it('et la liste la propose sans la stocker', () => {
    /*
     * Rien n'est range dans R2. Une vignette stockee aurait demande de la
     * regenerer quand le professeur remplace sa video, et personne n'y
     * penserait : la couverture montrerait l'ancien cours.
     *
     * La condition `trailer_status === 'READY'` est un raccourci assume : une
     * bande-annonce n'existe que si une video a ete prete, donc c'est le
     * signe le moins cher qu'il y a quelque chose a capturer. Sans elle,
     * chaque tuile d'un cours sans video irait chercher un 404.
     */
    const faconneur = code.slice(code.indexOf('function ficheCourte'))

    /*
     * --- Pourquoi l assertion porte sur l expression entiere -----------
     *
     * La premiere version cherchait `trailer_status === 'READY'` dans tout
     * le faconneur. Elle etait **verte en retirant la garde** : la meme
     * comparaison apparait quelques lignes plus bas, pour le champ
     * `trailerReady`. L epreuve matchait la mauvaise occurrence.
     *
     * Une garde qui passe sur la presence d un mot ailleurs dans le fichier
     * ne garde rien, et elle rassure. On exige donc l expression composee,
     * ou la condition et l adresse sont liees.
     */
    assert.match(
      faconneur,
      /cover_path\s*\?\?\s*\(origine !== '' && cours\.trailer_status === 'READY'/,
      'la condition de la vignette a change de forme, ou la garde de '
        + 'disponibilite a disparu : chaque tuile d un cours sans video ira '
        + 'chercher un 404',
    )
    assert.match(faconneur, /\/courses\/\$\{cours\.id as string\}\/cover/)
  })

  it('et elle vient du domaine interroge', () => {
    /*
     * Le Worker repond sur `eduquali-api.abder4it.workers.dev` et sur
     * `eduquali.com`. Une adresse ecrite en dur en servirait une seule, et
     * les images du site viendraient alors d'un autre domaine — ce que la
     * politique de contenu d'un navigateur peut refuser.
     */
    assert.match(code, /const origine = new URL\(c\.req\.url\)\.origin/)
    // Un quatrieme argument depuis le 26/10 : les professeurs dont
    // l'appelant peut ouvrir les cours prives. On verifie que l'origine est
    // toujours passee, sans figer le nombre d'arguments — ce qui ferait
    // casser cette epreuve a chaque ajout sans rien garder de plus.
    assert.match(code, /ficheCourte\(cours, achetes, origine/)
  })
})
