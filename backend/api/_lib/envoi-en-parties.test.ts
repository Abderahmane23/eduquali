import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { R2 } from './r2.ts'

/**
 * A2 : l'envoi en parties, qui reprend apres une coupure.
 *
 * --- Pourquoi ces epreuves, et pas un essai contre R2 ------------------
 *
 * Parce que ce qui casse ici ne casse pas bruyamment. Un parametre oublie
 * dans la requete canonique donne `SignatureDoesNotMatch` — un message qui
 * ne dit jamais lequel des parametres manque, et qui arrive apres avoir
 * envoye les octets.
 *
 * La signature se verifie donc sur sa forme : les parametres presents, leur
 * ordre, et le fait qu'ils entrent dans ce qui est signe. Le reste — que R2
 * accepte — ne se verifie qu'en production, et c'est assume.
 */
const depot = new R2({
  endpoint: 'https://compte.r2.cloudflarestorage.com',
  bucket: 'eduquali-cours',
  accessKey: 'CLE',
  secret: 'SECRET',
  region: 'auto',
})

/** Horloge figee : une signature depend de la minute. */
const le2octobre = new Date('2026-10-02T08:30:00.000Z')

describe('l’adresse d’une partie', () => {
  const url = (partNumber: number) =>
    depot.presign({
      method: 'PUT',
      key: 'cours/abc-123.mp4',
      expiresInSeconds: 3600,
      query: [
        ['partNumber', String(partNumber)],
        ['uploadId', 'ENVOI-42'],
      ],
      now: le2octobre,
    })

  it('PORTE LES DEUX PARAMETRES DE L’ENVOI', async () => {
    const adresse = new URL(await url(2))
    assert.equal(adresse.searchParams.get('partNumber'), '2')
    assert.equal(adresse.searchParams.get('uploadId'), 'ENVOI-42')
  })

  it('et ils sont TRIES AVEC les X-Amz, pas ajoutes au bout', async () => {
    /*
     * L'epreuve qui compte.
     *
     * S3 signe la requete canonique, ou les parametres sont tries par nom —
     * tous, pas seulement les `X-Amz-*`. Ajouter `partNumber` et `uploadId`
     * apres la signature donnerait une URL qui porte les bons parametres et
     * une signature qui ne les couvre pas : R2 refuse, et le message ne dit
     * pas lesquels.
     *
     * L'ordre attendu est l'ordre alphabetique, majuscules avant minuscules
     * — c'est celui de la comparaison de chaines, et c'est celui que S3
     * emploie.
     */
    const adresse = new URL(await url(2))
    const noms = [...adresse.searchParams.keys()].filter(
      (n) => n !== 'X-Amz-Signature',
    )
    assert.deepEqual(noms, [...noms].sort())
    assert.deepEqual(noms, [
      'X-Amz-Algorithm',
      'X-Amz-Credential',
      'X-Amz-Date',
      'X-Amz-Expires',
      'X-Amz-SignedHeaders',
      'partNumber',
      'uploadId',
    ])
  })

  it('ET LA SIGNATURE CHANGE AVEC LE NUMERO DE PARTIE', async () => {
    /*
     * La preuve que les deux parametres sont vraiment DANS la signature.
     *
     * Le controle d'ordre ci-dessus passerait meme s'ils etaient colles a
     * l'URL apres coup : ils seraient la, tries, et non signes. Deux
     * signatures differentes pour deux numeros montrent qu'ils entrent dans
     * ce qui est hache.
     */
    const un = new URL(await url(1)).searchParams.get('X-Amz-Signature')
    const deux = new URL(await url(2)).searchParams.get('X-Amz-Signature')

    assert.ok(un && deux)
    assert.notEqual(
      un,
      deux,
      'les parametres de l’envoi ne sont pas signes : R2 refusera chaque '
        + 'partie, et le message ne dira pas pourquoi',
    )
  })

  it('la partie 0 est refusee ici, pas par R2', async () => {
    /*
     * Le protocole compte a partir de 1. S3 refuse la partie 0 avec un
     * message qui ne dit pas pourquoi — autant le dire avant d'envoyer
     * 5 Mio.
     */
    await assert.rejects(
      () =>
        depot.urlDUnePartie({
          key: 'cours/abc.mp4',
          uploadId: 'ENVOI-42',
          partNumber: 0,
          expiresInSeconds: 60,
        }),
      /a partir de 1/,
    )
  })
})

describe('l’ouverture d’un envoi', () => {
  it('demande `?uploads`, sans valeur', async () => {
    /*
     * C'est la forme que S3 attend : un parametre nu, pas `uploads=true`.
     * Avec une valeur, la requete est lue comme une autre operation.
     */
    const adresse = new URL(
      await depot.presign({
        method: 'POST',
        key: 'cours/abc.mp4',
        expiresInSeconds: 60,
        query: [['uploads', '']],
        now: le2octobre,
      }),
    )
    assert.ok(adresse.searchParams.has('uploads'))
    assert.equal(adresse.searchParams.get('uploads'), '')
  })
})

describe('LE RECOLLAGE', () => {
  it('refuse un envoi sans partie', async () => {
    // Une liste vide donnerait un fichier vide annonce comme complet.
    await assert.rejects(
      () =>
        depot.fermerEnvoi({
          key: 'cours/abc.mp4',
          uploadId: 'ENVOI-42',
          parties: [],
        }),
      /rien a recoller/,
    )
  })

  it('TRIE LES PARTIES, QUEL QUE SOIT L’ORDRE RECU', async () => {
    /*
     * L'epreuve qui protege le fichier.
     *
     * Une reprise confirme les parties dans l'ordre ou elles reviennent, pas
     * dans l'ordre ou elles sont : la 3 peut revenir avant la 2 si la 2 a ete
     * relancee. S3 refuse une liste desordonnee — et c'est une bonne
     * nouvelle, parce que l'autre comportement imaginable serait de recoller
     * dans l'ordre donne, ce qui produirait un fichier melange qui se lit
     * jusqu'au premier saut.
     *
     * Le tri est fait par `fermerEnvoi` et non laisse a l'appelant. On le
     * verifie en interceptant le corps envoye.
     */
    const original = globalThis.fetch
    let corps = ''
    try {
      globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
        corps = String(init?.body ?? '')
        return new Response('<CompleteMultipartUploadResult/>', { status: 200 })
      }) as typeof fetch

      const ok = await depot.fermerEnvoi({
        key: 'cours/abc.mp4',
        uploadId: 'ENVOI-42',
        parties: [
          { partNumber: 3, etag: '"ccc"' },
          { partNumber: 1, etag: '"aaa"' },
          { partNumber: 2, etag: '"bbb"' },
        ],
      })

      assert.equal(ok, true)
      const numeros = [...corps.matchAll(/<PartNumber>(\d+)</g)].map((m) =>
        Number(m[1]),
      )
      assert.deepEqual(numeros, [1, 2, 3])
    } finally {
      globalThis.fetch = original
    }
  })

  it('ET UN 200 QUI PORTE UNE ERREUR N’EST PAS UN SUCCES', async () => {
    /*
     * Propre au recollage : S3 rend la reponse avant que l'operation
     * finisse, pour ne pas garder la connexion ouverte — et il peut donc
     * rendre 200 avec une erreur dans le corps.
     *
     * Juger sur le seul code HTTP ferait croire a un fichier complet la ou
     * il n'y a rien, et la video serait annoncee prete. C'est le genre de
     * defaut qu'on decouvre en ouvrant un lecteur noir.
     */
    const original = globalThis.fetch
    try {
      globalThis.fetch = (async () =>
        new Response(
          '<Error><Code>InvalidPart</Code></Error>',
          { status: 200 },
        )) as typeof fetch

      const ok = await depot.fermerEnvoi({
        key: 'cours/abc.mp4',
        uploadId: 'ENVOI-42',
        parties: [{ partNumber: 1, etag: '"aaa"' }],
      })
      assert.equal(
        ok,
        false,
        'un 200 portant une erreur est pris pour un succes : la video sera '
          + 'annoncee prete et le lecteur sera noir',
      )
    } finally {
      globalThis.fetch = original
    }
  })

  it('les guillemets de l’etiquette restent', async () => {
    /*
     * `ETag` arrive entre guillemets dans l'en-tete, et S3 les veut dans le
     * corps. Les retirer — reflexe naturel en lisant un en-tete — fait
     * echouer le recollage sur `InvalidPart`, apres que tout est envoye.
     */
    const original = globalThis.fetch
    let corps = ''
    try {
      globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
        corps = String(init?.body ?? '')
        return new Response('<CompleteMultipartUploadResult/>', { status: 200 })
      }) as typeof fetch

      await depot.fermerEnvoi({
        key: 'cours/abc.mp4',
        uploadId: 'ENVOI-42',
        parties: [{ partNumber: 1, etag: '"aaa"' }],
      })
      assert.match(corps, /<ETag>"aaa"<\/ETag>/)
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('l’abandon', () => {
  it('porte l’identifiant de l’envoi', async () => {
    /*
     * Sans `uploadId`, le `DELETE` supprime l'objet et non l'envoi — et les
     * parties restent facturees, invisibles, jusqu'a ce qu'on les nomme.
     */
    const original = globalThis.fetch
    let vue = ''
    try {
      globalThis.fetch = (async (url: unknown) => {
        vue = String(url)
        // `null` et non une chaine vide : le constructeur de `Response`
        // refuse un corps avec un 204, et l'exception etait avalee par le
        // `try` d'`abandonnerEnvoi` — qui rendait faux sans rien dire.
        return new Response(null, { status: 204 })
      }) as typeof fetch

      const ok = await depot.abandonnerEnvoi('cours/abc.mp4', 'ENVOI-42')
      assert.equal(ok, true)
      assert.match(vue, /uploadId=ENVOI-42/)
    } finally {
      globalThis.fetch = original
    }
  })
})
