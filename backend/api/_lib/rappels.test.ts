import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { heureDeConakry, rappelsAEnvoyer, type SeanceAttendue } from './rappels.ts'

const maintenant = new Date('2026-12-19T15:10:00Z')
const seance = (autre: Partial<SeanceAttendue> = {}): SeanceAttendue => ({
  id: 's1',
  debut: new Date('2026-12-19T16:00:00Z'),
  nom: 'Mathématiques',
  professeur: 'prof',
  eleves: ['a', 'b'],
  ...autre,
})

describe('le rappel d’une séance', () => {
  it('UNE HEURE AVANT, À CEUX QUI Y SONT ATTENDUS', () => {
    const lignes = rappelsAEnvoyer([seance()], maintenant)
    assert.deepEqual(lignes.map((l) => l.user_id), ['a', 'b', 'prof'])
    assert.equal(lignes[0].title, 'Mathématiques à 16 h 00')
    assert.equal(lignes[0].route, '/direct/s1/salle')
    assert.match(lignes[2].body, /^2 élèves inscrits\./)
  })

  it('NE PART JAMAIS DEUX FOIS : l’identifiant se déduit', () => {
    const premier = rappelsAEnvoyer([seance()], maintenant)
    const second = rappelsAEnvoyer(
      [seance()],
      new Date(maintenant.getTime() + 15 * 60_000),
    )
    assert.deepEqual(premier.map((l) => l.id), second.map((l) => l.id))
    assert.equal(new Set(premier.map((l) => l.id)).size, 3)
    const serveur = readFileSync('api/[[...route]].ts', 'utf-8')
    assert.match(serveur, /upsert\(lignes, \{ onConflict: 'id', ignoreDuplicates: true \}\)/)
  })

  it('ni trop tôt, ni une fois commencée, ni pour une salle vide', () => {
    const a = (debut: string) => rappelsAEnvoyer([seance({ debut: new Date(debut) })], maintenant)
    assert.equal(a('2026-12-19T16:11:00Z').length, 0)
    assert.equal(a('2026-12-19T15:10:00Z').length, 0)
    assert.equal(a('2026-12-19T15:00:00Z').length, 0)
    assert.equal(rappelsAEnvoyer([seance({ eleves: [] })], maintenant).length, 0)
  })

  it('deux places sur un compte font un rappel, et le professeur ne se double pas', () => {
    const lignes = rappelsAEnvoyer([seance({ eleves: ['a', 'a', 'prof'] })], maintenant)
    assert.deepEqual(lignes.map((l) => l.user_id), ['a', 'prof'])
    assert.match(lignes[1].body, /^1 élève inscrit\./)
  })

  it('l’heure est celle de Conakry, écrite à la française', () => {
    assert.equal(heureDeConakry(new Date('2026-12-19T08:05:00Z')), '8 h 05')
  })

  it('LE MÊME HORAIRE DES DEUX CÔTÉS', () => {
    const worker = readFileSync('worker.ts', 'utf-8')
    const wrangler = readFileSync('wrangler.toml', 'utf-8')
    const horaire = /TOUS_LES_QUARTS_D_HEURE = '([^']+)'/.exec(worker)?.[1]
    assert.ok(horaire)
    const lignes = [...wrangler.matchAll(/^crons = \[(.*)\]/gm)].map((m) => m[1])
    assert.equal(lignes.length, 2)
    for (const ligne of lignes) assert.ok(ligne.includes(`"${horaire}"`), ligne)
  })
})
