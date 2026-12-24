import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { readFileSync } from 'node:fs'

import {
  defiConnu,
  defiDeLaReference,
  DEFIS_DU_LABO,
  PLAFOND_PAR_JOUR,
  POINTS_PAR_DEFI,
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
    // Les noms que tout objet porte ne sont pas des labos : ils donnaient une erreur 500.
    for (const piege of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      assert.equal(defiConnu(piege, '2026-12-21-0', MAINTENANT), false, piege)
    }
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
  })

  /*
   * Le plafond est tenu par la base (24/12, migration 0108). La route lisait,
   * comptait, puis créditait : trois requêtes sans verrou, et un plafond
   * compté sur le jour écrit par le téléphone.
   */
  const migration0108 = readFileSync(
    new URL('../../supabase/migrations/0108_le_plafond_des_labos.sql', import.meta.url),
    'utf-8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*--.*$/gm, '')

  it('LA ROUTE NE COMPTE PLUS ELLE-MÊME : UNE SEULE FONCTION, AVEC LE PLAFOND DU SERVEUR', () => {
    const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const debut = routes.indexOf("app.post('/labo/defis'")
    const route = routes.slice(debut, routes.indexOf('\n})\n', debut))
    assert.match(route, /rpc\('crediter_defi_de_labo', \{\s+p_user: userId,\s+p_reference: reference,\s+p_points: POINTS_PAR_DEFI,\s+p_plafond: PLAFOND_PAR_JOUR,\s+\}\)/)
    // Plus de lecture ni de comptage depuis la route : c'est là que la course passait.
    assert.ok(!route.includes(".from('point_ledger')"), 'la route relit le grand livre elle-même')
    assert.ok(!route.includes("rpc('crediter_points'"), 'la route crédite sans passer par le plafond')
  })

  it('UN VERROU PAR COMPTE, PUIS « DÉJÀ ? », PUIS LE PLAFOND, PUIS LE CRÉDIT', () => {
    const verrou = migration0108.indexOf("perform pg_advisory_xact_lock(hashtextextended('labo:' || p_user::text, 0));")
    const deja = migration0108.indexOf('if exists (select 1 from point_ledger where reference = p_reference) then')
    const plafond = migration0108.indexOf('if v_du_jour >= p_plafond then')
    const credit = migration0108.indexOf('insert into point_ledger (owner_id, delta, reason, reference)')
    assert.ok(verrou > 0, 'le verrou a disparu')
    assert.ok(verrou < deja && deja < plafond && plafond < credit, 'l’ordre des quatre étapes a changé')
    // Un défi hors plafond reste réussi, sans points : la réponse le dit.
    assert.match(migration0108, /jsonb_build_object\('points', 0, 'deja', false, 'plafond', true\)/)
    assert.match(migration0108, /jsonb_build_object\('points', 0, 'deja', true, 'plafond', false\)/)
  })

  it('LE PLAFOND SE COMPTE SUR LE JOUR DU SERVEUR, PAS SUR CELUI DU TÉLÉPHONE', () => {
    // Trois dates sont acceptées (veille, jour, lendemain) : compter par date donnait trois plafonds.
    assert.match(migration0108, /reference like 'labo:%'\s+and created_at >= date_trunc\('day', now\(\) at time zone 'utc'\) at time zone 'utc'/)
    assert.ok(!/like .*p_reference|substring\(p_reference/.test(migration0108), 'le plafond relit la date de l’identifiant')
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.ok(
        migration0108.includes(`revoke all on function crediter_defi_de_labo(uuid, text, integer, integer) from ${role};`),
        `la fonction reste ouverte à ${role}`,
      )
    }
  })

  it('LES DÉFIS FIXES D’AVANT RESTENT ACCEPTÉS, ET LA RÉFÉRENCE SE RELIT', () => {
    assert.equal(defiConnu('ohm', 'allumer', MAINTENANT), true)
    const ref = referenceDuDefi('ohm', '2026-12-21-3', 'u1')
    assert.equal(ref, 'labo:ohm:2026-12-21-3:u1')
    assert.equal(defiDeLaReference(ref), 'ohm:2026-12-21-3')
  })
})
