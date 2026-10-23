import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Les compteurs d'une video, et ce qu'une vue vaut.
 *
 * --- Pourquoi ce fichier existe -------------------------------------------
 *
 * Le lot 6 paie 10 000 GNF pour 1 000 vues. Une vue est donc une unite de
 * compte monetaire, et sa definition — au moins trente secondes, une par
 * personne et par jour — doit vivre la ou elle ne peut pas etre oubliee.
 *
 * Une regle ecrite dans la route se contourne en ajoutant une deuxieme route.
 * Une regle ecrite dans le schema ne se contourne pas : elle refuse la ligne.
 * Ces epreuves verifient que la regle est DANS LE SCHEMA, et que le Worker en
 * annonce la meme valeur.
 */

const migration = readFileSync(
  new URL('../../supabase/migrations/0042_compteurs_video.sql', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')

const worker = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')

/** Le source sans ses commentaires : un exemple en commentaire ne compte pas. */
const code = worker
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')

/** Le SQL sans ses commentaires, pour la meme raison. */
const sql = migration.replace(/^\s*--.*$/gm, '')

describe('une vue vaut au moins trente secondes', () => {
  it('le seuil est une contrainte de colonne, pas un `if`', () => {
    /*
     * `check (seconds >= 30)` sur `course_views`. Le `if` de la route dit
     * « pas encore » a un client honnete ; la contrainte dit non a tout le
     * monde, y compris a un futur appel qui aurait oublie le seuil.
     */
    assert.match(
      sql,
      /seconds\s+integer not null check \(seconds >= 30\)/,
      'le seuil n’est plus dans le schema : une vue de deux secondes ' +
        'entrerait, et elle serait payee',
    )
  })

  it('le Worker annonce le meme seuil', () => {
    const seuil = /const VUE_SECONDES = (\d+)/.exec(code)?.[1]
    assert.equal(
      Number(seuil),
      30,
      'le Worker et le schema ne diront pas la meme chose : le client ' +
        'signalerait des vues que la base refuse, en silence',
    )
  })

  it('le mobile annonce le meme seuil', () => {
    const mobile = readFileSync(
      new URL(
        '../../../frontend/mobile/lib/domain/usecases/vue_comptee.dart',
        import.meta.url,
      ),
      'utf-8',
    )
    const seuil = /seuilSecondes = (\d+)/.exec(mobile)?.[1]
    assert.equal(
      Number(seuil),
      30,
      'le telephone compterait a un autre seuil que le serveur : il ' +
        'signalerait des vues refusees, ou en manquerait',
    )
  })
})

describe('une vue par personne et par jour', () => {
  it('l’unicite est une cle primaire, pas une convention', () => {
    /*
     * Sans elle, il faudrait verifier avant d'inserer — et deux lectures
     * simultanees passeraient toutes les deux la verification. La cle
     * primaire refuse la seconde, et la route lit le code 23505.
     */
    assert.match(
      sql,
      /primary key \(course_id, viewer_id, viewed_on\)/,
      'une meme personne pourrait compter cent vues sur un cours en une ' +
        'journee, et chacune serait payee',
    )
  })

  it('la route traite le doublon comme un cas normal', () => {
    // Un deuxieme appel le meme jour est ce que fait un client honnete : il
    // rappelle a chaque lecture plutot que de tenir un registre. Un 500 sur
    // ce cas remplirait les logs de pannes qui n'en sont pas.
    assert.match(code, /'23505'/)
    assert.match(code, /deja-vue-aujourd-hui/)
  })

  it('le jour est en UTC, et la migration dit pourquoi', () => {
    // Conakry est sur UTC : la frontiere de journee de la base est celle de
    // la personne qui regarde. C'est une chance, pas une approximation — et
    // le commentaire est ce qui le rappellera le jour d'un second fuseau.
    assert.match(sql, /viewed_on\s+date not null default \(now\(\) at time zone 'UTC'\)::date/)
    assert.match(migration, /Conakry est sur UTC/)
  })
})

describe('la lecture groupee', () => {
  const route = code.slice(
    code.indexOf("app.get('/courses/counters'"),
    code.indexOf("app.post('/courses/:id/like'"),
  )

  it('elle existe, et avant la route du j’aime', () => {
    assert.ok(route.length > 0, 'la lecture groupee a disparu')
  })

  it('elle borne le nombre d’identifiants', () => {
    /*
     * Sans borne, `?ids=` avec dix mille identifiants ferait un `IN` de dix
     * mille elements avec la cle de service, depuis le navigateur, sans
     * compte. Ce n'est pas une fuite — les totaux sont la vitrine — mais
     * c'est une facon de faire travailler la base gratuitement.
     */
    assert.match(route, /\.slice\(0, 50\)/)
  })

  it('elle ne rend que les cours en vente', () => {
    // Un brouillon n'a pas de vitrine : ses compteurs ne regardent que son
    // auteur, et cette route ne demande aucun compte.
    assert.match(route, /\.eq\('status', 'PUBLISHED'\)/)
  })

  it('elle rend un booleen, et non l’etat brut de l’extrait', () => {
    /*
     * `trailer_status` vaut TRANSFERRING, READY ou FAILED. Le rendre
     * inviterait le client a traiter les trois differemment, alors qu'il n'y
     * a qu'une question : y a-t-il quelque chose a jouer.
     *
     * Et un client qui compare des chaines finirait par en oublier une — un
     * fil qui affiche une vignette pour un extrait en cours de decoupage
     * donne un lecteur qui ne demarre pas.
     */
    assert.match(route, /extraitPret: \w+\.trailer_status === 'READY'/)
    assert.doesNotMatch(
      route,
      /trailer_status:/,
      'l’etat brut sort de la route : le client va le comparer a la main',
    )
  })

  it('le telephone demande bien les compteurs, faute de synchronisation', () => {
    /*
     * `video_courses` n'est PAS dans le `WRITABLE` de `sync.ts` : la copie
     * locale du telephone ne vient jamais du serveur. Les compteurs ajoutes a
     * sa base resteraient a zero pour toujours, et le classement du catalogue
     * — qui les lit — serait aveugle sans que rien ne le dise.
     *
     * Cette epreuve tient les deux faits ensemble : tant que la table n'est
     * pas synchronisee, la lecture groupee est le seul chemin. Le jour ou
     * elle le sera, cette epreuve levera et il faudra choisir.
     */
    const sync = readFileSync(
      new URL('./sync.ts', import.meta.url),
      'utf-8',
    )
    assert.doesNotMatch(
      sync,
      /table: 'video_courses'/,
      'video_courses se synchronise desormais : la lecture groupee fait ' +
        'peut-etre double emploi, et les deux sources peuvent differer',
    )
  })
})

describe('un j’aime ne se double pas', () => {
  it('l’unicite est la cle primaire de la table', () => {
    assert.match(sql, /primary key \(course_id, user_id\)/)
  })

  it('un retrait supprime la ligne, il ne pose pas un drapeau', () => {
    /*
     * Une colonne `active` aurait demande de penser a la filtrer dans chaque
     * compte, et un compte qui l'oublie ne leve rien — il annonce juste un
     * nombre trop grand, ce qui se lit comme un succes.
     */
    const table = sql.slice(
      sql.indexOf('create table if not exists course_likes'),
    )
    const fin = table.indexOf(');')
    assert.doesNotMatch(table.slice(0, fin), /\bactive\b|\bdeleted_at\b/)
  })

  it('le compteur se relit apres la bascule, il ne se devine pas', () => {
    // Le declencheur tient `like_count`. L'incrementer aussi cote Worker
    // compterait deux fois ; le deviner afficherait un nombre que la base
    // n'a pas.
    const route = code.slice(
      code.indexOf("app.post('/courses/:id/like'"),
      code.indexOf("app.post('/courses/:id/share'"),
    )
    assert.ok(route.length > 0, 'la route du j’aime a disparu')
    assert.match(route, /select\('like_count'\)/)
    assert.doesNotMatch(
      route,
      /like_count:\s*\w+\s*[+-]/,
      'le Worker recalcule un compteur tenu par declencheur : les deux ' +
        'comptages s’additionneraient',
    )
  })
})

describe('le partage monte d’un coup, et par une fonction', () => {
  it('l’increment est atomique', () => {
    /*
     * Regle 4.3 des conventions : un compteur se met a jour par
     * `set x = x + 1`, jamais en lisant puis en ecrivant. Deux partages
     * simultanes n'en compteraient qu'un — et le nombre monterait quand
     * meme, donc personne ne le constaterait.
     */
    assert.match(sql, /set share_count = share_count \+ 1/)
    const route = code.slice(code.indexOf("app.post('/courses/:id/share'"))
    assert.match(route, /rpc\('compter_partage'/)
  })

  it('elle est fermee au navigateur, et ouverte au Worker seul', () => {
    /*
     * La regle de la migration 0037 : une fonction `security definer` se
     * revoque d'abord, et s'accorde ensuite. Ouverte, celle-ci laisserait
     * n'importe qui gonfler le compteur de partages de n'importe quel cours
     * avec la seule cle publique du bundle — et ce compteur nourrit le
     * classement.
     */
    const revoque = sql.indexOf('revoke all on function compter_partage(text)')
    const accorde = sql.indexOf(
      'grant execute on function compter_partage(text) to service_role',
    )
    assert.ok(revoque > 0, 'compter_partage reste ouverte a PUBLIC')
    assert.ok(accorde > revoque, 'le `grant` doit suivre le `revoke`')
  })
})

describe('les fonctions de la migration', () => {
  it('chacune fixe son `search_path`', () => {
    /*
     * Une fonction `security definer` sans `set search_path` resout ses noms
     * de table dans le chemin de l'appelant. Qui peut creer un schema peut
     * alors lui faire ecrire ailleurs, avec les droits du proprietaire.
     * Toutes celles du depot le fixent ; celles-ci doivent suivre.
     */
    const definers = [...sql.matchAll(/create or replace function (\w+)\([^)]*\)([\s\S]*?)\bas \$\$/g)]
    assert.ok(definers.length >= 4, 'les fonctions de 0042 sont introuvables')
    for (const [, nom, entete] of definers) {
      assert.match(
        entete,
        /security definer/,
        `${nom} n’est pas security definer : elle ne pourra pas ecrire`,
      )
      assert.match(entete, /set search_path = public/, `${nom} : search_path libre`)
    }
  })

  it('aucune politique d’ecriture sur les deux tables', () => {
    /*
     * Tout passe par le Worker. Pour les vues, c'est la seule facon de tenir
     * la regle : un client qui insererait lui-meme choisirait son propre
     * `seconds`, et la contrainte ne garderait plus qu'un nombre.
     */
    const politiques = [
      ...sql.matchAll(/create policy "[^"]*" on (course_views|course_likes)\s+for (\w+)/g),
    ]
    assert.ok(politiques.length >= 2, 'les politiques de 0042 sont introuvables')
    for (const [, table, pour] of politiques) {
      assert.equal(
        pour,
        'select',
        `${table} accepte une ecriture directe : la regle des trente ` +
          'secondes se contournerait depuis le navigateur',
      )
    }
  })
})
