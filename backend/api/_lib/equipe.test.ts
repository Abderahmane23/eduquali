import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { isAuditable } from './audit.ts'
import {
  decisionPossible,
  etatDemande,
  inscriptionsParSemaine,
  lundiDe,
  messagePourLEcole,
  motifRecevable,
} from './equipe.ts'

describe('la vérification des établissements', () => {
  it('LA FILE EN ATTENTE PAR DÉFAUT, ET SEULEMENT DES ÉTATS CONNUS', () => {
    assert.equal(etatDemande(undefined), 'PENDING')
    assert.equal(etatDemande('n-importe-quoi'), 'PENDING')
    assert.equal(etatDemande('REJECTED'), 'REJECTED')
    assert.equal(etatDemande('VERIFIED'), 'VERIFIED')
  })

  it('EN ATTENTE : LES DEUX DÉCISIONS ; REFUSÉ : SEULEMENT VÉRIFIER ; VÉRIFIÉ : PLUS RIEN', () => {
    assert.equal(decisionPossible('PENDING', 'VERIFIED'), true)
    assert.equal(decisionPossible('PENDING', 'REJECTED'), true)
    assert.equal(decisionPossible('REJECTED', 'VERIFIED'), true)
    assert.equal(decisionPossible('REJECTED', 'REJECTED'), false)
    // Retirer une vérification n'existe pas encore.
    assert.equal(decisionPossible('VERIFIED', 'REJECTED'), false)
    assert.equal(decisionPossible('VERIFIED', 'VERIFIED'), false)
  })

  it('UNE DÉCISION SE MOTIVE DANS LES DEUX SENS', () => {
    assert.equal(motifRecevable(undefined), false)
    assert.equal(motifRecevable('ok'), false)
    assert.equal(motifRecevable('x'.repeat(301)), false)
    assert.equal(motifRecevable('Appel au directeur le 23/12, numéro confirmé'), true)
  })

  it('L’ÉTABLISSEMENT LIT LE MOTIF D’UN REFUS, JAMAIS LA NOTE D’UNE VÉRIFICATION', () => {
    const refus = messagePourLEcole('REJECTED', 'Groupe scolaire Exemple', 'L’adresse indiquée n’existe pas.  ')
    assert.equal(
      refus.body,
      'L’adresse indiquée n’existe pas. Corrigez votre fiche, puis écrivez-nous pour une nouvelle vérification.',
    )
    const verifiee = messagePourLEcole('VERIFIED', 'Groupe scolaire Exemple', 'Appel au directeur, numéro confirmé')
    assert.equal(verifiee.title, 'Votre établissement est vérifié')
    assert.doesNotMatch(verifiee.body, /Appel au directeur/)
    assert.match(verifiee.body, /^Groupe scolaire Exemple porte maintenant/)
  })
})

describe('les chiffres du tableau de bord de l’équipe', () => {
  it('UNE SEMAINE COMMENCE LE LUNDI', () => {
    // Le mercredi 23 décembre 2026 : sa semaine commence le lundi 21.
    assert.equal(lundiDe(new Date('2026-12-23T10:00:00Z')), '2026-12-21')
    // Un dimanche appartient à la semaine qui finit, pas à celle qui vient.
    assert.equal(lundiDe(new Date('2026-12-27T23:00:00Z')), '2026-12-21')
    assert.equal(lundiDe(new Date('2026-12-21T00:00:00Z')), '2026-12-21')
  })

  it('HUIT SEMAINES, LES VIDES COMPRISES, ET CHAQUE COMPTE DANS LA BONNE COLONNE', () => {
    const semaines = inscriptionsParSemaine(
      [
        { role: 'STUDENT', created_at: '2026-12-22T08:00:00Z' },
        { role: 'PARENT', created_at: '2026-12-21T08:00:00Z' },
        { role: 'TEACHER', created_at: '2026-12-15T08:00:00Z' },
        { role: 'INSTITUTION', created_at: '2026-11-02T08:00:00Z' },
        // Un compte de l'équipe ne compte nulle part.
        { role: 'ADMIN', created_at: '2026-12-22T08:00:00Z' },
        // Trop ancien : hors des huit semaines.
        { role: 'STUDENT', created_at: '2026-09-01T08:00:00Z' },
        { role: 'STUDENT', created_at: 'pas une date' },
      ],
      new Date('2026-12-23T10:00:00Z'),
    )
    assert.equal(semaines.length, 8)
    assert.equal(semaines[0]?.semaine, '2026-11-02')
    assert.deepEqual(semaines[7], { semaine: '2026-12-21', eleves: 2, professeurs: 0, ecoles: 0 })
    assert.deepEqual(semaines[6], { semaine: '2026-12-14', eleves: 0, professeurs: 1, ecoles: 0 })
    assert.equal(semaines[0]?.ecoles, 1)
    // Les semaines sans inscription sont là, à zéro.
    assert.deepEqual(semaines[3], { semaine: '2026-11-23', eleves: 0, professeurs: 0, ecoles: 0 })
  })

  it('COMPTER N’EST PAS CONSULTER : LE TABLEAU N’EST PAS JOURNALISÉ, LES ÉCOLES LE SONT', () => {
    assert.equal(isAuditable('GET', '/operations/tableau'), false)
    assert.equal(isAuditable('GET', '/operations/ecoles'), true)
    assert.equal(isAuditable('POST', '/operations/ecoles/abc/decision'), true)
  })
})

describe('les routes de l’équipe pour les établissements', () => {
  const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  const migration = readFileSync(
    new URL('../../supabase/migrations/0106_la_verification_des_ecoles.sql', import.meta.url),
    'utf-8',
  )

  it('RÉSERVÉES À L’ÉQUIPE', () => {
    for (const route of [
      "app.get('/operations/tableau',",
      "app.get('/operations/ecoles',",
      "app.post('/operations/ecoles/:id/decision',",
    ]) {
      const debut = routes.indexOf(route)
      assert.ok(debut > -1, route)
      assert.match(routes.slice(debut, debut + 400), /operateurOf\(c\.get\('userId'\)\)/, route)
    }
  })

  it('LES NOTES DE L’ÉQUIPE NE SONT LISIBLES QUE PAR LE SERVEUR', () => {
    assert.match(migration, /alter table institution_verifications enable row level security/)
    // Aucune policy : la fiche d'un établissement est publique, ses notes non.
    assert.doesNotMatch(migration, /create policy/)
  })
})
