import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'

/**
 * Toute fonction `security definer` est fermee a la cle publique.
 *
 * --- Le defaut qui a fait ecrire ce fichier -------------------------------
 *
 * La migration 0042 ecrivait `revoke all ... from public` et s'arretait la.
 * Sonde avec la cle publique apres son application :
 *
 *     POST /rest/v1/rpc/compter_partage  ->  200, null
 *
 * Elle repondait. N'importe qui pouvait gonfler le compteur de partages de
 * n'importe quel cours, et ce compteur nourrit le classement du catalogue.
 *
 * Supabase accorde par defaut l'execution de toute fonction nouvelle du schema
 * `public` aux roles **nommes** `anon` et `authenticated`. Retirer le droit de
 * `PUBLIC` ne retire pas un droit accorde nominativement.
 *
 * La migration 0037 le savait : ses sept fonctions sont revoquees des trois
 * roles, et la sonde du 24/10 confirme qu'elles sont fermees. 0042 citait ce
 * precedent et n'en a reprise que la premiere ligne. C'est exactement le genre
 * d'oubli qu'une relecture ne voit pas : la ligne presente a l'air de faire le
 * travail.
 *
 * --- Ce que ce controle lit ----------------------------------------------
 *
 * Les migrations, en texte. C'est la seule description du schema qui vive dans
 * le depot ; interroger la base demanderait une cle, que les tests n'ont pas.
 * La sonde en ligne vit dans `scripts/check-migrations-40-43.mjs`.
 */

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url)

const fichiers = readdirSync(MIGRATIONS)
  .filter((nom) => nom.endsWith('.sql'))
  // Les migrations de contenu (0098, 20/12) ne déclarent aucune fonction :
  // ce sont des questions, et « ln(x) » y est une réponse de maths, pas une
  // signature à fermer.
  .filter((nom) => !nom.includes('_contenu_'))
  .sort()

const sql = fichiers
  .map((nom) =>
    readFileSync(new URL(nom, MIGRATIONS), 'utf-8').replace(/\r\n/g, '\n'),
  )
  .join('\n')

/** Le SQL sans ses commentaires : une signature citee en prose ne compte pas. */
const code = sql.replace(/^\s*--.*$/gm, '')

/**
 * Les aides de RLS, qui doivent rester OUVERTES.
 *
 * Elles sont evaluees a l'interieur des politiques, par le role qui interroge.
 * Les revoquer fermerait la base a tout le monde.
 *
 * Elles sont d'ailleurs sans danger, et c'est la raison qui compte : chacune
 * derive de `auth.uid()` et ne prend **aucun identifiant de compte** en
 * argument. On ne peut pas leur demander les donnees de quelqu'un d'autre.
 *
 * Y inscrire une fonction demande donc de pouvoir repondre a une question :
 * est-elle appelee par une politique, et refuse-t-elle de parler d'un autre
 * compte que l'appelant ? Une ligne de code ne la pose pas.
 */
const OUVERTES: Readonly<Record<string, string>> = {
  /*
   * --- Les quatre compteurs, ajoutes le 25/10 -------------------------
   *
   * Elles ne sont pas lues par une politique : elles sont appelees par une
   * route, **sous le jeton du lecteur**. Elles tiennent quand meme la regle
   * de cette liste, et c'est la regle qui compte — chacune ne prend que la
   * cible comptee et lit le visiteur dans `auth.uid()`. Le pire qu'un client
   * puisse en faire est de compter sa propre visite, ce qui est leur objet.
   *
   * C'est aussi la correction d'un defaut vivant. 0044 avait revoque
   * `enregistrer_affichage` de `authenticated` en la rangeant parmi les
   * fonctions « du Worker » — mais `POST /promotions/:id/view` l'appelle
   * avec `asUser`, c'est-a-dire la cle anonyme plus le jeton : le role est
   * `authenticated`. **La route renvoyait 500 depuis que 0044 est posee**, et
   * le compteur « Affichages », que l'etablissement achete, ne pouvait plus
   * bouger.
   *
   * L'accorder a `service_role` ne reparait rien : la fonction lit
   * `auth.uid()`, nul sous la cle de service. Elle rendait `false`
   * immediatement. Elle etait devenue inutilisable par tout le monde, et
   * aucune epreuve ne pouvait le dire : celle-ci lit du SQL, et ne voit pas
   * quel role TypeScript emploie pour appeler quoi.
   *
   * 0046 la rend a `authenticated`, avec les trois nouvelles.
   */
  enregistrer_affichage:
    'appelee par la route sous le jeton du lecteur ; prend une promotion, '
    + 'pas un compte — le visiteur est auth.uid()',
  enregistrer_vue_ecole:
    'idem ; prend un etablissement, pas un compte',
  enregistrer_vue_prof:
    'idem ; prend un professeur, pas un compte',
  enregistrer_clic:
    'idem ; prend une promotion, pas un compte',

  current_role_is: 'lue par les politiques ; derive de auth.uid()',
  my_teacher_id: 'lue par les politiques ; derive de auth.uid()',
  my_institution_id: 'lue par les politiques ; derive de auth.uid()',
  my_student_id: 'lue par les politiques ; derive de auth.uid()',
  // Alias de `my_student_id` depuis 0064, garde le temps que les
  // politiques soient renommees. Meme raison, meme exemption : elle ne
  // prend aucun argument et ne lit que le compte appelant.
  my_parent_id: 'alias de my_student_id ; derive de auth.uid()',
  has_bought_course:
    'lue par les politiques de course_items ; prend un cours, pas un compte',
  course_of_item:
    'lue par les politiques de course_comments ; prend un element, pas un compte',
  est_membre_groupe:
    'lue par les politiques de chat ; prend un groupe et un compte, et c est '
    + 'la seule qui en prenne un — elle repond par oui ou non sur une '
    + 'appartenance que l appelant voit deja',
  compte_actif: 'lue par les politiques ; derive de auth.uid()',
  // `touch_updated_at` figurait ici, et n'avait rien a y faire : elle n'est
  // pas `security definer` du tout. Une exemption pour une fonction qui n'en
  // a pas besoin finit recopiee sur une qui en aurait besoin.
}

/**
 * Chaque declaration de fonction, nom et instruction entiere.
 *
 * --- Pourquoi l'instruction entiere, et non son en-tete ------------------
 *
 * Postgres accepte les modificateurs **avant** le corps :
 *
 *     create or replace function f(x) returns y
 *       language sql security definer set search_path = public
 *     as $$ ... $$;
 *
 * et **apres** :
 *
 *     create or replace function f(x) returns y as $$ ... $$
 *       language sql stable security definer;
 *
 * Le premier motif de ce fichier ne lisait que ce qui precede `as $$`. Les
 * quatre aides de RLS de la migration 0002 et `touch_updated_at` sont du
 * second style : elles etaient **invisibles** a la garde.
 *
 * Une garde qui ne voit pas la moitie de ce qu'elle protege est pire qu'aucune
 * garde : elle rassure.
 */
function declarations(): Array<{ nom: string; instruction: string }> {
  const trouvees: Array<{ nom: string; instruction: string }> = []
  const debut = /create or replace function (\w+)\s*\(/g

  for (const m of code.matchAll(debut)) {
    const nom = m[1]
    // Le corps est delimite par une paire de `$$`. On saute la premiere, puis
    // on cherche la seconde, puis le `;` qui termine l'instruction.
    const ouvrante = code.indexOf('$$', m.index)
    if (ouvrante === -1) continue
    const fermante = code.indexOf('$$', ouvrante + 2)
    if (fermante === -1) continue
    const point = code.indexOf(';', fermante + 2)
    trouvees.push({
      nom,
      instruction: code.slice(m.index, point === -1 ? undefined : point),
    })
  }
  return trouvees
}

/**
 * La **derniere** declaration de chaque fonction.
 *
 * --- Pourquoi la derniere, et non toutes --------------------------------
 *
 * Les migrations s'appliquent dans l'ordre, et `create or replace` remplace.
 * Ce qui vit en base est donc la derniere version, pas la premiere.
 *
 * Ce controle lisait toutes les declarations, et c'etait faux dans les deux
 * sens : la migration 0045 ajoute `set search_path` aux quatre aides de RLS,
 * et l'epreuve continuait de les declarer fautives a cause de leur
 * declaration d'origine en 0002. Elle aurait aussi laisse passer l'inverse —
 * une fonction fermee a l'origine et rouverte plus tard.
 *
 * Les fichiers sont lus dans l'ordre de leur nom, et une redefinition plus
 * loin dans le meme fichier gagne aussi : c'est exactement l'ordre
 * d'application.
 */
function derniereDeclaration(): Map<string, string> {
  const vues = new Map<string, string>()
  for (const { nom, instruction } of declarations()) {
    vues.set(nom, instruction)
  }
  return vues
}

/**
 * Les blocs `do $$ … end $$` des migrations, chacun entier.
 *
 * Les revocations en boucle y vivent : la liste de signatures et le
 * `revoke ... from <role>` doivent etre dans le MEME bloc pour que l'un
 * s'applique a l'autre.
 */
const blocs = [...code.matchAll(/do \$\$[\s\S]*?end \$\$/g)].map((m) => m[0])

/** Les fonctions `security definer` telles qu'elles existent en base. */
function definers(): string[] {
  const noms = new Set<string>()
  for (const [nom, instruction] of derniereDeclaration()) {
    if (/security definer/.test(instruction)) noms.add(nom)
  }
  return [...noms].sort()
}

describe('les fonctions security definer', () => {
  const toutes = definers()

  it('il y en a, et la lecture les trouve', () => {
    assert.ok(
      toutes.length >= 10,
      `seulement ${toutes.length} trouvee(s) : le motif a change`,
    )
  })

  it('chacune est soit fermee des trois roles, soit declaree ouverte', () => {
    const fautives: string[] = []

    for (const nom of toutes) {
      if (nom in OUVERTES) continue

      /*
       * La revocation peut vivre dans une migration ulterieure, en clair ou
       * dans une boucle `format()`.
       *
       * --- Pourquoi par bloc, et non sur tout le SQL --------------------
       *
       * Ce controle cherchait d'abord `revoke ... from anon` **n'importe ou**
       * dans les migrations, et la signature **n'importe ou** ailleurs. Il
       * etait donc satisfait par la boucle de 0037 pour une fonction que 0037
       * ne nomme pas.
       *
       * Verifie le 24/10 : en retirant de 0044 les deux lignes que 0042 avait
       * oubliees, l'epreuve continuait de passer. Elle ne gardait rien.
       *
       * On exige donc que la boucle qui revoque du role **soit celle qui cite
       * la fonction** — meme bloc `do $$ … end $$`.
       */
      for (const role of ['public', 'anon', 'authenticated']) {
        const enClair = new RegExp(
          `revoke all on function ${nom}\\([^)]*\\) from ${role}`,
        ).test(code)

        const citeeEtRevoquee = blocs.some(
          (bloc) =>
            new RegExp(`'${nom}\\([^)]*\\)'`).test(bloc) &&
            new RegExp(`revoke all on function %s from ${role}`).test(bloc),
        )

        if (!enClair && !citeeEtRevoquee) {
          fautives.push(`${nom} : non revoquee de ${role}`)
        }
      }
    }

    assert.deepEqual(
      fautives,
      [],
      'ces fonctions passent outre RLS et restent appelables depuis le '
        + 'navigateur avec la seule cle publique. Supabase accorde `anon` et '
        + '`authenticated` par defaut : `revoke from public` ne suffit pas.',
    )
  })

  it('la liste des ouvertes ne survit pas a ses fonctions', () => {
    /*
     * Dans l'autre sens : une aide de RLS supprimee laisserait sa ligne ici, et
     * la prochaine fonction du meme nom naitrait exemptee sans que personne ne
     * l'ait decide.
     */
    const inconnues = Object.keys(OUVERTES).filter(
      (nom) => !toutes.includes(nom),
    )
    assert.deepEqual(
      inconnues,
      [],
      'ces noms sont declares ouverts et ne correspondent a aucune fonction : '
        + 'retirez leur ligne, sinon la liste survit a sa raison d etre',
    )
  })

  it('chaque fonction ouverte porte sa raison', () => {
    // Une exemption sans raison ecrite finit recopiee.
    for (const [nom, raison] of Object.entries(OUVERTES)) {
      assert.ok(
        raison.length > 20,
        `${nom} est exemptee sans raison lisible`,
      )
    }
  })
})

describe('les signatures citees dans les boucles existent', () => {
  /*
   * --- Le defaut que ce controle attrape ---------------------------------
   *
   * Les migrations 0037 et 0044 revoquent par une boucle sur des signatures
   * ecrites en texte :
   *
   *     'claim_session_seat(text, text, integer)'
   *
   * `to_regprocedure` rend NULL pour une signature inconnue au lieu de lever —
   * c'est voulu, et c'est ce qui rend ces migrations rejouables. Mais la
   * consequence est qu'une **faute de frappe passe en silence** : la boucle
   * annonce « absente, passee », et la fonction reste ouverte.
   *
   * C'est exactement ce qui est arrive le 24/10 en ecrivant 0044 : deux des
   * dix signatures etaient fausses — `ai_cout_du_mois(date)` au lieu de `()`,
   * et `claim_session_seat(text, text, integer)` au lieu de `(text)`. La
   * migration aurait tourne sans erreur, et deux fonctions seraient restees
   * appelables depuis le navigateur.
   *
   * Le controle d'au-dessus ne le voit pas : il compare des **noms**.
   */
  const declarees = new Map<string, Set<string>>()
  for (const m of code.matchAll(
    /create or replace function (\w+)\s*\(([^)]*)\)/g,
  )) {
    const types = m[2]
      .split(',')
      .map((arg) =>
        arg
          .trim()
          // `retention_months integer default 12` : la valeur par defaut ne
          // fait pas partie de la signature, et la prendre pour le type
          // donnait `purge_audit_events(12)`.
          .replace(/\s+default\s+.*$/i, '')
          .split(/\s+/)
          .pop() ?? '',
      )
      .filter((t) => t !== '')
      .join(', ')
    if (!declarees.has(m[1])) declarees.set(m[1], new Set())
    declarees.get(m[1])!.add(`${m[1]}(${types})`)
  }

  it('la lecture des declarations trouve quelque chose', () => {
    assert.ok(
      declarees.size >= 15,
      `seulement ${declarees.size} fonction(s) : le motif a change`,
    )
  })

  it('chaque signature citee correspond a une declaration', () => {
    const fautives: string[] = []

    // Les chaines des boucles : `'nom(args)'`, dans un tableau de signatures.
    for (const m of code.matchAll(/'(\w+)\(([a-z, ]*)\)'/g)) {
      const [citee, nom] = [`${m[1]}(${m[2]})`, m[1]]
      const formes = declarees.get(nom)
      if (!formes) {
        fautives.push(`${citee} : aucune fonction de ce nom`)
        continue
      }
      if (!formes.has(citee)) {
        fautives.push(
          `${citee} : declaree ${[...formes].join(' ou ')}`,
        )
      }
    }

    assert.deepEqual(
      fautives,
      [],
      'ces signatures ne correspondent a rien : `to_regprocedure` rendra '
        + 'NULL, la boucle dira « absente, passee », et la fonction restera '
        + 'appelable depuis le navigateur',
    )
  })
})

describe('chacune fixe son search_path', () => {
  it('sans quoi elle resout ses tables dans le chemin de l appelant', () => {
    /*
     * Une fonction `security definer` sans `set search_path` resout ses noms de
     * table dans le chemin de l'appelant. Qui peut creer un schema peut alors
     * lui faire ecrire ailleurs, avec les droits du proprietaire.
     */
    const sans: string[] = []
    for (const [nom, instruction] of derniereDeclaration()) {
      if (!/security definer/.test(instruction)) continue
      if (!/set search_path/.test(instruction)) sans.push(nom)
    }
    assert.deepEqual(
      sans,
      [],
      'ces fonctions resolvent leurs tables dans le chemin de l appelant',
    )
  })
})
