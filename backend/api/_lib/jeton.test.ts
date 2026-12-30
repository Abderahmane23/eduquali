import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { oublierLesCles, verificationComplete, verifierJeton } from './jeton.ts'

/**
 * La session vérifiée sur place (30/12, n° 25) : une vraie paire ES256, des
 * jetons signés ici, les clés publiques servies par un faux `fetch`.
 */
const BASE = 'https://projet.supabase.co'
const b64url = (octets: Uint8Array) =>
  Buffer.from(octets).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const texte = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)))

async function paire(kid: string) {
  const cles = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const publique = await crypto.subtle.exportKey('jwk', cles.publicKey)
  return { kid, privee: cles.privateKey, jwk: { ...publique, kid, alg: 'ES256', use: 'sig' } }
}

async function signer(p: { kid: string; privee: CryptoKey }, charge: Record<string, unknown>, entete: Record<string, unknown> = {}) {
  const tete = texte({ alg: 'ES256', typ: 'JWT', kid: p.kid, ...entete })
  const corps = texte(charge)
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, p.privee, new TextEncoder().encode(`${tete}.${corps}`))
  return `${tete}.${corps}.${b64url(new Uint8Array(signature))}`
}

const maintenant = Date.UTC(2026, 11, 30, 12)
const valide = (plus: Record<string, unknown> = {}) => ({
  sub: 'compte-1', role: 'authenticated', aud: 'authenticated', iss: `${BASE}/auth/v1`,
  exp: Math.floor(maintenant / 1000) + 3600, ...plus,
})
const servir = (jwks: unknown[]) => {
  const appels: string[] = []
  const recuperer = async (url: string) => {
    appels.push(url)
    return new Response(JSON.stringify({ keys: jwks }), { status: 200 })
  }
  return { recuperer, appels }
}

describe('la session vérifiée sur place', () => {
  beforeEach(() => oublierLesCles())

  it('accepte un jeton signé par le projet, encore valide', async () => {
    const p = await paire('k1')
    const { recuperer, appels } = servir([p.jwk])
    assert.equal(await verifierJeton(await signer(p, valide()), BASE, { recuperer, maintenant }), 'compte-1')
    assert.deepEqual(appels, [`${BASE}/auth/v1/.well-known/jwks.json`])
  })

  it('garde les clés en mémoire : un seul appel pour plusieurs jetons', async () => {
    const p = await paire('k1')
    const { recuperer, appels } = servir([p.jwk])
    for (let i = 0; i < 3; i++) await verifierJeton(await signer(p, valide()), BASE, { recuperer, maintenant })
    assert.equal(appels.length, 1)
  })

  it('refuse un jeton expiré, d’un autre projet, anonyme, ou d’une autre audience', async () => {
    const p = await paire('k1')
    const { recuperer } = servir([p.jwk])
    const essais = [
      valide({ exp: Math.floor(maintenant / 1000) - 1 }),
      valide({ iss: 'https://autre.supabase.co/auth/v1' }),
      valide({ role: 'anon' }),
      valide({ aud: 'service' }),
      valide({ sub: '' }),
    ]
    for (const charge of essais) {
      assert.equal(await verifierJeton(await signer(p, charge), BASE, { recuperer, maintenant }), null, JSON.stringify(charge))
    }
  })

  it('refuse une charge modifiée après signature', async () => {
    const p = await paire('k1')
    const { recuperer } = servir([p.jwk])
    const [tete, , signature] = (await signer(p, valide())).split('.')
    const triche = `${tete}.${texte(valide({ sub: 'compte-2' }))}.${signature}`
    assert.equal(await verifierJeton(triche, BASE, { recuperer, maintenant }), null)
  })

  it('refuse une signature d’une autre clé portant le même kid', async () => {
    const vraie = await paire('k1')
    const fausse = await paire('k1')
    const { recuperer } = servir([vraie.jwk])
    assert.equal(await verifierJeton(await signer(fausse, valide()), BASE, { recuperer, maintenant }), null)
  })

  it('relit les clés une fois quand le kid est inconnu (rotation)', async () => {
    const ancienne = await paire('k1')
    const nouvelle = await paire('k2')
    let tour = 0
    const appels: string[] = []
    const recuperer = async (url: string) => {
      appels.push(url)
      tour++
      return new Response(JSON.stringify({ keys: tour === 1 ? [ancienne.jwk] : [ancienne.jwk, nouvelle.jwk] }))
    }
    await verifierJeton(await signer(ancienne, valide()), BASE, { recuperer, maintenant })
    assert.equal(await verifierJeton(await signer(nouvelle, valide()), BASE, { recuperer, maintenant }), 'compte-1')
    assert.equal(appels.length, 2)
  })

  it('laisse Supabase juger un ancien jeton HS256 ou un jeton illisible', async () => {
    const p = await paire('k1')
    const { recuperer } = servir([p.jwk])
    assert.equal(await verifierJeton(await signer(p, valide(), { alg: 'HS256' }), BASE, { recuperer, maintenant }), null)
    assert.equal(await verifierJeton('pas-un-jeton', BASE, { recuperer, maintenant }), null)
  })

  it('une panne des clés remonte : l’appelant repasse par Supabase', async () => {
    const p = await paire('k1')
    const recuperer = async () => new Response('indisponible', { status: 503 })
    await assert.rejects(verifierJeton(await signer(p, valide()), BASE, { recuperer, maintenant }))
  })

  it('les lectures sur place, toute écriture par Supabase', () => {
    assert.equal(verificationComplete('GET'), false)
    assert.equal(verificationComplete('HEAD'), false)
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(verificationComplete(m), true)
  })
})

describe('le contrôle de session du Worker', () => {
  const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
  const debut = worker.indexOf("app.use('*', async (c, next) => {\n  const path = c.req.path.replace('/api/v1', '') || '/'")
  const bloc = worker.slice(debut, worker.indexOf('// Un jeton qui ne correspond', debut))

  it('vérifie une lecture sur place, et retombe sur Supabase au moindre doute', () => {
    assert.ok(debut > 0)
    assert.match(bloc, /if \(!verificationComplete\(c\.req\.method\)\)/)
    assert.match(bloc, /verifierJeton\(jeton, process\.env\.SUPABASE_URL \?\? ''\)\.catch\(\(\) => null\)/)
    assert.match(bloc, /if \(!id\) \{\s*const \{ data \} = await asUser\(jeton\)\.auth\.getUser\(jeton\)/)
  })
})
