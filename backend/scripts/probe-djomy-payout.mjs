// ⚠ CETTE SONDE A DONNE UNE REPONSE FAUSSE — ne pas s'y fier (30/10)
//
// Elle a conclu le 27/10 : « aucun versement sortant, les professeurs ne
// peuvent pas etre payes par l'API ». C'est FAUX. `POST /v1/payout-orders`
// existe, avec un `retry` par element.
//
// Son defaut n'est pas un bogue, c'est sa METHODE : elle devine des noms de
// chemins et conclut de leur absence. Elle en a essaye trente, et jamais
// `payout-orders`.
//
// La specification complete etait publiee tout ce temps a
// `developers.djomy.africa/documentation/openapi-partner.json`, nommee dans
// l'attribut `<redoc spec-url>` de la page de documentation.
//
// Remplacee par `check-djomy.mjs`, qui LIT la specification et la compare a
// ce que notre client appelle. Gardee ici parce qu'un raisonnement faux vaut
// d'etre relu : l'oracle qu'elle exploite est astucieux, et c'est bien ce qui
// l'a rendue convaincante.

/**
 * Djomy sait-il **verser** de l'argent, et non seulement en encaisser ?
 *
 * === Pourquoi cette question décide d'une fonctionnalité entière =========
 *
 * `api/_lib/djomy.ts` sait encaisser : `chargeWallet`, `chargeByGateway`,
 * `paymentStatus`, `verifyWebhook`. Il n'a **aucune méthode de versement**.
 *
 * Et `/operations/payouts/:id/decision` ne fait qu'écrire un statut : pas
 * d'appel, pas de transfert. Un professeur demande son retrait, un opérateur
 * marque « remis », et le virement se fait **à la main, en dehors du
 * produit**.
 *
 * Si Djomy expose un versement, c'est quelques centaines de lignes. S'il n'en
 * expose pas, les professeurs seront payés à la main indéfiniment — et ça
 * change ce qu'on peut promettre dans l'application.
 *
 * === Ce que ce script fait, et surtout ce qu'il NE fait pas ==============
 *
 * Il **lit**. Il s'authentifie, puis interroge les chemins les plus probables
 * d'un versement en `GET`, et rapporte ce que le serveur répond.
 *
 * Il **n'initie aucun transfert**, même en bac à sable. Un versement est une
 * écriture : la découvrir en l'essayant mélangerait « l'API existe » et
 * « j'ai déplacé de l'argent ». Le premier se mesure sans le second.
 *
 * Un `404` dit « ce chemin n'existe pas ». Un `405` dit « il existe, mais pas
 * en lecture » — ce qui est **la réponse qu'on espère** : le point d'entrée
 * est là, et il attend un `POST`.
 *
 *   node --env-file=.env scripts/probe-djomy-payout.mjs
 */

const base = (process.env.DJOMY_BASE_URL ?? '').replace(/\/+$/, '')
const clientId = process.env.DJOMY_CLIENT_ID ?? ''
const clientSecret = process.env.DJOMY_CLIENT_SECRET ?? ''

if (!base || !clientId || !clientSecret) {
  console.error(
    'DJOMY_BASE_URL, DJOMY_CLIENT_ID ou DJOMY_CLIENT_SECRET manque dans .env.',
  )
  process.exit(1)
}

console.log(`Hôte : ${base}`)
console.log(
  /sandbox|test|staging/i.test(base)
    ? 'Bac à sable, d’après le nom d’hôte.'
    : '⚠ Le nom d’hôte ne dit pas « sandbox ». À vérifier avant tout POST.',
)
console.log()

/** La signature HMAC que l'API attend dans son en-tête. */
async function apiKeyHeader() {
  const cle = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(clientSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    cle,
    new TextEncoder().encode(clientId),
  )
  const hex = [...new Uint8Array(signature)]
    .map((o) => o.toString(16).padStart(2, '0'))
    .join('')
  return `${clientId}:${hex}`
}

const entete = await apiKeyHeader()

// --- 1. S'authentifier ------------------------------------------------------
const auth = await fetch(`${base}/v1/auth`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Api-Key': entete,
  },
  body: '{}',
})

const corpsAuth = await auth.text()
if (!auth.ok) {
  console.error(`L’authentification a échoué : ${auth.status}`)
  console.error(corpsAuth.slice(0, 400))
  process.exit(1)
}

let jeton = ''
try {
  const donnees = JSON.parse(corpsAuth)
  jeton =
    donnees?.data?.accessToken
    ?? donnees?.accessToken
    ?? donnees?.data?.access_token
    ?? donnees?.access_token
    ?? ''
} catch {
  // Rien : le message ci-dessous le dira.
}

if (!jeton) {
  console.error('Authentifié, mais aucun jeton trouvé dans la réponse :')
  console.error(corpsAuth.slice(0, 400))
  process.exit(1)
}

console.log('✓ Authentification réussie.')
console.log()

/** Un chemin, interrogé en lecture seule. */
async function sonder(chemin) {
  try {
    const r = await fetch(`${base}${chemin}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${jeton}`,
        'X-Api-Key': entete,
        Accept: 'application/json',
      },
    })
    const texte = await r.text()
    return { statut: r.status, corps: texte.slice(0, 180) }
  } catch (cause) {
    return { statut: 0, corps: String(cause).slice(0, 120) }
  }
}

/*
 * Les chemins les plus probables, et pourquoi ceux-là.
 *
 * Les noms viennent des conventions des agrégateurs de mobile money d'Afrique
 * de l'Ouest : « payout », « disbursement », « transfer », « cashout ». On
 * essaie aussi la racine et la documentation, qui répondent parfois avec la
 * liste des points d'entrée — ce qui vaut mieux que de deviner.
 */
const chemins = [
  '/v1/payouts',
  '/v1/payout',
  '/v1/disbursements',
  '/v1/disbursement',
  '/v1/transfers',
  '/v1/transfer',
  '/v1/cashout',
  '/v1/withdrawals',
  '/v1/balance',
  '/v1/wallets',
  '/v1/account/balance',
  '/v1',
  '/openapi.json',
  '/swagger.json',
  '/docs',
]

const interessants = []
for (const chemin of chemins) {
  const r = await sonder(chemin)
  const marque =
    r.statut === 404 ? '  ' : r.statut === 0 ? '!!' : '→ '
  console.log(`${marque} ${String(r.statut).padEnd(4)} ${chemin}`)
  if (r.statut !== 404 && r.statut !== 0) {
    interessants.push({ chemin, ...r })
  }
}

console.log()
if (interessants.length === 0) {
  console.log(
    'Aucun chemin de versement ne répond. Deux lectures possibles, et il faut '
      + 'demander à Djomy laquelle :',
  )
  console.log('  — l’API ne fait pas de versement sortant ;')
  console.log('  — elle le fait sous un nom que ce script n’a pas essayé.')
  console.log()
  console.log(
    'Dans les deux cas, la question à leur poser est la même : « votre API '
      + 'permet-elle de verser vers Orange Money et MTN, et par quel point '
      + 'd’entrée ? »',
  )
  process.exit(0)
}

console.log('Ce qui a répondu autre chose qu’un 404 :')
for (const r of interessants) {
  console.log()
  console.log(`  ${r.chemin} → ${r.statut}`)
  console.log(`  ${r.corps}`)
}
console.log()
console.log(
  'Un 405 est une bonne nouvelle : le point d’entrée existe et attend un '
    + 'POST. Un 401 ou 403 dit qu’il existe mais que ce compte n’y a pas '
    + 'droit — ce qui se demande à Djomy.',
)
