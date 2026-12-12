import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Une video de cours finit par devenir `READY`.
 *
 * --- Le defaut que ces epreuves empechent de revenir ----------------------
 *
 * `provider_status` ne s'ecrivait qu'a trois moments : `PENDING_UPLOAD` a la
 * creation de l'element, `TRANSFERRING` quand Cloudflare Stream accepte le
 * fichier, `FAILED` si le transfert echoue.
 *
 * **Personne n'ecrivait jamais `READY`.** Il n'existe pas de webhook Stream —
 * seul LiveKit en a un — le cron ne fait que les seances, les concours et la
 * facturation des ecoles, et les trois appels a `videoState` servaient la
 * rediffusion d'une seance, l'extrait d'un cours et l'apercu d'un direct.
 * Aucun ne regardait un element de cours.
 *
 * Le 15/11, une video deposee etait `ready` chez Stream — verifie par l'API,
 * 43 secondes, `readyToStream: true` — et `TRANSFERRING` en base. Le
 * professeur lisait « une video est en preparation chez l'hebergeur, cela
 * prend quelques minutes », et « Mettre en vente » ne paraissait jamais.
 *
 * C'est le pire genre de panne : rien ne leve d'erreur, le message est
 * rassurant, et il est faux. L'attente annoncee etait de quelques minutes ;
 * la vraie etait infinie.
 */
const routes = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
)

/** Le corps de la route du studio, jusqu'a la suivante. */
const contenu = (() => {
  const debut = routes.indexOf("app.get('/courses/:id/content'")
  assert.ok(debut > 0, 'la route /courses/:id/content a disparu')
  const fin = routes.indexOf('\napp.', debut + 1)
  return routes.slice(debut, fin > debut ? fin : undefined)
})()

describe('l’etat d’une video de cours', () => {
  it('EST DEMANDE A L’HEBERGEUR, ET PAS SEULEMENT LU EN BASE', () => {
    assert.match(
      contenu,
      /videoState\(/,
      'la route rend `provider_status` tel quel : une video deposee reste '
        + '« en preparation » pour toujours, puisque rien n’ecrit jamais READY',
    )
  })

  it('et il faut l’identifiant de la video pour le demander', () => {
    /*
     * Le `select` ne le rendait pas. Sans lui, `videoState` recevrait
     * `undefined` et la route interrogerait l'hebergeur sur une video qui
     * n'existe pas — un appel par affichage, pour rien.
     */
    assert.match(contenu, /provider_video_id/)
  })

  it('n’interroge que ce qui est encore en cours', () => {
    /*
     * `PENDING_UPLOAD` n'a pas de video a nommer, et `READY` n'a plus rien a
     * apprendre. Interroger tout ferait un appel par video et par affichage,
     * pour toujours — le cout doit s'eteindre de lui-meme.
     */
    assert.match(contenu, /=== 'TRANSFERRING'/)
  })

  it('ecrit le nouvel etat, sinon il faut redemander a chaque fois', () => {
    const ecriture = contenu.slice(contenu.indexOf('videoState('))
    assert.match(ecriture, /\.from\('course_items'\)/)
    assert.match(ecriture, /provider_status: etat/)
  })

  it('et ne condamne pas une video quand l’hebergeur ne repond pas', () => {
    /*
     * Un `catch` qui rendrait `FAILED` plutot que `null` marquerait comme
     * perdue une video qui va bien, des qu'un appel echoue — et `FAILED` ne
     * se rattrape pas, puisque seules les videos `TRANSFERRING` sont
     * interrogees. Un reseau qui tousse detruirait le depot.
     */
    assert.match(contenu, /\.catch\(\(\) => null\)/)
    const boucle = contenu.slice(contenu.indexOf('const etat = etats['))
    assert.match(boucle.slice(0, 400), /if \(!etat \|\| etat === element\.provider_status\) continue/)
  })

  it('borne le nombre d’appels par affichage', () => {
    /*
     * Cinquante videos deposees le meme jour ne doivent pas partir en
     * cinquante sous-requetes : le reste se rattrape au prochain affichage.
     */
    assert.match(contenu, /\.slice\(0, \d+\)/)
  })
})
