import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * « Ce numéro a-t-il déjà un compte ? »
 *
 * --- Pourquoi cette route mérite ses propres épreuves -------------------
 *
 * Elle répond, par construction, à une question qu'un attaquant veut poser :
 * les numéros guinéens tiennent en neuf chiffres dont les deux premiers sont
 * contraints par l'opérateur. L'espace est petit, et un oracle qui répond
 * vite le parcourt en un après-midi.
 *
 * On ne peut pas supprimer l'oracle sans supprimer la fonctionnalité, qui a
 * été demandée. Ce qui l'encadre — la clé de service côté serveur, la réponse
 * réduite à un booléen, le débit limité — n'est donc pas un détail
 * d'implémentation : c'est **tout ce qui sépare** cette route d'un annuaire
 * public. Ces épreuves gardent chacune de ces trois décisions.
 *
 * --- Ce qu'elles lisent -------------------------------------------------
 *
 * Le texte du gestionnaire et de la migration. Interroger la base demanderait
 * une clé, que les épreuves n'ont pas ; la sonde en ligne vit dans
 * `scripts/`. C'est grossier et suffisant : la question est « cette décision
 * est-elle encore écrite », pas « que répond le serveur ».
 */

const route = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
)

const migrationBrute = readFileSync(
  new URL('../../supabase/migrations/0053_numero_deja_pris.sql', import.meta.url),
  'utf-8',
)

/**
 * La migration sans ses commentaires.
 *
 * Elle explique, en toutes lettres, pourquoi elle n'ecrit PAS
 * `where phone = ...`. Un garde qui cherche ce motif dans le texte brut le
 * trouve donc dans sa propre justification, et accuse un fichier correct.
 *
 * Ce depot a deja paye cette erreur quatre fois — un `earningsOf` dans un
 * commentaire, un `ENDED`, un `min-height: 100%`, un `create index` d'exemple.
 * La regle est simple : un garde lit du code, jamais de la prose.
 */
const migration = migrationBrute
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ 	]*--.*$/gm, '')

/** Le corps du gestionnaire, commentaires retirés. */
const gestionnaire = (() => {
  const debut = route.indexOf("app.get('/auth/numero-libre'")
  assert.ok(debut > 0, 'la route /auth/numero-libre a disparu')

  const fin = route.indexOf('\napp.', debut + 1)
  const corps = route.slice(debut, fin < 0 ? undefined : fin)

  /*
   * Sans ce nettoyage, deux de ces épreuves seraient vertes en lisant leur
   * propre justification : le commentaire au-dessus de la route cite
   * `profiles`, « count » et « 429 ». Ce dépôt a déjà payé cette erreur
   * quatre fois.
   */
  return corps
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('la route ne dit rien de plus qu’oui ou non', () => {
  it('LA RÉPONSE NE PORTE AUCUNE DONNÉE DU COMPTE', () => {
    /*
     * **L'épreuve qui compte.** Savoir qu'un numéro est pris ne doit rien
     * apprendre sur la personne. Un prénom renvoyé « pour personnaliser le
     * message » ferait de cette route un annuaire : on balaie, et on repart
     * avec une liste de noms rattachés à des numéros.
     *
     * La lecture passe par `numero_a_un_compte`, qui rend un **booléen**.
     * Aucune ligne de `profiles` ne traverse le Worker, donc rien ne peut
     * fuir par inadvertance — pas même en ajoutant une colonne « pour
     * déboguer ».
     */
    assert.match(gestionnaire, /numero_a_un_compte/)
    assert.ok(
      !gestionnaire.includes("from('profiles')"),
      'la route lit `profiles` en direct : une colonne de plus et la '
        + 'réponse cesse d’être un booléen',
    )

    for (const colonne of [
      'first_name',
      'last_name',
      'role',
      'email',
      'created_at',
    ]) {
      assert.ok(
        !gestionnaire.includes(colonne),
        `la route lit ${colonne} : la réponse doit rester un booléen`,
      )
    }
  })

  it('et elle n’est jamais servie avec la clé publique', () => {
    // Un client ne peut pas interroger `profiles` — RLS s'y oppose — et c'est
    // voulu. La lecture passe donc par la clé de service, côté serveur.
    assert.match(gestionnaire, /asService\(\)/)
    assert.ok(
      !gestionnaire.includes('asUser('),
      'la clé publique ne voit pas `profiles`, et ne doit pas servir ici',
    )
  })
})

describe('le débit est limité, et le limiteur tient', () => {
  it('chaque vérification est comptée avant d’être répondue', () => {
    const compte = gestionnaire.indexOf('compter_verification')
    const lit = gestionnaire.indexOf('numero_a_un_compte')

    assert.ok(compte > 0, 'la vérification n’est plus comptée')
    assert.ok(lit > 0, 'la route ne consulte plus les comptes')
    assert.ok(
      compte < lit,
      'le compteur passe APRÈS la lecture : un balayage obtiendrait sa '
        + 'réponse avant d’être refusé, et la limite ne protégerait rien',
    )
  })

  it('UN COMPTEUR EN PANNE FERME LA ROUTE', () => {
    /*
     * **Le sens du refus est ce qui compte.** Laisser passer quand le
     * compteur échoue ferait du limiteur une porte qu'il suffit de casser
     * pour ouvrir — et saturer une base est plus facile que de deviner cent
     * millions de numéros.
     *
     * Le 503 est aussi visible : le formulaire affiche le message, au lieu
     * de se taire.
     */
    const panne = gestionnaire.indexOf('erreurCompteur')
    assert.ok(panne > 0, 'l’erreur du compteur n’est plus regardée')

    const suite = gestionnaire.slice(panne, panne + 400)
    assert.match(suite, /503/)
  })

  it('le dépassement rend 429 et dit quand revenir', () => {
    assert.match(gestionnaire, /429/)
    assert.match(
      gestionnaire,
      /Retry-After/,
      'un refus sans délai fait réessayer en boucle',
    )
  })

  it('UN NUMÉRO INCOMPLET NE CONSOMME PAS LE QUOTA', () => {
    /*
     * Le champ interroge à chaque frappe. Compter les saisies incomplètes
     * épuiserait le quota avant le neuvième chiffre, et la personne verrait
     * **son propre formulaire la refuser** — une panne qui ressemble
     * exactement à un serveur cassé.
     *
     * Le contrôle de forme passe donc avant le compteur.
     */
    const forme = gestionnaire.indexOf('national.length')
    const compte = gestionnaire.indexOf('compter_verification')

    assert.ok(forme > 0, 'la forme du numéro n’est plus vérifiée')
    assert.ok(
      forme < compte,
      'une saisie incomplète consomme le quota : le formulaire se refusera '
        + 'lui-même avant le neuvième chiffre',
    )
  })

  it('l’empreinte est un HMAC, jamais une adresse en clair', () => {
    /*
     * Une adresse IP est une donnée personnelle dont nous n'avons aucun
     * besoin. Et un simple SHA-256 ne suffirait pas : les quatre milliards
     * d'adresses IPv4 se précalculent en quelques minutes.
     */
    const aide = route.slice(
      route.indexOf('async function empreinteDe'),
      route.indexOf('async function empreinteDe') + 900,
    )
    assert.match(aide, /HMAC/)
    assert.ok(
      !gestionnaire.includes('CF-Connecting-IP'),
      'l’adresse ne doit traverser que `empreinteDe`',
    )
  })
})

describe('la comparaison est normalisée, et c’est tout ce qui la sauve', () => {
  it('LA COLONNE `phone` N’A PAS UNE SEULE FORME', () => {
    /*
     * **L'épreuve qui garde le défaut le plus coûteux de cette route**, et
     * il a été trouvé en interrogeant la base — pas en relisant le code.
     *
     * La première version écrivait `.eq('phone', national)`. Mesuré le 28/10
     * sur 55 profils : `phone` porte **sept** motifs différents, et la
     * majorité est `+224` suivi de neuf chiffres. L'égalité exacte aurait
     * donc répondu « libre » pour presque tous les comptes existants.
     *
     * La fonctionnalité aurait eu l'air de marcher. Aucune erreur, aucun
     * message, et personne de bloqué — on ne l'aurait découvert qu'en
     * s'inscrivant deux fois avec le même numéro, c'est-à-dire exactement ce
     * qu'elle existe pour empêcher.
     */
    assert.match(migration, /right\(regexp_replace\(phone/)
    assert.ok(
      !/where\s+phone\s*=/.test(migration),
      'une égalité exacte sur `phone` ne reconnaît qu’une forme sur sept',
    )
  })

  it('et les valeurs trop courtes sont écartées', () => {
    // Quatre et cinq caractères existent dans la table — des données de
    // démonstration. Le garde dit qu'elles sont connues et ignorées, plutôt
    // que de laisser croire qu'on n'y a pas pensé.
    assert.match(migration, /length\(regexp_replace\(phone[^)]*\)[^)]*\) >= 9/)
  })

  it('et la fonction de lecture est fermée aux trois rôles', () => {
    /*
     * Ouverte, elle rendrait le limiteur de débit inutile : on poserait la
     * question directement à PostgREST, sans passer par le Worker qui compte.
     */
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.ok(
        migration.includes(
          `revoke all on function numero_a_un_compte(text) from ${role}`,
        ),
        `numero_a_un_compte reste ouverte à ${role}`,
      )
    }
  })
})

describe('le compteur, côté base', () => {
  it('compte en UNE instruction', () => {
    /*
     * Lire puis écrire laisse passer deux demandes simultanées : les deux
     * lisent 9, les deux écrivent 10, et la onzième passe. Sur un limiteur,
     * cette course est précisément ce qu'un attaquant provoque — il n'envoie
     * pas ses demandes une par une.
     */
    assert.match(migration, /insert into verifications_numero/)
    assert.match(migration, /on conflict \(empreinte\) do update/)
  })

  it('et la fonction est fermée aux trois rôles', () => {
    /*
     * `revoke ... from public` ne suffit pas : Supabase accorde l'exécution
     * de toute fonction nouvelle aux rôles **nommés** `anon` et
     * `authenticated`. La migration 0042 l'a appris en laissant n'importe
     * qui gonfler un compteur de partages.
     *
     * Ici, un client qui appellerait la fonction pourrait faire refuser les
     * vérifications d'un autre — ou, en s'arrêtant avant la limite, ne
     * jamais déclencher la sienne.
     */
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.ok(
        migration.includes(
          `revoke all on function compter_verification(text, integer) from ${role}`,
        ),
        `compter_verification reste ouverte à ${role}`,
      )
    }
  })

  it('et la table ne se lit pas depuis un client', () => {
    // RLS active sans aucune politique : personne, sauf la clé de service.
    assert.match(
      migration,
      /alter table verifications_numero enable row level security/,
    )
    assert.ok(
      !/create policy[\s\S]*verifications_numero/.test(migration),
      'une politique ouvrirait cette table à un client',
    )
  })
})
