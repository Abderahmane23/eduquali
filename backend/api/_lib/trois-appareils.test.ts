import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Trois appareils par compte.
 *
 * --- Ce que ces épreuves gardent ---------------------------------------
 *
 * Pas le chiffre trois — c'est une décision de produit, et une décision se
 * change. Elles gardent les trois choix **sans lesquels la fonctionnalité
 * enferme les abonnés dehors** :
 *
 *   1. on évince le moins récemment vu, jamais le plus ancien ;
 *   2. compter et évincer sont atomiques ;
 *   3. une panne laisse entrer.
 *
 * Chacun répare un défaut qui ne lève aucune erreur et qui ressemble, pour
 * la personne qui le subit, à une application cassée.
 */

const migration = (() => {
  const brut = readFileSync(
    new URL(
      '../../supabase/migrations/0055_trois_appareils.sql',
      import.meta.url,
    ),
    'utf-8',
  )

  /*
   * Sans ses commentaires. La migration explique longuement POURQUOI elle
   * n'évince pas le plus ancien, donc un garde qui cherche « premier_vu » ou
   * « auth.uid() » dans le texte brut le trouve dans sa propre
   * justification.
   *
   * C'est arrivé le jour même sur `roles-appelants.test.ts`, qui a accusé
   * cette migration alors qu'elle est correcte.
   */
  return brut
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*--.*$/gm, '')
})()

const route = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
)

/** Le corps de la fonction SQL, commentaires retirés. */
const fonction = migration.slice(
  migration.indexOf('create or replace function enregistrer_appareil'),
  migration.indexOf('$$;'),
)

describe('l’éviction ne punit pas une réinstallation', () => {
  it('ON ÉVINCE LE MOINS RÉCEMMENT VU, PAS LE PLUS ANCIEN', () => {
    /*
     * **La décision qui fait tout tenir.**
     *
     * `SecureStore.deviceId()` vit dans le magasin chiffré d'Android, et cet
     * identifiant se perd dans trois cas ordinaires : une réinstallation —
     * fréquente, puisqu'on se repasse l'APK de main en main — une
     * restauration de sauvegarde, et `resetOnError: true`, qui efface un
     * magasin abîmé plutôt que de laisser l'application ne plus démarrer.
     *
     * Dans les trois, l'appareil revient avec un identifiant **neuf** sans
     * que personne n'ait triché. Évincer « le plus ancien » ferait donc
     * perdre le vrai second téléphone au profit d'un fantôme, et trois
     * réinstallations suffiraient à enfermer l'abonné dehors de son propre
     * compte payé.
     *
     * En évinçant le moins récemment vu, les identifiants abandonnés partent
     * d'eux-mêmes : ils cessent d'être vus à l'instant où ils sont perdus.
     */
    assert.match(
      fonction,
      /order by\s+vu_le desc/,
      'l’éviction ne trie plus par dernière visite : une réinstallation '
        + 'coûterait une place, et trois enfermeraient l’abonné dehors',
    )

    assert.ok(
      !/order by\s+premier_vu(?!\s+desc\s*\n?\s*limit)/.test(
        fonction.replace(/vu_le desc,\s*/g, ''),
      ),
      'l’éviction trie par date de création : c’est exactement le défaut '
        + 'que `vu_le` existe pour éviter',
    )
  })

  it('et les égalités sont départagées', () => {
    /*
     * Deux appareils vus à la même milliseconde — ce qui arrive à la
     * première ouverture après une réinstallation — rendraient un ordre
     * instable, donc une éviction qui change d'avis d'un appel à l'autre.
     */
    assert.match(fonction, /vu_le desc,\s*premier_vu desc/)
  })

  it('la visite est notée AVANT que l’on évince', () => {
    /*
     * Sinon l'appareil qui vient d'ouvrir l'application porte encore sa
     * vieille date, et c'est **lui** qui se fait évincer — par son propre
     * appel. Il se déconnecterait à chaque lancement.
     */
    const note = fonction.indexOf('insert into appareils')
    const evince = fonction.indexOf('delete from appareils')

    assert.ok(note > 0, 'la visite n’est plus notée')
    assert.ok(evince > 0, 'l’éviction a disparu')
    assert.ok(
      note < evince,
      'on évince avant de noter la visite : l’appareil qui ouvre '
        + 'l’application se fait sortir par son propre appel',
    )
  })
})

describe('le plafond ne se franchit pas à deux', () => {
  it('COMPTER ET ÉVINCER TIENNENT DANS UNE SEULE FONCTION', () => {
    /*
     * Trois gestes — noter, compter, évincer — que deux ouvertures
     * simultanées entrelaceraient : les deux compteraient trois, aucune
     * n'évincerait, et le compte en aurait cinq.
     *
     * Un plafond qui se franchit en ouvrant l'application deux fois n'est
     * pas un plafond, et c'est la première chose que tente quelqu'un qui
     * partage son compte.
     */
    assert.match(fonction, /insert into appareils/)
    assert.match(fonction, /delete from appareils/)
    assert.match(fonction, /select count\(\*\)/)

    // Et la route ne refait aucun de ces gestes de son côté.
    const gestionnaire = route.slice(
      route.indexOf("app.post('/auth/appareil'"),
      route.indexOf("app.post('/auth/appareil'") + 1600,
    )
    assert.ok(
      !gestionnaire.includes("from('appareils')"),
      'la route touche la table en direct : l’atomicité de la fonction ne '
        + 'protège plus rien',
    )
  })

  it('et la fonction est fermée aux trois rôles', () => {
    /*
     * Elle prend le compte en **paramètre** : ouverte à `authenticated`, on
     * inscrirait trois fantômes sur le compte d'un autre pour en évincer les
     * trois appareils.
     *
     * L'identité est donc établie par le Worker, à partir du jeton qu'il a
     * déjà vérifié.
     */
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.ok(
        migration.includes(
          `revoke all on function enregistrer_appareil(uuid, text, integer) from ${role}`,
        ),
        `enregistrer_appareil reste ouverte à ${role}`,
      )
    }

    const gestionnaire = route.slice(route.indexOf("app.post('/auth/appareil'"))
    assert.match(
      gestionnaire.slice(0, 1200),
      /p_user: userId/,
      'le compte ne vient plus du jeton vérifié',
    )
  })

  it('et rien n’écrit dans la table sans passer par elle', () => {
    // Une politique d'écriture permettrait d'insérer une quatrième ligne
    // sans jamais déclencher l'éviction.
    assert.match(migration, /alter table appareils enable row level security/)
    assert.ok(
      !/create policy[^;]*on appareils\s+for (insert|update|delete|all)/.test(
        migration,
      ),
      'une politique d’écriture contourne l’éviction',
    )
  })
})

describe('une panne laisse entrer', () => {
  it('LE DÉFAUT VA DANS LE SENS DE L’ABONNÉ', () => {
    /*
     * **Le sens du refus est l'inverse de celui du limiteur de débit, et les
     * deux sont justes.**
     *
     * Pour `numero-libre`, un compteur en panne ferme la route : sans cela,
     * le limiteur serait une porte qu'il suffit de casser.
     *
     * Ici, une panne fermerait l'application à quelqu'un qui a payé. Entre
     * laisser passer un quatrième appareil une journée et empêcher un abonné
     * d'entrer sur une connexion guinéenne, le choix n'est pas difficile.
     */
    const gestionnaire = route.slice(
      route.indexOf("app.post('/auth/appareil'"),
      route.indexOf("app.post('/auth/appareil'") + 1600,
    )

    const panne = gestionnaire.slice(gestionnaire.indexOf('if (error)'))
    assert.match(
      panne,
      /garde: true/,
      'une panne du serveur déconnecte un abonné : le défaut doit aller '
        + 'dans l’autre sens',
    )
    assert.ok(
      !/\b(401|403)\b/.test(panne.slice(0, 400)),
      'une panne refuse l’accès au lieu de le laisser passer',
    )
  })
})
