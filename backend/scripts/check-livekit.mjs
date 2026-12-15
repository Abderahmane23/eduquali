/**
 * Un cours en direct peut-il avoir lieu ? `npm run check:livekit`
 *
 * Trois questions :
 *   1. la cle de `backend/.env`, que `npm run secrets` envoie au serveur ;
 *   2. celle du serveur en ligne, la seule qui compte pour les eleves ;
 *   3. LiveKit nous appelle-t-il ? Sans son webhook, le cours a lieu mais
 *      aucune minute n'est comptee.
 *
 * N'affiche aucune valeur, seulement la reponse de LiveKit.
 */
import { createHmac } from 'node:crypto'

const cle = (process.env.LIVEKIT_API_KEY ?? '').trim()
const secret = (process.env.LIVEKIT_API_SECRET ?? '').trim()
const adresse = (process.env.LIVEKIT_URL ?? '').trim()
const serveur =
  process.env.API_EN_LIGNE ?? 'https://eduquali-api.abder4it.workers.dev/api/v1'

const b64 = (objet) => Buffer.from(JSON.stringify(objet)).toString('base64url')

async function heureDuServeur() {
  const r = await fetch(`${serveur}/health`)
  const dite = Date.parse(r.headers.get('date') ?? '')
  if (!Number.isFinite(dite)) return Date.now()
  const ecart = Math.round((dite - Date.now()) / 60_000)
  if (Math.abs(ecart) > 2) {
    console.log(`(L'horloge de ce poste est decalee de ${ecart} minutes.)`)
  }
  return dite
}

async function locale() {
  if (!cle || !secret || !adresse) return 'absente'
  // L'heure du SERVEUR, pas celle du poste. Une horloge en retard signe un
  // jeton deja expire, et LiveKit repond « invalid token » : le 16/12, ce
  // controle a accuse a tort une cle valable, sur un poste en retard de
  // treize heures.
  const n = Math.floor((await heureDuServeur()) / 1000)
  const corps = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    iss: cle, sub: cle, nbf: n - 60, exp: n + 60, video: { roomList: true },
  })}`
  const jeton = `${corps}.${createHmac('sha256', secret).update(corps).digest('base64url')}`
  const r = await fetch(
    `${adresse.replace(/^ws/, 'http').replace(/\/$/, '')}/twirp/livekit.RoomService/ListRooms`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
      body: '{}',
    },
  )
  return r.ok ? 'acceptee' : `REFUSEE (${r.status})`
}

async function enLigne() {
  const r = await fetch(`${serveur}/live/etat`, {
    headers: { 'X-Service-Key': process.env.SUPABASE_SERVICE_ROLE_KEY ?? '' },
  })
  const c = await r.json().catch(() => ({}))
  if (!r.ok) return { cle: `illisible (${r.status})`, presence: undefined }
  return {
    cle: c.acceptee
      ? 'acceptee'
      : `REFUSEE (${c.code ?? 'absente'}${c.motif ? ` : ${c.motif}` : ''})`,
    presence: c.dernierePresence,
  }
}

const [ici, la] = await Promise.all([locale(), enLigne()])
console.log(`Cle de backend/.env   : ${ici}`)
console.log(`Cle du serveur en ligne : ${la.cle}`)
console.log(`Derniere presence comptee : ${la.presence ?? 'aucune'}`)
if (la.presence === null) {
  console.log(
    '\nAucune presence n’a encore ete ecrite. Si un cours a deja eu lieu, le'
      + '\nwebhook n’est pas declare. Dans LiveKit Cloud : Settings, Webhooks,'
      + `\nAdd new webhook, adresse ${serveur}/live/webhooks/livekit`,
  )
}
if (la.cle !== 'acceptee') {
  console.log(
    '\nAucun cours en direct ne peut s’ouvrir. Dans LiveKit Cloud : Settings,'
      + '\nAPI Keys, creer une cle ; la mettre dans backend/.env (LIVEKIT_API_KEY,'
      + '\nLIVEKIT_API_SECRET, LIVEKIT_URL), puis l’envoyer au serveur.',
  )
  process.exitCode = 1
}
