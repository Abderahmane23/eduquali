/**
 * La regle CORS du seau R2 laisse-t-elle le site deposer une video ?
 *
 * Usage :
 *   npm run check:r2-cors
 *   npm run check:r2-cors -- https://eduquali.pages.dev
 *
 * --- Pourquoi ce controle existe ----------------------------------------
 *
 * Depuis A2, le site envoie la video **en parties, directement a R2**, et il
 * doit lire l'etiquette (`ETag`) que R2 rend pour chaque partie : c'est elle
 * qui permet le recollage.
 *
 * Un navigateur ne lit PAS un en-tete d'une reponse d'une autre origine, sauf
 * si le serveur l'expose. Sans `ExposeHeaders: ETag` dans la regle du seau,
 * `getResponseHeader('etag')` rend `null` — alors que l'envoi a parfaitement
 * reussi, et que les octets sont factures.
 *
 * **L'echec tombe a la derniere partie**, apres vingt minutes de ligne. C'est
 * exactement le genre de reglage qu'on croit avoir fait.
 *
 * Le telephone n'est pas concerne : ce n'est pas un navigateur, et rien ne
 * lui cache l'en-tete. Le chemin pouvait donc marcher d'un cote et pas de
 * l'autre, sans que rien ne le dise.
 *
 * --- Pourquoi aucune signature ici --------------------------------------
 *
 * Le pre-vol (`OPTIONS`) est traite par R2 **avant** l'authentification : il
 * repond sur n'importe quelle cle. Ce script n'a donc besoin d'aucun secret
 * de signature, et il ne depose rien.
 */

const endpoint = process.env.R2_ENDPOINT
const seau = process.env.R2_RECORDINGS_BUCKET

if (!endpoint || !seau) {
  console.error(
    'Il manque R2_ENDPOINT ou R2_RECORDINGS_BUCKET dans backend/.env.',
  )
  process.exit(1)
}

/** Les origines du site, telles que `wrangler.toml` les declare. */
const ORIGINES = process.argv.slice(2).filter((a) => a.startsWith('http'))
const aTester = ORIGINES.length > 0
  ? ORIGINES
  : [
      'https://eduquali.com',
      'https://www.eduquali.com',
      'https://eduquali.pages.dev',
      'http://localhost:5173',
    ]

const cible = `${endpoint.replace(/\/$/, '')}/${seau}/pre-vol-cors`

let toutVa = true

for (const origine of aTester) {
  let reponse
  try {
    reponse = await fetch(cible, {
      method: 'OPTIONS',
      headers: {
        Origin: origine,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    })
  } catch (cause) {
    console.error(`  ${origine} : injoignable — ${cause.message}`)
    toutVa = false
    continue
  }

  const permise = reponse.headers.get('access-control-allow-origin')
  const methodes = reponse.headers.get('access-control-allow-methods') ?? ''
  const exposes = (
    reponse.headers.get('access-control-expose-headers') ?? ''
  ).toLowerCase()

  const okOrigine = permise === origine || permise === '*'
  const okPut = methodes.toUpperCase().includes('PUT')
  const okEtag = exposes.split(',').some((h) => h.trim() === 'etag')

  console.log(`  ${origine}`)
  console.log(`    origine acceptee  : ${okOrigine ? 'oui' : 'NON'}`)
  console.log(`    PUT autorise      : ${okPut ? 'oui' : 'NON'}`)
  console.log(`    ETag expose       : ${okEtag ? 'oui' : 'NON'}`)

  if (!okOrigine || !okPut || !okEtag) toutVa = false
}

if (!toutVa) {
  console.error(
    [
      '',
      'Le depot d’une video DEPUIS LE SITE echouera a la derniere partie,',
      'apres que tous les octets sont passes.',
      '',
      'Dans Cloudflare : R2 > le seau > Settings > CORS Policy > Edit,',
      'et collez :',
      '',
      JSON.stringify(
        [
          {
            AllowedOrigins: aTester,
            AllowedMethods: ['PUT', 'GET', 'HEAD'],
            AllowedHeaders: ['content-type'],
            ExposeHeaders: ['ETag'],
            MaxAgeSeconds: 3600,
          },
        ],
        null,
        2,
      ),
      '',
      'Puis relancez ce controle.',
    ].join('\n'),
  )
  process.exit(1)
}

console.log('\nLe site peut deposer : origine, PUT et ETag sont en place.')
