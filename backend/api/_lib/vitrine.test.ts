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
     */
    assert.match(route('/courses'), /\.limit\(100\)/)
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

  it('elle lit course_purchases, et le parent de l’appelant', () => {
    const fonction = code.slice(
      code.indexOf('async function coursAchetesPar'),
      code.indexOf('function ficheCourte'),
    )
    assert.match(fonction, /from\('course_purchases'\)/)
    assert.match(fonction, /\.eq\('parent_id'/)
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
