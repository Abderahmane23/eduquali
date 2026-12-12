import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'

/**
 * Le role qui appelle une fonction a-t-il le droit de l'appeler ?
 *
 * --- Les deux defauts qui ont fait ecrire ce fichier ----------------------
 *
 * `POST /promotions/:id/view` appelle `enregistrer_affichage` avec
 * `asUser(tokenOf(c))` — la cle anonyme plus le jeton du lecteur, donc le
 * role Postgres **`authenticated`**. La migration 0044 avait revoque cette
 * fonction de `authenticated` et ne l'avait accordee qu'a `service_role`.
 *
 * La route renvoyait donc 500 depuis le 24/10, et le compteur
 * « Affichages » — ce qu'un etablissement **achete** — ne pouvait plus
 * bouger.
 *
 * En ecrivant cette epreuve, le meme defaut est apparu une seconde fois :
 * `POST /shop/items/:id/redeem` appelle `redeem_shop_item`, revoquee de
 * `authenticated` par 0037. **La boutique a points etait cassee depuis**, et
 * l'ecran disait « Echange impossible pour le moment » — ce qui se lit comme
 * une panne passagere, pas comme un droit manquant.
 *
 * --- Pourquoi aucune epreuve ne pouvait les voir -------------------------
 *
 * `fonctions-fermees.test.ts` lit le SQL et verifie que chaque fonction est
 * fermee. Elle etait **verte sur ces deux-la** : elles etaient bel et bien
 * fermees. C'etait le probleme.
 *
 * Les epreuves de routes lisent le TypeScript et verifient que la route
 * existe et valide ses entrees. Elles etaient vertes aussi.
 *
 * Le defaut vivait **entre les deux fichiers**, et aucune epreuve ne
 * traversait la frontiere. C'est la leçon generale : un controle par langage
 * laisse passer tout ce qui tient a l'accord entre les deux.
 *
 * --- La confusion exacte, pour ne pas la refaire ------------------------
 *
 * 0037 et 0044 rangent ces fonctions sous « le Worker, et lui seul ». C'est
 * vrai et insuffisant : ca decrit **qui declenche l'appel**, pas **quel role
 * Postgres le porte**. Le Worker appelle sous le jeton du lecteur chaque fois
 * que la fonction a besoin de savoir qui lit — c'est-a-dire chaque fois
 * qu'elle lit `auth.uid()`.
 *
 * Une fonction qui lit `auth.uid()` et n'est accordee qu'a `service_role` est
 * inutilisable par tout le monde : sous la cle de service, `auth.uid()` est
 * nul et elle rend immediatement.
 */

const racine = new URL('../../', import.meta.url)
const worker = readFileSync(new URL('api/[[...route]].ts', racine), 'utf-8')

/** Les migrations, dans l'ordre ou Postgres les applique. */
const migrations = readdirSync(new URL('supabase/migrations/', racine))
  .filter((nom) => nom.endsWith('.sql'))
  .sort()
  .map((nom) => ({
    nom,
    sql: readFileSync(
      new URL(`supabase/migrations/${nom}`, racine),
      'utf-8',
    ).replace(/^\s*--.*$/gm, ''),
  }))

/**
 * Chaque `rpc('nom', …)` du Worker, avec le role qui le porte.
 *
 * On lit les quarante caracteres qui precedent l'appel : `asUser(` donne
 * `authenticated`, tout le reste — `asService()`, ou une variable `service`
 * — donne `service_role`.
 */
function appels(): { fonction: string; role: string; ligne: number }[] {
  const trouves: { fonction: string; role: string; ligne: number }[] = []

  for (const m of worker.matchAll(/\.rpc\(\s*'([a-z_]+)'/g)) {
    const avant = worker.slice(Math.max(0, m.index - 60), m.index)
    trouves.push({
      fonction: m[1],
      role: /asUser\s*\(/.test(avant) ? 'authenticated' : 'service_role',
      ligne: worker.slice(0, m.index).split('\n').length,
    })
  }
  return trouves
}

/**
 * Le droit final d'un role sur une fonction, migrations jouees dans l'ordre.
 *
 * Quatre formes a reconnaitre, parce que ce depot emploie les quatre :
 *
 *   grant execute on function f(text) to r            — en clair
 *   revoke all on function f(text) from r             — en clair
 *   un bloc `do $$` qui cite `'f(text)'` et fait
 *     `execute format('grant … %s … to r')`           — par boucle
 *   le meme avec `revoke`                             — par boucle
 *
 * Dans un meme fichier, un `grant` l'emporte : c'est l'ordre qu'ecrit 0037,
 * « `revoke` d'abord, `grant` ensuite », et il le dit en commentaire.
 */
function droit(fonction: string, role: string): 'accorde' | 'refuse' | 'defaut' {
  let etat: 'accorde' | 'refuse' | 'defaut' = 'defaut'

  for (const { sql } of migrations) {
    const enClair = (verbe: string, prep: string) =>
      new RegExp(
        `${verbe} [a-z ]*on function ${fonction}\\([^)]*\\) ${prep} ${role}`,
      ).test(sql)

    const parBoucle = (verbe: string, prep: string) =>
      [...sql.matchAll(/do \$\$[\s\S]*?end \$\$/g)].some(
        (bloc) =>
          new RegExp(`'${fonction}\\([^)]*\\)'`).test(bloc[0]) &&
          new RegExp(`${verbe} [a-z ]*on function %s ${prep} ${role}`).test(
            bloc[0],
          ),
      )

    if (enClair('grant', 'to') || parBoucle('grant', 'to')) {
      etat = 'accorde'
    } else if (enClair('revoke', 'from') || parBoucle('revoke', 'from')) {
      etat = 'refuse'
    }
  }
  return etat
}

describe('le role qui appelle a le droit d appeler', () => {
  const liste = appels()

  it('la lecture trouve les appels', () => {
    assert.ok(
      liste.length >= 15,
      `seulement ${liste.length} appel(s) rpc : le motif a change`,
    )
    assert.ok(
      liste.some((a) => a.role === 'authenticated'),
      'aucun appel sous le jeton du lecteur : la lecture du role a cesse de '
        + 'distinguer `asUser` de `asService`',
    )
  })

  it('aucune fonction n’est fermee au role qui l’appelle', () => {
    const fautives = liste
      .filter(({ fonction, role }) => droit(fonction, role) === 'refuse')
      .map(
        ({ fonction, role, ligne }) =>
          `${fonction} : appelee ligne ${ligne} en tant que ${role}, et `
          + `revoquee de ${role}`,
      )

    assert.deepEqual(
      fautives,
      [],
      'ces routes renvoient 500 : la fonction est fermee au role qui '
        + 'l’appelle. « Le Worker, et lui seul » decrit qui declenche '
        + 'l’appel, pas quel role Postgres le porte — `asUser` porte '
        + '`authenticated`, meme quand c’est le Worker qui appelle.',
    )
  })

  it('et celle qui lit auth.uid() n’est pas reservee au service', () => {
    /*
     * Le cas qui ne se repare pas en accordant a `service_role` : sous la
     * cle de service, `auth.uid()` est nul. Une fonction qui en depend et
     * n'est ouverte qu'au service est inutilisable par tout le monde — elle
     * rend `false`, ou ne fait rien, sans lever.
     *
     * On ne regarde que celles qu'une route appelle : une fonction de
     * declencheur lit parfois `auth.uid()` et n'est appelee par personne.
     */
    const sql = migrations.map((m) => m.sql).join('\n')
    const fautives: string[] = []

    for (const { fonction, role } of liste) {
      if (role !== 'service_role') continue

      const debut = sql.indexOf(`function ${fonction}(`)
      if (debut < 0) continue

      /*
       * Le corps **sans ses commentaires**, et ce n'est pas un detail.
       *
       * Le 28/10, ce controle a accuse `enregistrer_appareil` alors qu'elle
       * est correcte : sa premiere version lisait `auth.uid()`, et le
       * commentaire qui explique POURQUOI on l'a retiree cite l'expression
       * deux fois. Le garde lisait donc sa propre justification.
       *
       * C'est la cinquieme fois dans ce depot — un `earningsOf`, un `ENDED`,
       * un `min-height: 100%`, un `create index` d'exemple, et celle-ci. La
       * regle tient en une ligne : un garde lit du code, jamais de la prose.
       */
      const corps = sql
        .slice(debut, sql.indexOf('$$;', debut))
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^[ 	]*--.*$/gm, '')

      if (!/auth\.uid\(\)/.test(corps)) continue

      fautives.push(
        `${fonction} : lit auth.uid() et n’est appelee que sous la cle de `
          + 'service, ou auth.uid() est nul',
      )
    }

    assert.deepEqual(fautives, [], fautives.join('\n'))
  })
})
