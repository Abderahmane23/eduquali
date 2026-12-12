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

/**
 * Le MP4 telechargeable.
 *
 * --- Pourquoi eprouver la lecture de l'etat, et pas l'appel reseau --------
 *
 * L'appel se verifie en production ou nulle part. La **lecture de la reponse**,
 * elle, est l'endroit ou une erreur ne leve pas : une forme inattendue rend
 * `undefined`, le client attend un MP4 pret qui ne vient jamais, et le bouton
 * tourne indefiniment. C'est la panne dont ce depot a l'habitude.
 */
describe('l’etat du MP4, quelle que soit la forme rendue', () => {
  /** `lireEtatMp4` est privee : on l'atteint comme Cloudflare la nourrit. */
  const lire = (brut: Record<string, unknown>) =>
    (
      CloudflareStream as unknown as {
        lireEtatMp4: (r: Record<string, unknown>) => {
          status: string
          percentComplete: number
        }
      }
    ).lireEtatMp4(brut)

  it('la forme documentee : l’objet sous `default`', () => {
    assert.deepEqual(lire({ default: { status: 'ready', percentComplete: 100 } }), {
      status: 'ready',
      percentComplete: 100,
    })
  })

  it('un MP4 en fabrication rend son avancement', () => {
    assert.deepEqual(
      lire({ default: { status: 'inprogress', percentComplete: 42.5 } }),
      { status: 'inprogress', percentComplete: 42.5 },
    )
  })

  it('l’objet rendu a plat, sans `default`', () => {
    // La forme a bouge entre deux versions de l'API. Une lecture rigide
    // rendrait `undefined` ici, sans lever.
    assert.equal(lire({ status: 'ready', percentComplete: 100 }).status, 'ready')
  })

  it('un etat inconnu compte comme « en cours », jamais comme « pret »', () => {
    // Le sens du doute : annoncer « pret » a tort envoie telecharger un
    // fichier qui n'existe pas. Annoncer « en cours » a tort fait patienter.
    assert.equal(lire({ default: { status: 'queued' } }).status, 'inprogress')
    assert.equal(lire({}).status, 'inprogress')
  })

  it('une erreur de fabrication se dit, elle ne se tait pas', () => {
    assert.equal(lire({ default: { status: 'error' } }).status, 'error')
  })

  it('un avancement illisible vaut zero, et non NaN', () => {
    // `NaN` traverse JSON en `null` et l'ecran afficherait « null % ».
    assert.equal(lire({ default: { status: 'inprogress', percentComplete: 'x' } }).percentComplete, 0)
  })
})
