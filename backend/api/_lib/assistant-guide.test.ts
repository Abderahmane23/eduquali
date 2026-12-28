import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * L'assistant explique et guide, sans donner la réponse (28/12).
 *
 * Demande du propriétaire : « changer le prompt de l'IA pour expliquer et
 * guider sans donner directement la réponse ». Les deux consignes que voit un
 * élève — « Mes devoirs » et « Une question » — portent la règle.
 */
const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
const consignes = route.slice(route.indexOf('const CONSIGNES: Record<string, string> = {'), route.indexOf("COURSE: ["))
const generale = route.slice(route.indexOf("  GENERAL: ["), route.indexOf("].join('\\n'),\n}", route.indexOf("  GENERAL: [")))

describe('l assistant guide l eleve sans donner la reponse', () => {
  it('les devoirs : la notion, une etape, une question', () => {
    assert.match(consignes, /tu ne donnes jamais la reponse finale/)
    assert.match(consignes, /tu proposes la premiere etape seulement/)
    assert.match(consignes, /tu termines par une question/)
  })

  it('une question de cours, meme hors des devoirs', () => {
    assert.match(generale, /tu ne\s*',\s*'donnes pas la reponse directement/)
    assert.match(generale, /Tu ne donnes jamais le resultat final d un exercice/)
  })
})
