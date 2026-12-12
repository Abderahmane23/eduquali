// Ce que Djomy sait faire, et ce que nous en utilisons.
//
// =========================================================================
// Pourquoi ce controle remplace `probe-djomy-payout.mjs`
// =========================================================================
//
// L'ancienne sonde DEVINAIT des noms de chemins. Elle en a essaye trente —
// payout, payouts, disbursement, transfer, withdraw, cashout, settlement… —
// et a conclu le 27/10 : « aucun versement sortant, les professeurs ne
// peuvent pas etre payes par l'API ».
//
// C'etait FAUX. `POST /v1/payout-orders` existe, et avec lui un `retry` par
// element. Le nom n'etait simplement pas dans la liste devinee.
//
// La specification complete etait publiee tout ce temps a
// `/documentation/openapi-partner.json`, nommee dans l'attribut
// `<redoc spec-url>` de la page de documentation.
//
// **Deviner des noms de chemins n'est pas decouvrir une API.** Ce controle
// lit donc la specification, et la compare a ce que notre client appelle.
//
// Il ne fait AUCUN appel a l'API : il lit un document public et un fichier
// du depot. Rien ne bouge, rien ne coute, et il peut tourner dans `check`.

import { readFileSync } from 'node:fs'

const SPEC = 'https://developers.djomy.africa/documentation/openapi-partner.json'

const client = readFileSync(
  new URL('../api/_lib/djomy.ts', import.meta.url),
  'utf-8',
)

let spec
try {
  const r = await fetch(SPEC)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  spec = await r.json()
} catch (cause) {
  // Hors ligne, ce controle ne doit pas faire echouer la chaine : il decrit
  // un service tiers, pas notre code.
  console.log(`Specification Djomy injoignable (${cause.message}).`)
  console.log('Controle ignore — il lit un document public.')
  process.exit(0)
}

/** Les operations publiees, hors le gabarit de webhook. */
const operations = []
for (const [chemin, methodes] of Object.entries(spec.paths ?? {})) {
  if (chemin.startsWith('/votre-')) continue
  for (const [methode, op] of Object.entries(methodes)) {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(methode)) continue
    operations.push({
      chemin,
      methode: methode.toUpperCase(),
      resume: op.summary ?? '',
    })
  }
}

console.log(`${spec.info?.title ?? 'Djomy'} — ${operations.length} operations publiees.\n`)

/*
 * Ce que notre client appelle. On cherche le chemin en toutes lettres dans
 * `djomy.ts` — les gabarits (`/v1/payments/${id}/status`) sont ramenes a
 * leur forme de specification.
 */
const normalise = (c) => c.replace(/\{[^}]+\}/g, '{}')
const appelle = (chemin) => {
  const motif = normalise(chemin)
    .split('{}')
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^\'"`]*')
  return new RegExp(motif).test(client)
}

const utilises = []
const absents = []
for (const op of operations) {
  ;(appelle(op.chemin) ? utilises : absents).push(op)
}

console.log(`UTILISEES (${utilises.length})`)
for (const op of utilises) {
  console.log(`  ${op.methode.padEnd(6)} ${op.chemin}`)
}

console.log(`\nPUBLIEES ET NON UTILISEES (${absents.length})`)
for (const op of absents) {
  console.log(`  ${op.methode.padEnd(6)} ${op.chemin.padEnd(50)} ${op.resume}`)
}

/*
 * Les capacites qui changent une decision de produit. Les nommer ici les
 * rend visibles a chaque passage, au lieu d'attendre que quelqu'un relise la
 * specification.
 */
const DECISIVES = [
  {
    chemin: '/v1/payout-orders',
    methode: 'POST',
    pourquoi:
      'verser aux professeurs. Son absence supposee a fait ecrire le 27/10 '
      + 'que les retraits resteraient manuels indefiniment.',
  },
  {
    chemin: '/v1/topups',
    methode: 'GET',
    pourquoi:
      'le solde dont les versements partent. `isTopupRequired` est vrai : '
      + 'un versement sur un solde vide echoue.',
  },
  {
    chemin: '/v1/payments/{transactionReference}/confirmOTP',
    methode: 'POST',
    pourquoi:
      'certains moyens demandent un code a usage unique. Le parcours '
      + 'd\'achat ne gere pas cette etape.',
  },
]

console.log('\nCAPACITES DECISIVES')
let manquantes = 0
for (const d of DECISIVES) {
  const existe = operations.some(
    (op) => op.chemin === d.chemin && op.methode === d.methode,
  )
  const branchee = existe && appelle(d.chemin)
  const etat = !existe ? 'ABSENTE DE LA SPEC' : branchee ? 'branchee' : 'PAS BRANCHEE'
  console.log(`  ${etat.padEnd(18)} ${d.methode} ${d.chemin}`)
  console.log(`       ${d.pourquoi}`)
  if (existe && !branchee) manquantes += 1
}

console.log(
  `\n${manquantes} capacite(s) decisive(s) publiee(s) et non branchee(s).`,
)

/*
 * On ne fait PAS echouer la chaine pour cela.
 *
 * Ne pas brancher une capacite est une decision de produit — les versements
 * demandent une avance de tresorerie, et c'est une decision qui ne se prend
 * pas dans un script. Ce controle existe pour que la decision soit prise en
 * connaissance de cause, pas pour la forcer.
 */
process.exit(0)
