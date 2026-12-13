/**
 * Pose les migrations qui manquent sur la base Supabase.
 *
 * Usage :
 *   npm run db:push                      # dit ce qu'il ferait, ne touche a rien
 *   npm run db:baseline -- 0068          # note 0001..0068 comme deja posees
 *   npm run db:push:poser                # pose ce qui manque
 *
 * --- La premiere fois, il faut une mise a niveau ------------------------
 *
 * Le registre n'existe pas sur une base qui tournait avant ce script. Sans
 * mise a niveau, il croirait que TOUTES les migrations sont a poser et
 * rejouerait le dossier depuis `0001` sur une base de production. Beaucoup
 * sont ecrites en `if not exists` et passeraient ; d'autres non. C'est le
 * genre d'accident qu'on ne repare pas.
 *
 * `--baseline 0068` note donc 0001 a 0068 comme posees **sans rien
 * executer**, et le script refuse `--poser` tant que le registre est vide.
 *
 * --- Pourquoi ce script, alors que la cle de service existe deja ---------
 *
 * Parce que la cle de service parle a **PostgREST**, qui lit et ecrit des
 * LIGNES. Elle ne sait pas executer `alter table` : le DDL ne passe pas par
 * la. C'est pourquoi aucun script existant ne pose de migration, et c'est
 * pourquoi il faut ici un second secret.
 *
 * --- Ce qu'il ne fait jamais ---------------------------------------------
 *
 * Il n'affiche aucun secret, ni dans sa sortie, ni dans un message d'erreur.
 * Le jeton est lu dans l'environnement et passe a `fetch` ; il ne traverse
 * jamais `console.log`.
 *
 * --- Rejouable, et c'est la seule chose qui compte ici --------------------
 *
 * Une table `schema_migrations` garde ce qui est pose. Relancer le script ne
 * rejoue rien : sans cela, repasser une migration deja appliquee ferait
 * echouer celles qui ne sont pas ecrites pour l'etre — et on ne saurait plus
 * ou on en est, sur une base de production.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const dossier = join(ici, '..', 'supabase', 'migrations')

const jeton = process.env.SUPABASE_ACCESS_TOKEN
const projet = process.env.SUPABASE_PROJECT_REF

if (!jeton || !projet) {
  console.error(
    [
      'Il manque de quoi parler a la base.',
      '',
      'Dans backend/.env, ajoutez les deux lignes :',
      '',
      '  SUPABASE_PROJECT_REF=shsjcatuqfnwsmbujkfc',
      '  SUPABASE_ACCESS_TOKEN=<votre jeton>',
      '',
      'Le jeton se cree ici, une fois connecte :',
      '  https://supabase.com/dashboard/account/tokens',
      '',
      'Il donne acces a TOUS vos projets Supabase : gardez-le comme un mot',
      'de passe, et revoquez-le sur la meme page une fois les migrations',
      'posees si vous ne voulez pas le garder.',
    ].join('\n'),
  )
  process.exit(1)
}

const poser = process.argv.includes('--poser')

/** `--baseline 0068` : le numero de la derniere migration deja sur la base. */
function baselineDemandee() {
  const index = process.argv.indexOf('--baseline')
  if (index === -1) return null
  const valeur = process.argv[index + 1]
  if (!valeur || !/^\d{1,4}$/.test(valeur)) {
    console.error(
      'Usage : npm run db:baseline -- 0068  (le numero de la derniere '
        + 'migration deja posee sur la base)',
    )
    process.exit(1)
  }
  return valeur.padStart(4, '0')
}

/** Execute du SQL sur la base du projet. Ne rend jamais le jeton. */
async function sql(requete) {
  const reponse = await fetch(
    `https://api.supabase.com/v1/projects/${projet}/database/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jeton}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: requete }),
    },
  )

  const texte = await reponse.text()
  if (!reponse.ok) {
    // Le corps de la reponse porte le message de Postgres, jamais le jeton :
    // il n'est que dans l'en-tete, qu'on ne relit pas.
    throw new Error(`${reponse.status} — ${texte.slice(0, 2000)}`)
  }
  try {
    return JSON.parse(texte)
  } catch {
    return []
  }
}

async function main() {
  // Le registre, avant tout le reste. `if not exists` : un deuxieme passage
  // ne doit rien casser.
  await sql(`
    create table if not exists schema_migrations (
      name       text primary key,
      applied_at timestamptz not null default now()
    );
  `)

  const posees = new Set(
    (await sql('select name from schema_migrations;')).map((l) => l.name),
  )

  const fichiers = readdirSync(dossier)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  const baseline = baselineDemandee()
  if (baseline !== null) {
    const jusqua = fichiers.filter((f) => f.slice(0, 4) <= baseline)
    if (jusqua.length === 0) {
      console.error(`Aucune migration jusqu'a ${baseline}.`)
      process.exit(1)
    }
    // Une seule instruction : un `insert` par fichier ferait soixante-huit
    // allers-retours, et une coupure au milieu laisserait un registre
    // incomplet — c'est-a-dire le probleme qu'on vient resoudre.
    const valeurs = jusqua
      .map((f) => `('${f.replace(/'/g, "''")}')`)
      .join(', ')
    await sql(
      `insert into schema_migrations (name) values ${valeurs}
       on conflict (name) do nothing;`,
    )
    console.log(
      `${jusqua.length} migrations notees comme deja posees `
        + `(0001 a ${baseline}). Rien n'a ete execute.`,
    )
    console.log('\nRelancez `npm run db:push` pour voir ce qui reste.')
    return
  }

  const aPoser = fichiers.filter((f) => !posees.has(f))

  console.log(`${fichiers.length} migrations dans le dossier.`)
  console.log(`${posees.size} deja posees sur la base.`)

  /*
   * Le garde-fou de la premiere fois.
   *
   * Un registre vide sur une base qui tourne depuis des mois ne veut pas
   * dire « base neuve » : il veut dire « ce script n'a jamais tourne ».
   * Poser le dossier entier sur une base de production est l'accident qu'on
   * ne repare pas, et il ne leverait qu'a la premiere migration qui n'est
   * pas ecrite en `if not exists` — apres que les precedentes sont passees.
   */
  if (posees.size === 0 && aPoser.length > 5) {
    console.error(
      [
        '',
        'Le registre est vide et il y a ' + aPoser.length + ' migrations.',
        '',
        'Sur une base qui tourne deja, cela veut dire que ce script n’a',
        'jamais servi — et non que la base est neuve. Les poser toutes',
        'rejouerait le dossier depuis 0001 sur la production.',
        '',
        'Notez d’abord ce qui est deja en place, sans rien executer :',
        '',
        '  npm run db:baseline -- 0068',
        '',
        '(0068 = la derniere migration deja posee a la main.)',
      ].join('\n'),
    )
    process.exit(1)
  }

  if (aPoser.length === 0) {
    console.log('\nRien a poser : la base est a jour.')
    return
  }

  console.log(`\n${aPoser.length} a poser :`)
  for (const f of aPoser) console.log(`  ${f}`)

  if (!poser) {
    console.log(
      '\nRien n’a ete fait. Relancez avec --poser pour les appliquer.',
    )
    return
  }

  console.log('')
  for (const fichier of aPoser) {
    process.stdout.write(`  ${fichier} … `)
    const contenu = readFileSync(join(dossier, fichier), 'utf8')
    try {
      await sql(contenu)
      /*
       * Le registre APRES la migration, et jamais l'inverse.
       *
       * Dans l'autre sens, une migration qui echoue serait quand meme notee
       * comme posee : le prochain passage la sauterait, et la base resterait
       * a moitie migree sans que rien ne le dise.
       */
      await sql(
        `insert into schema_migrations (name) values ('${fichier.replace(/'/g, "''")}')
         on conflict (name) do nothing;`,
      )
      console.log('posee')
    } catch (cause) {
      console.log('ECHEC')
      console.error(`\n${cause.message}\n`)
      console.error(
        'Arret ici : les suivantes ne sont pas posees. Corrigez, puis '
          + 'relancez — ce qui est passe ne sera pas rejoue.',
      )
      process.exit(1)
    }
  }

  console.log('\nFini.')
}

main().catch((cause) => {
  /*
   * La cause, et non le seul message.
   *
   * `fetch` d'undici rend « fetch failed » pour tout : reseau coupe, TLS
   * refuse, en-tete invalide. Ce message seul envoie chercher un probleme de
   * reseau la ou le jeton porte un retour a la ligne. La cause le dit.
   *
   * Le jeton ne traverse jamais cette sortie : il n'est que dans l'en-tete
   * de la requete, et undici ne le recopie pas dans ses erreurs.
   */
  console.error(cause.message)
  if (cause.cause) {
    console.error(`  cause : ${cause.cause.message ?? cause.cause}`)
    if (cause.cause.code) console.error(`  code  : ${cause.cause.code}`)
  }
  process.exit(1)
})
