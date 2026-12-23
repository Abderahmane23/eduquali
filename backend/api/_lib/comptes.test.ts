import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  estUnRoleCreable,
  motifRecevable,
  nomPropre,
  numeroRecevable,
  porteDeLArgent,
  refusDeModification,
  refusDeSuppression,
  SANS_ATTACHES,
  typeDEtablissement,
} from './comptes.ts'

const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/** Le corps d'une route, de sa déclaration à sa fermeture. */
function route(declaration: string): string {
  const debut = routes.indexOf(declaration)
  assert.ok(debut > -1, `${declaration} introuvable`)
  return routes.slice(debut, routes.indexOf('\n})\n', debut))
}

describe('créer un compte', () => {
  it('UN ÉLÈVE, UN PROFESSEUR OU UN ÉTABLISSEMENT : JAMAIS UN COMPTE DE L’ÉQUIPE', () => {
    assert.equal(estUnRoleCreable('STUDENT'), true)
    assert.equal(estUnRoleCreable('TEACHER'), true)
    assert.equal(estUnRoleCreable('INSTITUTION'), true)
    assert.equal(estUnRoleCreable('ADMIN'), false)
    assert.equal(estUnRoleCreable('PARENT'), false)
    assert.equal(estUnRoleCreable(undefined), false)
  })

  it('UN NOM S’ÉCRIT SANS ESPACES EN TROP, ET NE PEUT ÊTRE NI VIDE NI UN ROMAN', () => {
    assert.equal(nomPropre('  Mariama   Bah '), 'Mariama Bah')
    assert.equal(nomPropre('   '), null)
    assert.equal(nomPropre(''), null)
    assert.equal(nomPropre('x'.repeat(61)), null)
    assert.equal(nomPropre('x'.repeat(61), 120), 'x'.repeat(61))
    assert.equal(nomPropre(42), null)
  })

  it('NEUF CHIFFRES, SANS INDICATIF', () => {
    assert.equal(numeroRecevable('620121212'), true)
    assert.equal(numeroRecevable('62012121'), false)
    assert.equal(numeroRecevable('+224620121212'), false)
    assert.equal(numeroRecevable('620 12 12 12'), false)
  })

  it('UN TYPE D’ÉTABLISSEMENT INCONNU DEVIENT UNE ÉCOLE', () => {
    assert.equal(typeDEtablissement('UNIVERSITY'), 'UNIVERSITY')
    assert.equal(typeDEtablissement('N-IMPORTE'), 'SCHOOL')
    assert.equal(typeDEtablissement(undefined), 'SCHOOL')
  })

  it('LA ROUTE : RÉSERVÉE À L’ÉQUIPE, NUMÉRO UNIQUE, ET L’IDENTITÉ RETIRÉE SI LA FICHE ÉCHOUE', () => {
    const creation = route("app.post('/supervision/comptes', async (c) => {")
    assert.match(creation, /operateurOf\(c\.get\('userId'\)\)/)
    assert.match(creation, /Réservé à l’exploitation/)
    assert.match(creation, /!estUnRoleCreable\(role\)/)
    assert.match(creation, /numeroRecevable\(numero\)/)
    assert.match(creation, /'Ce numéro a déjà un compte\.'[\s\S]*?409/)
    // L'identité du numéro, comme à l'inscription.
    assert.match(creation, /email: adresseDuCompte\(numero\)/)
    // Un mot de passe provisoire, jamais choisi par l'opérateur.
    assert.match(creation, /const motDePasse = motDePasseProvisoire\(\)/)
    assert.doesNotMatch(creation, /corps\.data\.(motDePasse|password)/)
    // Le numéro ne reste pas pris par un compte inutilisable.
    assert.match(creation, /if \(echec\) \{[\s\S]*?auth\.admin\.deleteUser\(id\)/)
  })
})

describe('modifier un compte', () => {
  it('UN MOTIF D’AU MOINS DIX CARACTÈRES, QUI PART AU JOURNAL', () => {
    assert.equal(motifRecevable(undefined), false)
    assert.equal(motifRecevable('erreur'), false)
    assert.equal(motifRecevable('x'.repeat(501)), false)
    assert.equal(motifRecevable('Numéro mal saisi à l’inscription'), true)
  })

  it('UN COMPTE DE L’ÉQUIPE NE SE MODIFIE PAS ICI', () => {
    assert.equal(refusDeModification('ADMIN')?.code, 409)
    assert.equal(refusDeModification('TEACHER'), null)
    assert.equal(refusDeModification('STUDENT'), null)
  })

  it('LA ROUTE : L’IDENTITÉ D’ABORD, ET L’ANCIEN NUMÉRO REMIS SI LE PROFIL ÉCHOUE', () => {
    const modification = route("app.put('/supervision/comptes/:id', async (c) => {")
    assert.match(modification, /operateurOf\(c\.get\('userId'\)\)/)
    assert.match(modification, /refusDeModification\(String\(avant\.role\)\)/)
    assert.match(modification, /motifDeCompteRecevable\(corps\.data\.motif\)/)
    // Le nouveau numéro ne doit appartenir à personne d'autre.
    assert.match(modification, /\.eq\('phone', numero\)\s*\.neq\('id', id\)/)
    const identite = modification.indexOf('email: adresseDuCompte(numero)')
    const profil = modification.indexOf(".update({ first_name: prenom, last_name: nom, phone: numero")
    assert.ok(identite > -1 && profil > identite)
    assert.match(modification, /email: adresseDuCompte\(ancien\)/)
  })
})

describe('ouvrir un compte de l’équipe', () => {
  const script = readFileSync(new URL('../../scripts/poser-equipe.mjs', import.meta.url), 'utf-8')

  it('PAR UN SCRIPT, DANS UN TERMINAL : JAMAIS PAR LE PANNEAU NI PAR UN OUTIL', () => {
    // Le panneau ne crée aucun compte de l'équipe.
    assert.equal(estUnRoleCreable('ADMIN'), false)
    // Sans terminal, le script s'arrête avant de lire la base ou la clé.
    const refus = script.indexOf('if (!process.stdin.isTTY || !process.stdout.isTTY)')
    assert.ok(refus > -1)
    assert.ok(refus < script.indexOf('process.env.SUPABASE_SERVICE_ROLE_KEY'))
    assert.ok(refus < script.indexOf('createClient('))
  })

  it('LE MOT DE PASSE SE TAPE, NE S’AFFICHE PAS, ET N’EST ÉCRIT NULLE PART', () => {
    assert.match(script, /entree\.setRawMode\(true\)/)
    // Aucun argument, aucune variable, aucun fichier ne le porte.
    assert.doesNotMatch(script, /process\.env\.[A-Z_]*(PASSWORD|MOT_DE_PASSE)/)
    assert.doesNotMatch(script, /writeFile|appendFile/)
    // Aucune ligne n'écrit le mot de passe à l'écran.
    for (const ligne of script.split('\n')) {
      if (/console\.(log|error)|finir\(|process\.stdout\.write/.test(ligne)) {
        assert.doesNotMatch(ligne, /\$\{(motDePasse|encore|texte)\}/, ligne)
        assert.doesNotMatch(ligne, /[(,+]\s*(motDePasse|encore|texte)\s*[),+]/, ligne)
      }
    }
    assert.match(script, /MOT_DE_PASSE_MIN = 12/)
    assert.match(script, /if \(encore !== motDePasse\)/)
  })

  it('NI LA CLÉ NI L’ADRESSE DU PROJET NE S’AFFICHENT', () => {
    for (const ligne of script.split('\n')) {
      if (/console\.(log|error)|finir\(/.test(ligne)) assert.doesNotMatch(ligne, /\$\{(cle|url)\}/, ligne)
    }
  })
})

describe('supprimer un compte', () => {
  const base = {
    cible: 'compte-1',
    operateur: 'equipe-1',
    role: 'STUDENT',
    numero: '620121212',
    confirmation: '620 12 12 12',
    attaches: SANS_ATTACHES,
  }

  it('UN COMPTE SANS ARGENT SE SUPPRIME, UNE FOIS SON NUMÉRO RETAPÉ', () => {
    assert.equal(refusDeSuppression(base), null)
    assert.equal(refusDeSuppression({ ...base, confirmation: '+224 620 12 12 12' })?.code, 400)
    assert.equal(refusDeSuppression({ ...base, confirmation: '620121213' })?.code, 400)
    assert.equal(refusDeSuppression({ ...base, confirmation: '' })?.code, 400)
    // Un compte sans numéro ne se confirme par rien : il ne se supprime pas d'ici.
    assert.equal(refusDeSuppression({ ...base, numero: null, confirmation: '' })?.code, 400)
  })

  it('NI SOI-MÊME, NI UN COMPTE DE L’ÉQUIPE', () => {
    assert.match(refusDeSuppression({ ...base, cible: 'equipe-1' })?.message ?? '', /lui-même/)
    assert.match(refusDeSuppression({ ...base, role: 'ADMIN' })?.message ?? '', /équipe/)
  })

  it('UN COMPTE QUI PORTE DE L’ARGENT SE SUSPEND, IL NE SE SUPPRIME PAS', () => {
    assert.equal(porteDeLArgent(SANS_ATTACHES), false)
    for (const cle of ['achatsPayes', 'placesConfirmees', 'revenusGnf', 'ventes', 'factures'] as const) {
      const attaches = { ...SANS_ATTACHES, [cle]: 1 }
      assert.equal(porteDeLArgent(attaches), true, cle)
      const refus = refusDeSuppression({ ...base, attaches })
      assert.equal(refus?.code, 409, cle)
      assert.match(refus?.message ?? '', /Suspendez-le/)
    }
  })

  it('LA ROUTE : DANS LE DOUTE RIEN NE SE SUPPRIME, ET LE COMPTE PART AVANT CE QUI LE SUIT', () => {
    const suppression = route("app.post('/supervision/comptes/:id/suppression', async (c) => {")
    assert.match(suppression, /operateurOf\(c\.get\('userId'\)\)/)
    assert.match(suppression, /motifDeCompteRecevable\(corps\.data\.motif\)/)
    // Des paiements illisibles valent refus.
    assert.match(suppression, /if \(!attaches\) \{[\s\S]*?rien n’est supprimé[\s\S]*?503/)
    assert.match(suppression, /refusDeSuppression\(\{/)
    // L'établissement et les pièces ne sont retirés qu'après le compte.
    const compte = suppression.indexOf('auth.admin.deleteUser(id)')
    const ecole = suppression.indexOf(".from('institutions').delete()")
    const depot = suppression.indexOf('documents.remove(cle)')
    assert.ok(compte > -1 && ecole > compte && depot > compte)
  })

  it('LES ATTACHES SE COMPTENT SANS FAIRE CONFIANCE À UNE LECTURE RATÉE', () => {
    const debut = routes.indexOf('async function attachesDuCompte(')
    const comptage = routes.slice(debut, routes.indexOf('\n}\n', debut))
    // Chaque lecture qui échoue rend « nul », jamais « zéro ».
    assert.equal((comptage.match(/return null/g) ?? []).length, 4)
    assert.match(comptage, /rpc\('revenus_enseignant'/)
    assert.match(comptage, /\.eq\('status', 'PAID'\)/)
    assert.match(comptage, /\.eq\('status', 'CONFIRMED'\)/)
    assert.match(comptage, /from\('institution_invoices'\)/)
  })

  it('LES TROIS GESTES SONT JOURNALISÉS', async () => {
    const { isAuditable } = await import('./audit.ts')
    assert.equal(isAuditable('POST', '/supervision/comptes'), true)
    assert.equal(isAuditable('PUT', '/supervision/comptes/abc'), true)
    assert.equal(isAuditable('POST', '/supervision/comptes/abc/suppression'), true)
  })
})
