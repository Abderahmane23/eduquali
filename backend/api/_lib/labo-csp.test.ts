import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Revue de sécurité du 29/12 : la règle de sécurité (CSP) d'un labo à soi
 * doit être la première chose du `<head>`, quel que soit le document écrit par
 * le modèle, et un labo ne doit pas pouvoir emmener l'élève ailleurs.
 */
const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const csp = worker.slice(worker.indexOf('const CSP_DU_LABO ='), worker.indexOf('/** Le document rendu par le modèle'))
const fn = worker.slice(worker.indexOf('function documentDuLabo('), worker.indexOf("app.post('/studio/labo'"))
const documentDuLabo = new Function(`${csp}\n${fn.replace(/\(brut: string\): string \| null/, '(brut)')}\nreturn documentDuLabo`)() as (b: string) => string | null

describe('le document d’un labo à soi', () => {
  it('pose la règle en tête, même quand la page a un <header> et pas de <head>', () => {
    const doc = documentDuLabo('<html><body><header>Titre</header><p>Bonjour</p></body></html>')!
    assert.ok(doc.startsWith('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"'))
    assert.match(doc, /<body><header>Titre<\/header><p>Bonjour<\/p><\/body>/)
  })
  it('garde le <head> du modèle, après la règle', () => {
    const doc = documentDuLabo('<!doctype html><html><head><style>p{color:red}</style></head><body><p>x</p></body></html>')!
    assert.match(doc, /Content-Security-Policy[^>]*><style>p\{color:red\}<\/style><\/head>/)
    assert.match(doc, /form-action 'none'; base-uri 'none'/)
  })
  it('refuse un labo qui emmènerait l’élève ailleurs', () => {
    assert.equal(documentDuLabo('<html><body><script>location="https://x.test"</script></body></html>'), null)
    assert.equal(documentDuLabo('<html><body><script>window.open("https://x.test")</script></body></html>'), null)
    assert.equal(documentDuLabo('<html><head><meta http-equiv="refresh" content="0;url=https://x.test"></head><body></body></html>'), null)
  })
})
