/**
 * Les clés R2 marchent-elles ? `npm run check:r2` (17/12)
 *
 * Deux questions, parce que ce sont deux jeux de clés :
 *   1. celles de `backend/.env`, que `npm run secrets` envoie au serveur ;
 *   2. celles du serveur en ligne, les seules qui comptent pour les cours
 *      enregistrés et les pièces déposées.
 *
 * Chaque dépôt reçoit un petit fichier, le relit, puis l'efface. N'affiche
 * aucune valeur : seulement oui/non et le code d'erreur de R2.
 */
import { R2 } from '../api/_lib/r2.ts'
import { essaiDuDepot } from '../api/_lib/controle-stockage.ts'

const serveur =
  process.env.API_EN_LIGNE ?? 'https://eduquali-api.abder4it.workers.dev/api/v1'
const lire = (nom) => (process.env[nom] ?? '').trim()

// L'heure du SERVEUR : ce poste retarde de plus de treize heures, et R2
// refuse une signature datée de si loin (`RequestTimeTooSkewed`).
const reponse = await fetch(`${serveur}/health`)
const ecart = (Date.parse(reponse.headers.get('date') ?? '') || Date.now()) - Date.now()
if (Math.abs(ecart) > 120_000) {
  console.log(`(L'horloge de ce poste est decalee de ${Math.round(ecart / 60_000)} minutes.)`)
}
const maintenant = () => new Date(Date.now() + ecart)

const dire = (nom, essai) => {
  if (!essai || essai.configure === false) {
    console.log(`  ${nom} : non configure`)
    return false
  }
  const ok = essai.ecriture && essai.lecture && essai.suppression
  console.log(
    `  ${nom} : ${ok ? 'OK' : 'ECHEC'} (depot ${essai.ecriture ? 'oui' : 'non'}, `
      + `lecture ${essai.lecture ? 'oui' : 'non'}, effacement ${essai.suppression ? 'oui' : 'non'})`
      + (ok ? '' : ` ${essai.statut ?? ''} ${essai.motif ?? ''}`),
  )
  return ok
}

const base = {
  endpoint: lire('R2_ENDPOINT'),
  accessKey: lire('R2_ACCESS_KEY_ID'),
  secret: lire('R2_SECRET_ACCESS_KEY'),
  region: lire('R2_REGION') || 'auto',
}
const depots = {
  enregistrements: lire('R2_RECORDINGS_BUCKET'),
  documents: lire('R2_DOCUMENTS_BUCKET') || lire('R2_RECORDINGS_BUCKET'),
}

let toutVa = true
console.log('Cles de backend/.env :')
for (const [nom, bucket] of Object.entries(depots)) {
  const config = { ...base, bucket }
  const essai = R2.isConfigured(config)
    ? await essaiDuDepot(new R2(config), maintenant)
    : { configure: false }
  toutVa = dire(nom, essai) && toutVa
}

console.log('Cles du serveur en ligne :')
const etat = await fetch(`${serveur}/stockage/etat`, {
  headers: { 'X-Service-Key': process.env.SUPABASE_SERVICE_ROLE_KEY ?? '' },
})
if (!etat.ok) {
  console.log(`  illisible (${etat.status})`)
  toutVa = false
} else {
  const corps = await etat.json()
  toutVa = dire('enregistrements', corps.enregistrements) && toutVa
  toutVa = dire('documents', corps.documents) && toutVa
  const s = corps.stream ?? {}
  if (s.configure === false) {
    console.log('  stream : non configure')
    toutVa = false
  } else if (s.acceptee) {
    console.log(`  stream : OK (${s.videos} video(s), ${Math.round(s.minutes)} min stockees sur ${s.limite})`)
  } else {
    console.log(`  stream : REFUSE (${s.code ?? ''} ${s.motif ?? ''})`)
    toutVa = false
  }
}

if (!toutVa) {
  console.log(
    '\nSi la cle locale marche et pas celle du serveur : `npm run secrets` pour'
      + '\nl’envoyer. Si aucune ne marche : InvalidAccessKeyId ou SignatureDoesNotMatch'
      + '\n= cle ou secret faux ; NoSuchBucket = nom du depot ; AccessDenied = droits du jeton.',
  )
  process.exitCode = 1
}
