import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  COLONNE_DU_GROUPE,
  confiance,
  estUnGroupe,
  groupeDe,
  messageDeRefus,
  messageDeRetrait,
  messageDeVerification,
  PIECES_DU_GROUPE,
  motifRecevable,
  PIECES_D_IDENTITE,
  PIECES_DU_DIPLOME,
} from './dossiers.ts'

const piece = (type: string, status: string) => ({ type, status })

describe('la vérification des pièces d’un professeur', () => {
  it('L’IDENTITÉ TIENT À TROIS PIÈCES, LE DIPLÔME À UNE', () => {
    assert.deepEqual([...PIECES_D_IDENTITE], ['ID_FRONT', 'ID_BACK', 'SELFIE'])
    assert.deepEqual([...PIECES_DU_DIPLOME], ['DIPLOMA'])
    assert.equal(groupeDe('SELFIE'), 'identite')
    assert.equal(groupeDe('DIPLOMA'), 'diplome')
    // Le CV se lit, il ne vérifie rien.
    assert.equal(groupeDe('CV'), null)
  })

  it('VÉRIFIÉ QUAND TOUTES LES PIÈCES LE SONT, PAS AVANT', () => {
    const deux = [piece('ID_FRONT', 'VERIFIED'), piece('ID_BACK', 'VERIFIED'), piece('SELFIE', 'UPLOADED')]
    assert.equal(confiance('PENDING', deux, PIECES_D_IDENTITE), 'PENDING')
    const trois = [piece('ID_FRONT', 'VERIFIED'), piece('ID_BACK', 'VERIFIED'), piece('SELFIE', 'VERIFIED')]
    assert.equal(confiance('PENDING', trois, PIECES_D_IDENTITE), 'VERIFIED')
    // Le diplôme vérifié ne vérifie pas l'identité, et inversement.
    assert.equal(confiance('NONE', [piece('DIPLOMA', 'VERIFIED')], PIECES_D_IDENTITE), 'NONE')
    assert.equal(confiance('NONE', [piece('DIPLOMA', 'VERIFIED')], PIECES_DU_DIPLOME), 'VERIFIED')
  })

  it('UNE PIÈCE REFUSÉE REFUSE LE GROUPE, UN NOUVEAU DÉPÔT LE REMET EN ATTENTE', () => {
    const refusee = [piece('ID_FRONT', 'VERIFIED'), piece('ID_BACK', 'VERIFIED'), piece('SELFIE', 'REJECTED')]
    assert.equal(confiance('PENDING', refusee, PIECES_D_IDENTITE), 'REJECTED')
    // Le professeur redépose sa photo : la ligne refusée est remplacée.
    const redeposee = [piece('ID_FRONT', 'VERIFIED'), piece('ID_BACK', 'VERIFIED'), piece('SELFIE', 'UPLOADED')]
    assert.equal(confiance('REJECTED', redeposee, PIECES_D_IDENTITE), 'PENDING')
  })

  it('RIEN DE DÉPOSÉ, RIEN DE DIT ; UN ENVOI INTERROMPU NE COMPTE PAS', () => {
    assert.equal(confiance('NONE', [], PIECES_D_IDENTITE), 'NONE')
    assert.equal(confiance('NONE', [piece('ID_FRONT', 'PENDING_UPLOAD')], PIECES_D_IDENTITE), 'NONE')
  })

  it('VÉRIFIÉ UNE FOIS, VÉRIFIÉ TOUJOURS : ON NE DÉGRADE PAS UN COMPTE VÉRIFIÉ À LA MAIN', () => {
    // Des comptes ont été vérifiés dans la base avant le panneau, sans pièce
    // marquée : un dépôt ou un refus ne doit pas leur fermer le direct.
    assert.equal(confiance('VERIFIED', [], PIECES_D_IDENTITE), 'VERIFIED')
    assert.equal(confiance('VERIFIED', [piece('SELFIE', 'REJECTED')], PIECES_D_IDENTITE), 'VERIFIED')
    assert.equal(confiance('VERIFIED', [piece('DIPLOMA', 'UPLOADED')], PIECES_DU_DIPLOME), 'VERIFIED')
  })

  it('UN REFUS A TOUJOURS UN MOTIF, ET LE PROFESSEUR LE LIT', () => {
    assert.equal(motifRecevable(undefined), false)
    assert.equal(motifRecevable('flou'), false)
    assert.equal(motifRecevable('   '), false)
    assert.equal(motifRecevable('x'.repeat(301)), false)
    assert.equal(motifRecevable('Le numéro de la pièce est illisible'), true)
    const message = messageDeRefus('ID_BACK', 'Le numéro de la pièce est illisible.  ')
    assert.equal(
      message.body,
      'Le verso de votre pièce d’identité : Le numéro de la pièce est illisible. Déposez-la de nouveau depuis votre dossier.',
    )
    // Un type inconnu ne casse pas la phrase.
    assert.match(messageDeRefus('AUTRE', 'La photo est coupée en haut').body, /^Une pièce de votre dossier : /)
  })

  it('ON PRÉVIENT QUAND UN GROUPE VIENT D’ÊTRE VÉRIFIÉ, ET ON DIT CE QUI RESTE', () => {
    // Une pièce sur trois : le dossier n'a pas changé d'état, pas de message.
    assert.equal(
      messageDeVerification({ identite: 'PENDING', diplome: 'NONE' }, { identite: 'PENDING', diplome: 'NONE' }),
      null,
    )
    const identite = messageDeVerification({ identite: 'PENDING', diplome: 'PENDING' }, { identite: 'VERIFIED', diplome: 'PENDING' })
    assert.equal(identite?.title, 'Votre identité est vérifiée')
    assert.match(identite?.body ?? '', /Il reste votre diplôme/)
    const tout = messageDeVerification({ identite: 'VERIFIED', diplome: 'PENDING' }, { identite: 'VERIFIED', diplome: 'VERIFIED' })
    assert.equal(tout?.title, 'Votre dossier est vérifié')
    assert.match(tout?.body ?? '', /Vous pouvez programmer vos cours en direct/)
    // Déjà vérifié avant : on ne le redit pas.
    assert.equal(
      messageDeVerification({ identite: 'VERIFIED', diplome: 'VERIFIED' }, { identite: 'VERIFIED', diplome: 'VERIFIED' }),
      null,
    )
  })
})

describe('retirer une vérification (23/12)', () => {
  it('LE RETRAIT PORTE SUR L’IDENTITÉ OU LE DIPLÔME, PAS SUR UNE PIÈCE', () => {
    assert.equal(estUnGroupe('identite'), true)
    assert.equal(estUnGroupe('diplome'), true)
    assert.equal(estUnGroupe('cv'), false)
    assert.equal(estUnGroupe(undefined), false)
    assert.deepEqual([...PIECES_DU_GROUPE.identite], ['ID_FRONT', 'ID_BACK', 'SELFIE'])
    assert.deepEqual([...PIECES_DU_GROUPE.diplome], ['DIPLOMA'])
    assert.equal(COLONNE_DU_GROUPE.identite, 'identity_status')
    assert.equal(COLONNE_DU_GROUPE.diplome, 'diploma_status')
  })

  it('LE PROFESSEUR LIT LE MOTIF, PUIS CE QU’IL PEUT FAIRE', () => {
    const identite = messageDeRetrait('identite', 'La photo ne correspond pas à la pièce.  ')
    assert.equal(identite.title, 'Votre identité n’est plus vérifiée')
    assert.equal(
      identite.body,
      'La photo ne correspond pas à la pièce. Déposez de nouveau vos pièces d’identité depuis votre dossier pour relancer vos cours en direct.',
    )
    const diplome = messageDeRetrait('diplome', 'Le diplôme n’est pas reconnu')
    assert.equal(diplome.title, 'Votre diplôme n’est plus vérifié')
    assert.match(diplome.body, /^Le diplôme n’est pas reconnu\. Déposez de nouveau votre diplôme/)
  })

  it('APRÈS UN RETRAIT, UN NOUVEAU DÉPÔT REMET LE GROUPE EN ATTENTE', () => {
    // Le statut n'est plus « VERIFIED » : la règle « vérifié toujours » ne joue plus.
    const refusees = [piece('ID_FRONT', 'REJECTED'), piece('ID_BACK', 'REJECTED'), piece('SELFIE', 'REJECTED')]
    assert.equal(confiance('REJECTED', refusees, PIECES_D_IDENTITE), 'REJECTED')
    const redeposees = [piece('ID_FRONT', 'UPLOADED'), piece('ID_BACK', 'UPLOADED'), piece('SELFIE', 'UPLOADED')]
    assert.equal(confiance('REJECTED', redeposees, PIECES_D_IDENTITE), 'PENDING')
    // Un compte vérifié à la main, sans aucune pièce, puis retiré : il dépose, il attend.
    assert.equal(confiance('REJECTED', [piece('DIPLOMA', 'UPLOADED')], PIECES_DU_DIPLOME), 'PENDING')
  })

  it('LA ROUTE EST RÉSERVÉE À L’ÉQUIPE, MOTIVÉE, ET NE RETIRE QU’UNE FOIS', () => {
    const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const debut = routes.indexOf("app.post('/operations/dossiers/:teacherId/retrait'")
    assert.ok(debut > -1)
    const route = routes.slice(debut, routes.indexOf('\n})\n', debut))
    assert.match(route, /operateurOf\(c\.get\('userId'\)\)/)
    assert.match(route, /Réservé à l’exploitation/)
    assert.match(route, /!estUnGroupe\(corps\.data\.groupe\)/)
    assert.match(route, /!motifRecevable\(corps\.data\.motif\)/)
    // Rien à retirer si la vérification n'est pas posée.
    assert.match(route, /!== 'VERIFIED'[\s\S]*?409/)
    // Le filtre sur l'état d'avant : deux postes ne retirent pas deux fois.
    assert.match(route, /\.update\(\{ \[colonne\]: 'REJECTED' \}\)[\s\S]*?\.eq\(colonne, 'VERIFIED'\)/)
    // Les pièces vérifiées du groupe sont à redéposer, avec le motif.
    assert.match(route, /\.in\('type', \[\.\.\.PIECES_DU_GROUPE\[groupe\]\]\)[\s\S]*?\.eq\('status', 'VERIFIED'\)/)
    assert.match(route, /messageDeRetrait\(groupe, motif\)/)
  })

  it('LA LISTE DES VÉRIFIÉS SE CHERCHE, ET SON FILTRE NE SE CONSTRUIT PAS PAR CONCATÉNATION', () => {
    const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    assert.match(routes, /if \(c\.req\.query\('etat'\) === 'VERIFIED'\)/)
    const debut = routes.indexOf('async function professeursVerifies(')
    const liste = routes.slice(debut, routes.indexOf('\n}\n', debut))
    assert.match(liste, /\.or\('identity_status\.eq\.VERIFIED,diploma_status\.eq\.VERIFIED'\)/)
    // Le texte cherché perd ce qui a un sens dans la grammaire du filtre.
    assert.match(liste, /cherche\.replace\(\/\[,\(\)%\.\\\\\]\/g, ' '\)/)
    assert.match(liste, /\.eq\('role', 'TEACHER'\)/)
    assert.match(liste, /\.limit\(50\)/)
  })
})

describe('la migration 0105 et les routes de l’équipe', () => {
  const migration = readFileSync(
    new URL('../../supabase/migrations/0105_la_verification_des_pieces.sql', import.meta.url),
    'utf-8',
  )
  const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

  it('UN PROFESSEUR NE POSE PAS LUI-MÊME L’ÉTAT D’UNE PIÈCE', () => {
    assert.match(migration, /create trigger teacher_documents_guard_etat/)
    assert.match(migration, /when \(not appelant_de_service\(\)\)/)
    assert.match(migration, /new\.status is distinct from old\.status/)
    assert.match(migration, /new\.status is distinct from 'PENDING_UPLOAD'/)
  })

  it('LES TROIS ROUTES SONT RÉSERVÉES À L’ÉQUIPE, ET UNE PIÈCE NE SE TRANCHE QU’UNE FOIS', () => {
    for (const route of [
      "app.get('/operations/dossiers',",
      "app.get('/operations/dossiers/pieces/:id/lien',",
      "app.post('/operations/dossiers/pieces/:id/decision',",
    ]) {
      const debut = routes.indexOf(route)
      assert.ok(debut > -1, route)
      assert.match(routes.slice(debut, debut + 400), /operateurOf\(c\.get\('userId'\)\)/, route)
    }
    const decision = routes.slice(routes.indexOf("app.post('/operations/dossiers/pieces/:id/decision',"))
    // Seule une pièce reçue se tranche : deux membres de l'équipe sur la même
    // pièce ne décident pas deux fois.
    assert.match(decision.slice(0, 3200), /\.eq\('status', 'UPLOADED'\)/)
    // L'adresse d'une pièce vit cinq minutes.
    const lien = routes.slice(routes.indexOf("app.get('/operations/dossiers/pieces/:id/lien',"))
    assert.match(lien.slice(0, 1800), /expiresInSeconds: 300/)
  })

  it('LE JOURNAL D’AUDIT GARDE LES CONSULTATIONS ET LES DÉCISIONS', async () => {
    const { isAuditable } = await import('./audit.ts')
    assert.equal(isAuditable('GET', '/operations/dossiers'), true)
    assert.equal(isAuditable('GET', '/operations/dossiers/pieces/abc/lien'), true)
    assert.equal(isAuditable('POST', '/operations/dossiers/pieces/abc/decision'), true)
  })
})
