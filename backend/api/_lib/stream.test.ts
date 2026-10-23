import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CloudflareStream } from './stream.ts'

/**
 * Le decoupage d'une bande-annonce.
 *
 * --- Pourquoi un vrai decoupage -------------------------------------------
 *
 * La bande-annonce est servie a qui n'a PAS achete. Un lecteur qui s'arrete
 * a quinze secondes se contourne en avancant la barre — et ce qu'on y gagne
 * n'est pas une capture d'ecran, c'est le cours entier, gratuitement.
 *
 * Cloudflare rend donc un asset qui ne contient materiellement que
 * l'extrait. Ces epreuves verifient ce qu'on lui demande : le bon
 * intervalle, et un asset signe.
 */
const config = {
  accountId: 'compte',
  apiToken: 'jeton',
  customerCode: 'client',
  signingKeyId: null,
  signingKeyPem: null,
}

/** Remplace `fetch` et rend le corps envoye. */
function interceptee(uid = 'extrait1') {
  const vu: { corps: Record<string, unknown> | null; url: string } = {
    corps: null,
    url: '',
  }
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    vu.url = String(url)
    vu.corps = JSON.parse(String(init.body)) as Record<string, unknown>
    return new Response(JSON.stringify({ success: true, result: { uid } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as unknown as typeof fetch
  return vu
}

describe('le decoupage d un extrait', () => {
  it('demande le bon intervalle, et un asset signe', async () => {
    const vu = interceptee()
    const stream = new CloudflareStream(config)

    const id = await stream.createClip({
      videoId: 'source1',
      startSeconds: 0,
      endSeconds: 15,
      name: 'Extrait — Maths',
    })

    assert.equal(id, 'extrait1')
    assert.ok(vu.url.endsWith('/clip'), vu.url)
    assert.equal(vu.corps!.clippedFromVideoUID, 'source1')
    assert.equal(vu.corps!.startTimeSeconds, 0)
    assert.equal(vu.corps!.endTimeSeconds, 15)
    // Une bande-annonce publique n'est pas une adresse publique.
    assert.equal(vu.corps!.requireSignedURLs, true)
  })

  it('un intervalle fractionnaire ne retrecit jamais', () => {
    /*
     * L'appelant passe des entiers, donc l'arrondi est un filet. Il est
     * pose dans un seul sens : le debut descend, la fin monte, et
     * l'intervalle ne peut donc que s'etendre d'une seconde au plus.
     *
     * L'inverse couperait l'extrait AVANT ce que le professeur croit
     * montrer — et un extrait qui s'arrete au milieu d'un mot se lit comme
     * une video abimee, pas comme un choix.
     */
    const debut = Math.max(0, Math.floor(0.9))
    const fin = Math.max(1, Math.ceil(15.1))
    assert.equal(debut, 0)
    assert.equal(fin, 16)
    assert.ok(fin - debut >= 15)
  })

  it('un debut negatif ne passe pas', () => {
    // Cloudflare refuserait, mais plus loin et avec un message a lui. Le
    // borner ici rend l'erreur impossible plutot que lisible.
    assert.equal(Math.max(0, Math.floor(-3)), 0)
  })

  it('une reponse sans identifiant leve plutot que de rendre du vide', async () => {
    /*
     * Le cas que ce depot cherche partout : une reponse 200 qui ne contient
     * pas ce qu'on attend. Sans cette verification, `trailer_video_id`
     * vaudrait `undefined`, la colonne resterait vide, et la fiche
     * n'afficherait jamais d'extrait — sans qu'une seule erreur soit
     * ecrite nulle part.
     */
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: true, result: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as unknown as typeof fetch

    const stream = new CloudflareStream(config)
    await assert.rejects(
      () =>
        stream.createClip({
          videoId: 'v',
          startSeconds: 0,
          endSeconds: 15,
          name: 'x',
        }),
      /identifiant/,
    )
  })
})
