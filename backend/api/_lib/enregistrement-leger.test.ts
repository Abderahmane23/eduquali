import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { MARGES_D_ARRET, doitArreterLEnregistrement, presenceUtile } from './enregistrement.ts'
import { ENCODAGE, LiveKit, fichierTermine, octetsParSeconde } from './livekit.ts'
import { R2 } from './r2.ts'

/**
 * Les enregistrements légers (31/12).
 *
 * Les séances restent dans R2, au poids d'un téléphone guinéen, au lieu de
 * passer par Cloudflare Stream. Ce fichier tient les trois choses qui
 * décident de la facture et du forfait de l'élève : le débit de l'encodage,
 * l'arrêt des enregistrements oubliés, et la lecture sans Stream.
 */

const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf8')

const MO = 1_000_000

test('une heure de vidéo pèse environ 135 Mo, une heure d’audio environ 22 Mo', () => {
  assert.equal(ENCODAGE.video.width, 640)
  assert.equal(ENCODAGE.video.height, 360)
  assert.ok(ENCODAGE.video.video_bitrate + ENCODAGE.video.audio_bitrate <= 300)
  assert.equal(Math.round((octetsParSeconde('video') * 3600) / MO), 134)
  assert.equal(Math.round((octetsParSeconde('audio') * 3600) / MO), 22)
})

test('H.264 et AAC : ce que tout téléphone décode en matériel', () => {
  assert.equal(ENCODAGE.video.video_codec, 'H264_MAIN')
  assert.equal(ENCODAGE.video.audio_codec, 'AAC')
  assert.equal(ENCODAGE.audio.audio_codec, 'AAC')
})

/** Capture le corps de la requête que LiveKit recevrait. */
async function corpsDeDemarrage(format: 'video' | 'audio'): Promise<Record<string, unknown>> {
  const avant = globalThis.fetch
  let corps: Record<string, unknown> = {}
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    corps = JSON.parse(String(init?.body ?? '{}'))
    return new Response(JSON.stringify({ egress_id: 'EG_test' }), { status: 200 })
  }) as typeof fetch
  try {
    const livekit = new LiveKit({
      url: 'wss://projet-test.livekit.cloud',
      apiKey: 'APItest',
      apiSecret: 'secret-de-test-assez-long',
    })
    const id = await livekit.startRecording({
      sessionId: 's1',
      s3: { endpoint: 'https://r2.test', bucket: 'b', accessKey: 'a', secret: 's' },
      filename: format === 'audio' ? 'seances/s1-audio.m4a' : 'seances/s1.mp4',
      format,
    })
    assert.equal(id, 'EG_test')
  } finally {
    globalThis.fetch = avant
  }
  return corps
}

test('la vidéo part en 360p, mise en page « orateur »', async () => {
  const corps = await corpsDeDemarrage('video')
  assert.equal(corps.layout, 'speaker')
  assert.equal((corps.advanced as Record<string, unknown>).height, 360)
  assert.equal(corps.audio_only, undefined)
  const sortie = (corps.file_outputs as Array<Record<string, unknown>>)[0]
  assert.equal(sortie.file_type, 'MP4')
  assert.equal(sortie.filepath, 'seances/s1.mp4')
})

test('l’audio seul part sans mise en page : c’est la condition du tarif audio', async () => {
  const corps = await corpsDeDemarrage('audio')
  assert.equal(corps.audio_only, true)
  assert.equal(corps.layout, undefined)
  assert.equal((corps.advanced as Record<string, unknown>).audio_bitrate, 48)
})

test('le fichier d’un egress terminé : taille et durée lues, échecs écartés', () => {
  assert.deepEqual(
    fichierTermine({
      status: 'EGRESS_COMPLETE',
      fileResults: [{ size: '135000000', duration: '3600000000000' }],
    }),
    { octets: 135_000_000, secondes: 3600 },
  )
  // Trois heures chez LiveKit Cloud : le fichier existe jusqu'à la limite.
  assert.ok(fichierTermine({ status: 'EGRESS_LIMIT_REACHED', fileResults: [{ size: 10 }] }))
  assert.equal(fichierTermine({ status: 'EGRESS_FAILED', fileResults: [{ size: 10 }] }), null)
  assert.equal(fichierTermine({ status: 'EGRESS_ABORTED' }), null)
  assert.equal(fichierTermine({ status: 'EGRESS_COMPLETE', fileResults: [{ size: '0' }] }), null)
  assert.equal(fichierTermine(undefined), null)
})

const debut = new Date('2026-12-31T18:00:00Z')
const apres = (minutes: number) => new Date(debut.getTime() + (90 + minutes) * 60_000)

test('un enregistrement oublié s’arrête trente minutes après la fin si le professeur est parti', () => {
  const base = { debut, dureeMinutes: 90 }
  assert.equal(doitArreterLEnregistrement({ ...base, maintenant: apres(10), professeurPresent: false }), false)
  assert.equal(doitArreterLEnregistrement({ ...base, maintenant: apres(30), professeurPresent: false }), true)
  assert.equal(doitArreterLEnregistrement({ ...base, maintenant: apres(45), professeurPresent: true }), false)
  assert.equal(doitArreterLEnregistrement({ ...base, maintenant: apres(60), professeurPresent: true }), true)
})

test('on ne demande à LiveKit qui est là que lorsque la réponse change la décision', () => {
  const base = { debut, dureeMinutes: 90 }
  assert.equal(presenceUtile({ ...base, maintenant: apres(10) }), false)
  assert.equal(presenceUtile({ ...base, maintenant: apres(40) }), true)
  assert.equal(presenceUtile({ ...base, maintenant: apres(MARGES_D_ARRET.maximumMinutes) }), false)
})

test('la marge d’arrêt ne coupe jamais un cours que le serveur laisserait ouvrir', () => {
  // La salle s'ouvre jusqu'à trente minutes après la fin prévue.
  assert.match(routes, /maintenant > debut \+ duree \+ 30 \* 60_000/)
  assert.ok(MARGES_D_ARRET.sansProfesseurMinutes >= 30)
})

test('le passage du quart d’heure arrête les enregistrements oubliés', () => {
  const rappels = routes.slice(routes.indexOf("app.post('/live/rappels'"))
  assert.match(rappels.slice(0, 2000), /arreterLesEnregistrementsOublies\(\)/)
})

test('la salle lance la vidéo puis l’audio, et l’audio ne bloque rien', () => {
  const ouverture = routes.slice(
    routes.indexOf("app.post('/live/sessions/:id/open'"),
    routes.indexOf("app.post('/live/sessions/:id/close'"),
  )
  assert.match(ouverture, /format: 'video'/)
  assert.match(ouverture, /format: 'audio'/)
  assert.ok(ouverture.indexOf("format: 'video'") < ouverture.indexOf("format: 'audio'"))
  assert.match(ouverture, /stockage = 'r2'/)
  // Stream n'est plus une condition pour enregistrer.
  assert.doesNotMatch(ouverture, /recordings && video\)/)
})

test('la fermeture ne remplace jamais « prêt » par « en préparation »', () => {
  const fermeture = routes.slice(
    routes.indexOf("app.post('/live/sessions/:id/close'"),
    routes.indexOf('async function arreterLesEnregistrements('),
  )
  assert.match(fermeture, /\.eq\('recording_status', 'RECORDING'\)/)
})

test('le webhook retrouve l’audio ou la vidéo, avec un identifiant contrôlé', () => {
  const fin = routes.slice(routes.indexOf('async function handleEgressEnded('))
  assert.match(fin.slice(0, 800), /\^\[A-Za-z0-9_-\]\{1,64\}\$/)
  assert.match(fin.slice(0, 1600), /audio_egress_id\.eq\./)
  assert.match(fin.slice(0, 4000), /prevenirRediffusionPrete\(sessionId, cours\)/)
})

test('une rediffusion dans R2 se lit sans Stream, avec un repli si le webhook manque', () => {
  const route = routes.slice(routes.indexOf("app.get('/live/sessions/:id/replay'"))
  assert.ok(
    route.indexOf('rediffusionDepuisR2(') < route.indexOf("if (!video) {"),
    'le chemin de R2 passe avant le refus « vidéos indisponibles »',
  )
  const r2 = routes.slice(routes.indexOf('async function rediffusionDepuisR2('))
  assert.match(r2.slice(0, 3000), /recordings\.taille\(recordingKey\(sessionId\)\)/)
  assert.match(r2.slice(0, 6000), /downloads:/)
  assert.match(r2.slice(0, 6000), /sizes:/)
})

test('l’extrait public reste pris sur une séance qui en a un', () => {
  const route = routes.slice(routes.indexOf("app.get('/live/courses/:id/preview'"))
  assert.match(route.slice(0, 2500), /\.not\('recording_video_id', 'is', null\)/)
})

test('l’adresse de lecture est stable pendant l’heure et dure au moins quatre heures', async () => {
  const r2 = new R2({
    endpoint: 'https://compte.r2.cloudflarestorage.com',
    bucket: 'enregistrements',
    accessKey: 'cle',
    secret: 'secret',
    region: 'auto',
  })
  const a = await r2.lectureDEnregistrement('seances/s1.mp4', {
    type: 'video/mp4',
    now: new Date('2026-12-31T18:05:00Z'),
  })
  const b = await r2.lectureDEnregistrement('seances/s1.mp4', {
    type: 'video/mp4',
    now: new Date('2026-12-31T18:55:00Z'),
  })
  assert.equal(a.url, b.url)
  assert.ok(a.expiresAt - Date.parse('2026-12-31T18:55:00Z') / 1000 >= 4 * 3600)
  const telechargement = await r2.lectureDEnregistrement('seances/s1.mp4', {
    type: 'video/mp4',
    telechargerSous: 'eduquali "2026".mp4',
    now: new Date('2026-12-31T18:05:00Z'),
  })
  assert.match(decodeURIComponent(telechargement.url), /attachment; filename="eduquali--2026-\.mp4"/)
})

test('un relevé de mesure ne garde ni adresse IP ni compte', () => {
  const bloc = routes.slice(
    routes.indexOf("app.post('/mesures',"),
    routes.indexOf("app.post('/mesures',") + 2000,
  )
  assert.doesNotMatch(bloc, /adresseDe\(|userId|ip:/)
  assert.match(routes, /const schemaMesure = z\.object\(\{[\s\S]*?\}\)\.strict\(\)/)
})
