import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Revue de sécurité du 29/12, constat critique : une clé du dépôt fermé reçue
 * d'un client se vérifie avant d'être enregistrée ou signée. Sans cela, un
 * professeur faisait signer la vidéo d'origine d'un cours payant en la
 * déclarant comme image d'une étape de quiz, et un établissement de même par
 * les médias d'une annonce.
 */
const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

const source = worker.slice(worker.indexOf('function cleDuDepot('), worker.indexOf("app.post('/promotions/media'"))
const cleDuDepot = new Function(`${source.replace(/: unknown/g, '').replace(/: string\): cle is string/g, ')')}; return cleDuDepot`)() as (
  cle: unknown,
  prefixe: string,
) => boolean

describe('les clés du dépôt fermé', () => {
  it('une clé hors du préfixe, ou qui remonte, est refusée', () => {
    assert.equal(cleDuDepot('quiz/t1/123.png', 'quiz/t1/'), true)
    assert.equal(cleDuDepot('cours/t2/v9.mp4', 'quiz/t1/'), false)
    assert.equal(cleDuDepot('quiz/t1/../../cours/t2/v9.mp4', 'quiz/t1/'), false)
    assert.equal(cleDuDepot('quiz/t1//x', 'quiz/t1/'), false)
    assert.equal(cleDuDepot('pieces/u1/cni.jpg', 'promotions/e1/'), false)
    assert.equal(cleDuDepot(42, 'quiz/'), false)
  })

  it('l’étape de quiz exige une image déposée par ce professeur', () => {
    const route = worker.slice(worker.indexOf("app.post('/quiz/:id/etapes'"), worker.indexOf("rpc('enregistrer_etape', {\n    p_quiz: c.req.param('id')"))
    assert.match(route, /cleDuDepot\(corps\.data\.imagePath, `quiz\/\$\{auteur\}\/`\)/)
  })

  it('une annonce exige des médias déposés par cet établissement', () => {
    assert.match(worker, /recu\.data\.mediaKeys\.every\(\(cle\) => cleDuDepot\(cle, `promotions\/\$\{institutionId\}\/`\)\)/)
  })

  it('on ne signe une image de quiz ou d’annonce que sous son préfixe', () => {
    assert.match(worker, /!cleDuDepot\(cle, 'quiz\/'\)/)
    assert.equal((worker.match(/cleDuDepot\(cle, 'promotions\/'\)/g) ?? []).length, 2)
  })
})
