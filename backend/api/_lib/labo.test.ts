import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { readFileSync } from 'node:fs'

import {
  defiConnu,
  defiDeLaReference,
  DEFIS_DU_LABO,
  jourDuDefi,
  motifDuJour,
  PLAFOND_PAR_JOUR,
  POINTS_PAR_DEFI,
  rapporte,
  referenceDuDefi,
} from './labo.ts'

const MAINTENANT = new Date('2026-12-21T10:00:00Z')

/** Les défis du jour des labos (21/12) : ce que le serveur accepte de payer. */
describe('les défis des laboratoires', () => {
  it('UN DÉFI DU JOUR, DE LA VEILLE OU DU LENDEMAIN EST ACCEPTÉ', () => {
    assert.equal(defiConnu('ohm', '2026-12-21-0', MAINTENANT), true)
    assert.equal(defiConnu('chimie', '2026-12-20-4', MAINTENANT), true)
    assert.equal(defiConnu('chute', '2026-12-22-2', MAINTENANT), true)
  })

  it('UN AUTRE JOUR, UN RANG HORS DE 0 À 4 OU UN LABO INCONNU NE L’EST PAS', () => {
    assert.equal(defiConnu('ohm', '2026-12-18-0', MAINTENANT), false)
    assert.equal(defiConnu('ohm', '2026-12-21-5', MAINTENANT), false)
    assert.equal(defiConnu('cuisine', '2026-12-21-0', MAINTENANT), false)
    assert.equal(defiConnu('ohm', 'nimporte', MAINTENANT), false)
  })

  it('LES LABOS DU 23/12 SONT ACCEPTÉS, SANS DÉFI FIXE', () => {
    for (const labo of ['droites', 'tangente', 'projectile', 'ph', 'pile', 'optique', 'triangle', 'balance', 'stats', 'complexes', 'genetique', 'phrase']) {
      assert.equal(defiConnu(labo, '2026-12-21-0', MAINTENANT), true, labo)
      assert.equal(defiConnu(labo, 'allumer', MAINTENANT), false, labo)
      assert.deepEqual(DEFIS_DU_LABO[labo], [])
    }
  })

  it('DEUX CENTS POINTS PAR JOUR AU PLUS, QUEL QUE SOIT LE NOMBRE DE LABOS', () => {
    // Seize labos à cinq défis feraient huit cents points : les quiz ne pèseraient plus rien.
    assert.equal(PLAFOND_PAR_JOUR * POINTS_PAR_DEFI, 200)
    assert.equal(rapporte(0), true)
    assert.equal(rapporte(19), true)
    assert.equal(rapporte(20), false)
    assert.equal(rapporte(45), false)
    // Le plafond se compte sur le jour du défi, tous labos confondus.
    assert.equal(jourDuDefi('2026-12-21-3'), '2026-12-21')
    assert.equal(jourDuDefi('allumer'), null)
    assert.equal(motifDuJour('2026-12-21', 'u1'), 'labo:%:2026-12-21-_:u1')
  })

  it('LA ROUTE COMPTE AVANT DE CRÉDITER, ET UN DÉFI HORS PLAFOND RESTE RÉUSSI', () => {
    const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const debut = routes.indexOf("app.post('/labo/defis'")
    const route = routes.slice(debut, routes.indexOf('\n})\n', debut))
    const comptage = route.indexOf(".like('reference', motifDuJour(jour, userId))")
    assert.ok(comptage > -1 && comptage < route.indexOf("rpc('crediter_points'"))
    assert.match(route, /if \(!rapporte\(count \?\? 0\)\) return c\.json\(\{ points: 0, deja: false, plafond: true \}\)/)
  })

  it('LES DÉFIS FIXES D’AVANT RESTENT ACCEPTÉS, ET LA RÉFÉRENCE SE RELIT', () => {
    assert.equal(defiConnu('ohm', 'allumer', MAINTENANT), true)
    const ref = referenceDuDefi('ohm', '2026-12-21-3', 'u1')
    assert.equal(ref, 'labo:ohm:2026-12-21-3:u1')
    assert.equal(defiDeLaReference(ref), 'ohm:2026-12-21-3')
  })
})
