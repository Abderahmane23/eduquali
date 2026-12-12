/**
 * Le corpus documentaire est-il dans un état où l'on peut s'y fier ?
 *
 * === La panne que ce script existe pour voir ==============================
 *
 * **Un corpus à moitié vectorisé répond quand même.** Les fragments sans
 * vecteur sont simplement invisibles à la recherche : l'assistant compose sa
 * réponse à partir de la moitié des documents, cite ses sources, et a l'air
 * de marcher.
 *
 * C'est la panne la plus probable de cette fonctionnalité et la plus
 * silencieuse. Une ingestion qui s'arrête au milieu — un délai, une facture
 * atteinte, un `Ctrl-C` — ne laisse aucune erreur derrière elle, juste des
 * lignes avec `embedding is null`.
 *
 * === La seconde, plus rare et plus grave ==================================
 *
 * **Deux modèles d'embedding dans la même table.** La distance cosinus entre
 * deux espaces différents n'a aucun sens : la recherche rend des résultats,
 * simplement moins bons, et personne ne peut le voir en les lisant.
 *
 * Ce script refuse le feu vert dès qu'il y a plus d'un modèle. C'est la seule
 * des deux qui ne se rattrape pas en relançant l'ingestion.
 *
 *   node --env-file=.env scripts/check-corpus.mjs
 */

import { readFileSync } from 'node:fs'

const racine = new URL('../', import.meta.url)

function env() {
  const valeurs = {}
  for (const ligne of readFileSync(new URL('.env', racine), 'utf-8').split(
    '\n',
  )) {
    const coupe = ligne.indexOf('=')
    if (coupe <= 0 || ligne.trimStart().startsWith('#')) continue
    valeurs[ligne.slice(0, coupe).trim()] = ligne
      .slice(coupe + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
  }
  return valeurs
}

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: cle } = env()
if (!url || !cle) {
  console.error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manque dans .env.')
  process.exit(1)
}

const entetes = { apikey: cle, Authorization: `Bearer ${cle}` }

/** Combien de lignes répondent à ce filtre, sans en rapatrier aucune. */
async function compter(table, filtre = '') {
  const reponse = await fetch(
    `${url}/rest/v1/${table}?select=id&limit=1${filtre}`,
    { headers: { ...entetes, Prefer: 'count=exact' } },
  )
  if (!reponse.ok) return { ok: false, statut: reponse.status }
  // `content-range` vaut « 0-0/1234 » : le total est après la barre.
  const plage = reponse.headers.get('content-range') ?? '*/0'
  return { ok: true, total: Number(plage.split('/')[1] ?? 0) }
}

const documents = await compter('documents')

/*
 * La table n'existe pas encore : ce n'est pas une faute.
 *
 * La migration 0051 pose la place ; l'ingestion viendra avec le découpage,
 * qui se décide en lisant les documents. Dire « pas encore de corpus » et
 * sortir à zéro est la réponse juste — un script qui échoue parce qu'une
 * fonctionnalité n'est pas commencée apprend à être ignoré.
 */
if (!documents.ok) {
  console.log(
    documents.statut === 404
      ? 'Pas de corpus : la migration 0051 n’est pas posée. Rien à vérifier.'
      : `Corpus illisible : ${documents.statut}.`,
  )
  process.exit(documents.statut === 404 ? 0 : 1)
}

if (documents.total === 0) {
  console.log('Aucun document ingéré. Rien à vérifier.')
  process.exit(0)
}

const fragments = await compter('chunks')
const sansVecteur = await compter('chunks', '&embedding=is.null')

// Les modèles distincts. Une page suffit : s'il y en a plus d'un, il apparaît.
const reponse = await fetch(
  `${url}/rest/v1/chunks?select=embedding_model&embedding_model=not.is.null&limit=10000`,
  { headers: entetes },
)
const modeles = reponse.ok
  ? [...new Set((await reponse.json()).map((l) => l.embedding_model))]
  : []

console.log(`${documents.total} document(s), ${fragments.total} fragment(s).`)
console.log(
  `${sansVecteur.total} sans vecteur, ${modeles.length} modèle(s) distinct(s).`,
)
console.log()

const fautes = []

if (sansVecteur.total > 0) {
  const part = ((sansVecteur.total / fragments.total) * 100).toFixed(1);
  fautes.push(
    `${sansVecteur.total} fragment(s) sur ${fragments.total} (${part} %) `
      + 'n’ont pas de vecteur.\n'
      + '  Ils sont **invisibles à la recherche** : l’assistant répondra à '
      + 'partir du reste, citera ses sources, et aura l’air de marcher.\n'
      + '  Relancez l’ingestion : la reprise est automatique '
      + '(`where embedding is null`).',
  )
}

if (modeles.length > 1) {
  fautes.push(
    `Deux modèles d’embedding coexistent : ${modeles.join(', ')}.\n`
      + '  La distance cosinus entre deux espaces différents n’a aucun sens. '
      + 'La recherche rend des résultats, simplement moins bons, et personne '
      + 'ne peut le voir en les lisant.\n'
      + '  Re-vectorisez tout avec un seul modèle. C’est la seule des deux '
      + 'fautes qui ne se rattrape pas en relançant.',
  )
}

/*
 * Un document sans licence ne peut pas exister — la contrainte de la base
 * l'interdit. On vérifie quand même la répartition, parce que c'est elle qu'on
 * veut relire avant d'ouvrir le corpus à des réponses publiques.
 */
const sousLicence = await compter('documents', '&licence=neq.DOMAINE_PUBLIC')
if (sousLicence.ok && sousLicence.total > 0) {
  console.log(
    `Note : ${sousLicence.total} document(s) ne sont pas du domaine public. `
      + 'Leur citation dans une réponse engage le droit d’usage déclaré.',
  )
  console.log()
}

if (fautes.length === 0) {
  console.log('Le corpus est entièrement vectorisé, avec un seul modèle.')
  process.exit(0)
}

for (const faute of fautes) console.error(`✗ ${faute}`)
process.exit(1)
