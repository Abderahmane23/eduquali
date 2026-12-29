import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'

import { RULES, hit, hitPartage, identify, reset, ruleFor } from './ratelimit.ts'

/**
 * Regle critique : « personne ne rejoue un test jusqu'a le reussir, et
 * personne n'enumere les profils ».
 */

describe('hit — fenetre fixe', () => {
  beforeEach(() => reset())

  it('laisse passer jusqu’a la limite, puis refuse', () => {
    const { limit } = RULES.auth
    for (let i = 1; i <= limit; i++) {
      assert.equal(hit('ip:1.2.3.4', 'auth').allowed, true, `appel ${i}`)
    }
    assert.equal(hit('ip:1.2.3.4', 'auth').allowed, false)
  })

  it('decompte ce qu’il reste, sans passer sous zero', () => {
    const { limit } = RULES.auth
    for (let i = 0; i < limit + 3; i++) hit('ip:5.6.7.8', 'auth')
    assert.equal(hit('ip:5.6.7.8', 'auth').remaining, 0)
  })

  it('compte chaque appelant separement', () => {
    for (let i = 0; i < RULES.auth.limit; i++) hit('ip:a', 'auth')
    assert.equal(hit('ip:a', 'auth').allowed, false)
    assert.equal(hit('ip:b', 'auth').allowed, true, 'un voisin ne doit pas etre puni')
  })

  it('compte chaque bareme separement', () => {
    for (let i = 0; i < RULES.auth.limit + 1; i++) hit('ip:c', 'auth')
    assert.equal(hit('ip:c', 'auth').allowed, false)
    assert.equal(hit('ip:c', 'read').allowed, true)
  })

  it('rouvre a la fenetre suivante', () => {
    const start = 1_000_000
    for (let i = 0; i < RULES.auth.limit + 1; i++) hit('ip:d', 'auth', start)
    assert.equal(hit('ip:d', 'auth', start).allowed, false)

    const apres = start + RULES.auth.windowSeconds * 1000 + 1
    assert.equal(hit('ip:d', 'auth', apres).allowed, true)
  })

  it('annonce un delai d’attente exploitable', () => {
    const start = 2_000_000
    for (let i = 0; i < RULES.auth.limit + 1; i++) hit('ip:e', 'auth', start)
    const refus = hit('ip:e', 'auth', start)
    assert.equal(refus.allowed, false)
    assert.ok(refus.retryAfter >= 1)
    assert.ok(refus.retryAfter <= RULES.auth.windowSeconds)
  })
})

describe('identify — qui est compte', () => {
  const headers = (values: Record<string, string>) => ({
    get: (name: string) => values[name.toLowerCase()] ?? null,
  })

  it('prefere le jeton a l’adresse IP', () => {
    // Derriere le CGNAT d'un operateur, des milliers d'abonnes partagent une
    // adresse : compter par IP ferait tomber toute une ville.
    const a = identify('jeton-a', headers({ 'x-forwarded-for': '41.0.0.1' }))
    const b = identify('jeton-b', headers({ 'x-forwarded-for': '41.0.0.1' }))
    assert.notEqual(a, b)
  })

  it('ne laisse jamais le jeton entier dans la cle', () => {
    const jeton = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.charge.signature'
    const cle = identify(jeton, headers({}))
    assert.ok(!cle.includes(jeton))
    assert.ok(!cle.includes('signature'))
  })

  it('retombe sur la premiere adresse de la chaine', () => {
    const cle = identify(undefined, headers({ 'x-forwarded-for': '41.0.0.9, 10.0.0.1' }))
    assert.equal(cle, 'ip:41.0.0.9')
  })

  it('reste defini sans en-tete', () => {
    assert.equal(identify(undefined, headers({})), 'ip:inconnu')
  })
})

describe('ruleFor — le bareme applique', () => {
  it('protege la correction d’un test', () => {
    assert.equal(ruleFor('POST', '/tests/t1/submit'), 'submit')
  })

  it('protege l’authentification', () => {
    assert.equal(ruleFor('POST', '/auth/login'), 'auth')
  })

  it('distingue lecture et ecriture', () => {
    assert.equal(ruleFor('GET', '/jobs'), 'read')
    assert.equal(ruleFor('POST', '/applications'), 'write')
  })

  it('est plus severe sur la soumission que sur la lecture', () => {
    assert.ok(RULES.submit.limit < RULES.read.limit)
    assert.ok(RULES.auth.limit < RULES.submit.limit)
  })
})

/**
 * Le plafond partage de `/auth`.
 *
 * Le compteur en memoire comptait par isolate : sur Workers, « 5 par minute »
 * valait 5 x le nombre d'isolates, et `/auth` declenche un SMS facture. Ces
 * epreuves tiennent les trois proprietes qui comptent — il refuse, il ne
 * s'applique qu'a `auth`, et son absence ne casse rien.
 */
describe('hitPartage — le plafond partage', () => {
  beforeEach(() => reset())

  /** Un double du binding : il repond ce qu'on lui dit de repondre. */
  function plafond(reponses: boolean[]) {
    const vues: string[] = []
    return {
      vues,
      env: {
        PLAFOND_AUTH: {
          limit(options: { key: string }) {
            vues.push(options.key)
            const r = reponses.length > 0 ? reponses.shift() : true
            return Promise.resolve({ success: r as boolean })
          },
        },
      },
    }
  }

  it('refuse quand le plafond partage refuse, compteur local permissif', async () => {
    const p = plafond([false])
    const verdict = await hitPartage(p.env, 'ip:1.2.3.4', 'auth')

    // Le compteur local en est a 1 sur 5 : seul le plafond partage refuse.
    assert.equal(verdict.allowed, false)
    assert.equal(verdict.remaining, 0)
    // Un client doit savoir combien de temps attendre.
    assert.ok(verdict.retryAfter >= 1)
    assert.deepEqual(p.vues, ['auth:ip:1.2.3.4'])
  })

  it('laisse passer quand les deux acceptent', async () => {
    const p = plafond([true])
    assert.equal((await hitPartage(p.env, 'ip:5.6.7.8', 'auth')).allowed, true)
  })

  it('ne consulte pas le plafond pour les autres familles', async () => {
    const p = plafond([false])
    for (const regle of ['read', 'write', 'submit', 'webhook'] as const) {
      const verdict = await hitPartage(p.env, 'ip:9.9.9.9', regle)
      assert.equal(verdict.allowed, true, regle)
    }
    // Le double n'a jamais ete appele : sans cela, un `false` rendu a `read`
    // fermerait toute l'application.
    assert.deepEqual(p.vues, [])
  })

  it('sans binding, le comportement est celui du compteur local', async () => {
    const { limit } = RULES.auth
    for (let i = 1; i <= limit; i++) {
      assert.equal(
        (await hitPartage(undefined, 'ip:4.4.4.4', 'auth')).allowed,
        true,
        `appel ${i}`,
      )
    }
    assert.equal(
      (await hitPartage(undefined, 'ip:4.4.4.4', 'auth')).allowed,
      false,
    )
  })

  it('un refus local n’interroge pas le plafond partage', async () => {
    const { limit } = RULES.auth
    const p = plafond([])
    for (let i = 0; i <= limit; i++) {
      await hitPartage(p.env, 'ip:7.7.7.7', 'auth')
    }
    // `limit` appels passants consultent le plafond ; le refus local, non :
    // inutile de payer un appel pour une requete deja perdue.
    assert.equal(p.vues.length, limit)
  })
})

describe('l’adresse vient de Cloudflare (revue de sécurité, 29/12)', () => {
  const entetes = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null })
  it('cf-connecting-ip prime sur un x-forwarded-for fourni par le client', () => {
    assert.equal(identify(undefined, entetes({ 'cf-connecting-ip': '41.1.1.1', 'x-forwarded-for': '1.2.3.4' })), 'ip:41.1.1.1')
  })
  it('sans Cloudflare (en local), on lit encore x-forwarded-for', () => {
    assert.equal(identify(undefined, entetes({ 'x-forwarded-for': '41.0.0.9, 10.0.0.1' })), 'ip:41.0.0.9')
  })
  it('les routes /auth et les jetons invalides comptent par adresse', async () => {
    const { readFileSync } = await import('node:fs')
    const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    assert.match(worker, /identify\(regle === 'auth' \? undefined : tokenOf\(c\), c\.req\.raw\.headers\)/)
    assert.match(worker, /if \(!c\.get\('userId'\)\) \{\n\s+const verdict = await hitPartage\(/)
  })
})
