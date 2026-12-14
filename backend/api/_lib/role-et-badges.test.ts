import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'

/**
 * Le role et les badges ne se declarent pas depuis un client.
 *
 * --- Les deux failles qui ont fait ecrire ce fichier ----------------------
 *
 * Revue de securite du 12/12. Toutes deux exploitables avec la seule cle
 * `anon`, celle qui voyage dans l'APK et se lit dans le paquet du site.
 *
 * **1. Un compte neuf se declarait `ADMIN`.** La policy d'insertion de
 * `profiles` ne contraignait que `id`, et `profiles_guard_role` etait
 * `before update` **seul**. Un `auth.signUp` cote client, puis un `POST`
 * direct sur `/rest/v1/profiles` portant `role = 'ADMIN'`, ouvrait le
 * back-office et ses listes nominatives d'eleves.
 *
 * **2. N'importe qui se decernait « identite verifiee ».** La policy de la
 * fiche professeur ne regardait pas `profiles.role`, et rien ne protegeait
 * `identity_status`, `diploma_status` ni `boosted_until` -- que la vue
 * `teacher_public_profiles` expose. Un inconnu apparaissait aux familles
 * cherchant un repetiteur pour leur enfant comme identite et diplome
 * verifies, en tete de liste.
 *
 * Le depot avait **diagnostique les deux par ecrit** (`sync.ts:33` decrit la
 * seconde mot pour mot) et pose la garde a l'etage au-dessus : dans le
 * Worker, ou dans la liste de colonnes de `/sync/push`. Un client qui parle
 * directement a PostgREST ne passe ni par l'un ni par l'autre. C'est la
 * lecon que ce fichier retient : **une garde qui vit dans le code applicatif
 * ne protege pas une table que la RLS expose.**
 *
 * --- Ce que ce controle lit ---------------------------------------------
 *
 * Les migrations, en texte -- comme `fonctions-fermees.test.ts`, et pour la
 * meme raison : c'est la seule description du schema qui vive dans le depot.
 * Il ne remplace pas une sonde en ligne ; il refuse qu'on retire la garde
 * sans le voir.
 */

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url)

/** Toutes les migrations concatenees, dans l'ordre. */
const sql = readdirSync(MIGRATIONS)
  .filter((nom) => nom.endsWith('.sql'))
  .sort()
  .map((nom) => readFileSync(new URL(nom, MIGRATIONS), 'utf-8'))
  .join('\n')

/**
 * Le dernier etat d'un objet, et non le premier.
 *
 * Les migrations se rejouent dans l'ordre : une policy creee en 0002 et
 * remplacee en 0072 doit etre jugee sur la seconde. Chercher la premiere
 * occurrence ferait passer ce controle sur l'etat deja corrige.
 *
 * --- Pourquoi la fin ne se cherche pas au point-virgule ----------------
 *
 * La premiere version de cette aide coupait au premier `;` rencontre. Elle
 * marchait sur une policy et **mentait sur une fonction** : un corps
 * `plpgsql` en contient a chaque instruction, et il en suffit d'un dans un
 * commentaire pour que le bloc s'arrete avant la regle qu'on verifie. Le
 * controle passait alors au vert sur un texte tronque -- le pire etat pour
 * un garde-fou. Un corps se delimite donc par son `$$`.
 */
function dernierBloc(debut: string): string {
  const i = sql.lastIndexOf(debut)
  assert.notEqual(i, -1, `introuvable : ${debut}`)

  const ouvre = sql.indexOf('$$', i)
  const pointVirgule = sql.indexOf(';', i)

  // Une fonction : son corps vit entre deux `$$`, et l'on va jusqu'au second.
  if (ouvre !== -1 && (pointVirgule === -1 || ouvre < pointVirgule)) {
    const ferme = sql.indexOf('$$', ouvre + 2)
    assert.notEqual(ferme, -1, `corps non termine : ${debut}`)
    return sql.slice(i, ferme)
  }

  assert.notEqual(pointVirgule, -1, `bloc non termine : ${debut}`)
  return sql.slice(i, pointVirgule)
}

describe('Le role ne se declare pas', () => {
  it('la policy d’insertion de `profiles` borne le role', () => {
    const policy = dernierBloc('create policy "profil : creation de soi"')
    // `id = auth.uid()` ne suffit pas : c'etait tout le defaut.
    assert.match(policy, /id = auth\.uid\(\)/)
    assert.match(policy, /role in \('TEACHER', 'INSTITUTION', 'STUDENT'\)/)
    assert.doesNotMatch(policy, /ADMIN/)
    // Les deux drapeaux de back-office ne se posent pas a l'inscription.
    assert.match(policy, /not suspended/)
    assert.match(policy, /not phone_verified/)
  })

  it('le garde couvre l’insertion, et pas seulement la mise a jour', () => {
    const trigger = dernierBloc('create trigger profiles_guard_role')
    assert.match(trigger, /before insert or update on profiles/)
    // La cle de service reste le back-office et les semences.
    assert.match(trigger, /when \(not appelant_de_service\(\)\)/)
  })

  it('le garde refuse `ADMIN` a l’insertion', () => {
    const fonction = dernierBloc('create or replace function profiles_guard()')
    assert.match(fonction, /tg_op = 'INSERT'/)
    assert.match(fonction, /new\.role = 'ADMIN'/)
    // Et il tient toujours la mise a jour, qui etait deja correcte.
    assert.match(fonction, /new\.role is distinct from old\.role/)
    assert.match(fonction, /new\.suspended is distinct from old\.suspended/)
  })
})

describe('Les badges ne se decernent pas', () => {
  it('seul un compte professeur tient une fiche professeur', () => {
    const policy = dernierBloc(
      'create policy "enseignant : gestion de sa fiche"',
    )
    assert.match(policy, /user_id = auth\.uid\(\)/)
    /*
     * Sans cette condition, un compte eleve se creait une fiche et
     * franchissait `teacherIdOf()` -- donc obtenait les routes professeur,
     * dont celle qui rattache un eleve par son numero.
     */
    assert.match(policy, /current_role_is\('TEACHER'\)/)
    // Le `with check` doit porter la meme exigence que le `using` : sans
    // lui, Postgres reutilise le `using` et la regle tient par accident.
    const nb = policy.match(/current_role_is\('TEACHER'\)/g)?.length ?? 0
    assert.equal(nb, 2, 'le `using` et le `with check` doivent tous deux l’exiger')
  })

  it('les trois colonnes de confiance sont tenues par un trigger', () => {
    const fonction = dernierBloc('create or replace function teachers_guard()')
    for (const colonne of [
      'identity_status',
      'diploma_status',
      'boosted_until',
    ]) {
      assert.match(
        fonction,
        new RegExp(`new\\.${colonne}`),
        `${colonne} n’est pas tenue`,
      )
    }
    // A l'insertion comme a la mise a jour : une ligne neuve pouvait naitre
    // deja verifiee.
    assert.match(fonction, /tg_op = 'INSERT'/)

    const trigger = dernierBloc('create trigger teachers_guard_confiance')
    assert.match(trigger, /before insert or update on teachers/)
    assert.match(trigger, /when \(not appelant_de_service\(\)\)/)
  })

  it('le statut de verification d’un etablissement aussi', () => {
    const fonction = dernierBloc(
      'create or replace function institutions_guard()',
    )
    assert.match(fonction, /new\.verification_status/)
    assert.match(fonction, /tg_op = 'INSERT'/)

    const trigger = dernierBloc('create trigger institutions_guard_verification')
    assert.match(trigger, /before insert or update on institutions/)
  })
})

describe('La banque de questions reste fermee', () => {
  it('`test_questions_public` n’est servie a aucun role client', () => {
    /*
     * La policy de `test_questions` est `using (false)`, et c'est assume.
     * Mais la vue de 0001 n'a jamais recu `security_invoker = true` : le
     * defaut de PostgreSQL est `false`, donc elle traversait la RLS avec les
     * droits de son proprietaire, et Supabase accorde `select` a `anon` sur
     * toute vue neuve de `public`.
     */
    for (const role of ['anon', 'authenticated']) {
      assert.match(
        sql,
        new RegExp(`revoke all on test_questions_public from ${role}`),
        `la vue reste ouverte a ${role}`,
      )
    }
  })
})

/**
 * Qui est le back-office (14/12).
 *
 * Les quatre gardes laissaient passer la cle de service par
 * `current_setting('request.jwt.claim.role', true) is distinct from
 * 'service_role'`. Mesure par PostgREST avec la cle de service :
 *
 *     { "ancien_reglage": null, "role_dans_les_claims": "service_role" }
 *
 * PostgREST ne pose plus l'ancien reglage sur ce projet. Il valait donc
 * `null` pour tout le monde, et les gardes se declenchaient pour le
 * back-office comme pour un client : la suspension d'un compte n'a jamais pu
 * marcher, et depuis 0072 plus rien ne pouvait poser un badge.
 *
 * Personne ne l'avait vu parce que 0064 et les sondes de 0072 traversaient
 * le garde en posant l'ancien reglage A LA MAIN. Une sonde qui fabrique la
 * condition qu'elle verifie ne verifie rien.
 */
describe('Les gardes reconnaissent le back-office', () => {
  it('UN SEUL ENDROIT DIT « C’EST LA CLE DE SERVICE », ET IL LIT LES DEUX FORMES', () => {
    const aide = dernierBloc('create or replace function appelant_de_service()')
    assert.match(aide, /request\.jwt\.claim\.role/)
    assert.match(aide, /request\.jwt\.claims/)
    assert.match(aide, /->> 'role'/)
  })

  it('AUCUN TRIGGER NE LIT PLUS L’ANCIEN REGLAGE SEUL', () => {
    /*
     * On juge le DERNIER etat de chaque trigger : 0004 et 0072 portent
     * encore l'ancienne clause dans leur texte, et c'est 0078 qui les
     * remplace. Un nouveau garde ecrit en recopiant 0072 retomberait dans le
     * meme defaut — c'est ce cas que cette epreuve attend.
     */
    const noms = new Set(
      [...sql.matchAll(/create trigger (\w+)/g)].map((m) => m[1]),
    )
    const fautifs: string[] = []
    for (const nom of noms) {
      const bloc = dernierBloc(`create trigger ${nom}`)
      if (
        bloc.includes('request.jwt.claim.role')
        && !bloc.includes('appelant_de_service')
      ) {
        fautifs.push(nom)
      }
    }
    assert.deepEqual(
      fautifs,
      [],
      'ces gardes prennent le back-office pour un client : PostgREST ne pose '
        + 'plus `request.jwt.claim.role`',
    )
  })
})

describe('Un compte ne s’ecrit pas sa formule', () => {
  const garde = () => dernierBloc('create or replace function profiles_guard()')

  it('NI SA FORMULE, NI SON ECHEANCE', () => {
    /*
     * 0034 se croyait protegee : « sans `plan_renews_at` dans le futur, la
     * formule ne donne aucun droit : sinon il suffirait de l'ecrire ». Les
     * deux colonnes vivent sur la meme ligne, sous la meme policy : il
     * suffisait d'ecrire les deux.
     */
    assert.match(garde(), /new\.plan is distinct from old\.plan/)
    assert.match(garde(), /new\.plan_renews_at is distinct from old\.plan_renews_at/)
  })

  it('NI SA DATE DE NAISSANCE', () => {
    // La remettre a aujourd'hui rouvrait soixante jours d'essai, sans fin.
    assert.match(garde(), /new\.created_at is distinct from old\.created_at/)
    // Et a l'insertion elle est posee par la base, pas par le client.
    assert.match(garde(), /new\.created_at := now\(\)/)
  })

  it('et un compte nait gratuit', () => {
    assert.match(garde(), /new\.plan_renews_at is not null/)
  })
})
