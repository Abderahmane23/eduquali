import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { clesDesPieces } from './comptes.ts'

/*
 * Le panneau de l'équipe, après la revue de sécurité du 24/12 (lot 7).
 *
 * Quatre défauts, aucun critique : un motif qui n'arrivait pas au journal,
 * une trace « qui a décidé » qui pouvait se perdre, des pièces d'identité
 * laissées dans le dépôt sans plus rien pour les nommer, et un compte promu
 * dans l'équipe qui gardait son ancien mot de passe.
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')
const routes = lire('../[[...route]].ts')
const sansCommentaires = (texte: string) => texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const tranche = (debut: string) => {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `${debut} a disparu`)
  return sansCommentaires(routes.slice(i, routes.indexOf('\n})\n', i)))
}

describe('le journal d’audit', () => {
  const audit = sansCommentaires(routes.slice(routes.indexOf('const METHODES_AVEC_CORPS'), routes.indexOf('app.onError(')))

  it('LIT LE CORPS DE TOUTE MÉTHODE QUI ÉCRIT', () => {
    // `PUT /supervision/comptes/:id` change un numéro avec un motif : ni l'un ni l'autre n'arrivait au journal.
    assert.match(audit, /new Set\(\['POST', 'PUT', 'PATCH', 'DELETE'\]\)/)
    assert.match(audit, /const payload = METHODES_AVEC_CORPS\.has\(c\.req\.method\)/)
    assert.ok(!audit.includes("c.req.method === 'POST' || c.req.method === 'PATCH'"), 'le journal ne lit de nouveau que POST et PATCH')
    // La modification d'un compte est bien un PUT.
    assert.ok(routes.includes("app.put('/supervision/comptes/:id'"))
  })

  it('EST TENU JUSQU’AU BOUT, SANS FAIRE ATTENDRE LA RÉPONSE', () => {
    assert.match(audit, /const ecriture = writeEvent\(/)
    assert.match(audit, /try \{\s+c\.executionCtx\.waitUntil\(ecriture\)\s+\} catch \{\s+void ecriture\s+\}/)
    assert.ok(!/\n  void writeEvent\(/.test(audit), 'l’écriture du journal repart sans être tenue')
  })
})

describe('la décision sur un établissement', () => {
  const route = tranche("app.post('/operations/ecoles/:id/decision'")
  const migration = sansCommentaires(lire('../../supabase/migrations/0109_qui_a_decide_pour_un_etablissement.sql')).replace(/^\s*--.*$/gm, '')

  it('GARDE SON AUTEUR DANS LA TABLE, ET PAS SEULEMENT AU JOURNAL', () => {
    assert.match(route, /\.insert\(\{ institution_id: id, decision, motif, decided_by: operateur \}\)/)
    // `operateur` est le compte vérifié ADMIN, pas un champ de la demande.
    assert.match(route, /const operateur = await operateurOf\(c\.get\('userId'\)\)/)
    assert.match(migration, /add column if not exists decided_by uuid references profiles \(id\) on delete set null/)
  })

  it('UNE TRACE QUI N’A PAS PU S’ÉCRIRE SE LIT DANS LES JOURNAUX', () => {
    // supabase-js ne lève pas : sans lire `error`, le `catch` ne voyait jamais rien.
    assert.match(route, /const \{ error: trace \} = await service\s+\.from\('institution_verifications'\)/)
    assert.match(route, /if \(trace\) console\.error\('\[ecoles\] trace de la decision non ecrite', id, trace\.message\)/)
  })
})

describe('les pièces d’un compte supprimé', () => {
  const route = tranche("app.post('/supervision/comptes/:id/suppression'")
  const migration = sansCommentaires(lire('../../supabase/migrations/0110_les_pieces_a_purger.sql')).replace(/^\s*--.*$/gm, '')

  it('LES CLÉS : SANS DOUBLON, SANS LIGNE VIDE', () => {
    assert.deepEqual(clesDesPieces([{ storage_path: 'profs/a/identite.jpg' }, { storage_path: ' profs/a/diplome.pdf ' }]), ['profs/a/identite.jpg', 'profs/a/diplome.pdf'])
    assert.deepEqual(clesDesPieces([{ storage_path: 'x' }, { storage_path: 'x' }]), ['x'])
    assert.deepEqual(clesDesPieces([{ storage_path: null }, { storage_path: '' }, { storage_path: '   ' }, {}]), [])
    assert.deepEqual(clesDesPieces([]), [])
  })

  it('UNE LECTURE QUI ÉCHOUE ARRÊTE TOUT, AVANT DE SUPPRIMER', () => {
    const suppression = route.indexOf('service.auth.admin.deleteUser(id)')
    assert.ok(suppression > 0)
    for (const garde of ['if (lectureEcoles.error || lectureProfs.error)', 'if (lecturePieces.error)']) {
      const i = route.indexOf(garde)
      assert.ok(i > 0 && i < suppression, `${garde} : absent, ou après la suppression`)
    }
    assert.match(route, /rien n’est supprimé/)
  })

  it('LES PIÈCES SONT NOTÉES AVANT LA SUPPRESSION, ET EFFACÉES UNE À UNE APRÈS', () => {
    const note = route.indexOf(".from('depot_a_purger')\n      .upsert(")
    const suppression = route.indexOf('service.auth.admin.deleteUser(id)')
    const retrait = route.indexOf('if (await documents.remove(cle))')
    assert.ok(note > 0 && note < suppression && suppression < retrait, 'l’ordre noter, supprimer, retirer a changé')
    // Un fichier retiré quitte la liste ; un fichier resté y demeure, avec sa clé au journal.
    assert.match(route, /if \(await documents\.remove\(cle\)\) \{\s+await service\.from\('depot_a_purger'\)\.delete\(\)\.eq\('cle', cle\)/)
    assert.match(route, /console\.error\('\[comptes\] piece non retiree du depot, gardee dans depot_a_purger', cle\)/)
    // Sans dépôt joignable, on ne supprime pas : les fichiers resteraient.
    const sansDepot = route.indexOf('if (!documents) {')
    assert.ok(sansDepot > 0 && sansDepot < suppression)
    // La suppression refusée par la base : les pièces ne sont plus à purger.
    assert.match(route, /if \(cles\.length > 0\) await service\.from\('depot_a_purger'\)\.delete\(\)\.in\('cle', cles\)/)
  })

  it('CE QUI ÉTAIT RESTÉ SE RETENTE À LA SUPPRESSION SUIVANTE', () => {
    // La migration le promet : sans cette reprise, la liste ne ferait que grandir.
    const reprise = route.indexOf(".from('depot_a_purger')\n      .select('cle')")
    assert.ok(reprise > route.indexOf('service.auth.admin.deleteUser(id)'), 'la reprise a disparu, ou passe avant la suppression')
    assert.match(route.slice(reprise, reprise + 500), /\.order\('created_at', \{ ascending: true \}\)\s+\.limit\(20\)/)
    // Les pièces du compte qu'on vient de traiter ne sont pas retentées une seconde fois.
    assert.match(route.slice(reprise, reprise + 500), /if \(cles\.includes\(cle\)\) continue/)
  })

  it('LA LISTE À PURGER N’EST LISIBLE QUE PAR LE SERVEUR', () => {
    assert.match(migration, /create table if not exists depot_a_purger/)
    assert.match(migration, /cle\s+text primary key/)
    assert.match(migration, /alter table depot_a_purger enable row level security/)
    assert.ok(!/create policy/.test(migration), 'une policy ouvre la liste des pièces à un client')
  })
})

describe('passer un compte existant dans l’équipe', () => {
  const script = lire('../../scripts/poser-equipe.mjs')

  it('LUI DONNE UN NOUVEAU MOT DE PASSE, AVANT DE CHANGER SON RÔLE', () => {
    const motDePasse = script.indexOf('service.auth.admin.updateUserById(existant.id, { password: motDePasse })')
    const role = script.indexOf(".update({ role: 'ADMIN'")
    assert.ok(motDePasse > 0 && role > motDePasse, 'le rôle change avant le mot de passe, ou le mot de passe ne change plus')
    // Si le mot de passe n'a pas pu changer, le rôle ne change pas.
    const refus = script.indexOf('if (erreurMotDePasse) {')
    assert.ok(refus > motDePasse && refus < role)
    assert.ok(!script.includes('garde son mot de passe'), 'le script annonce encore que le mot de passe est gardé')
  })

  it('AVEC LA MÊME EXIGENCE QUE POUR UN COMPTE NEUF', () => {
    // Une seule saisie pour les deux chemins : douze caractères, tapés deux fois, sans écho.
    assert.equal(script.match(/await choisirUnMotDePasse\(/g)?.length, 2)
    const saisie = script.slice(script.indexOf('async function choisirUnMotDePasse('), script.indexOf('const ouSeConnecter'))
    assert.match(saisie, /if \(motDePasse\.length < MOT_DE_PASSE_MIN\)/)
    assert.match(saisie, /if \(encore !== motDePasse\)/)
    assert.equal(saisie.match(/demanderEnSecret\(/g)?.length, 2)
  })

  it('ET DIT CE QU’IL NE PEUT PAS FAIRE : FERMER LES SESSIONS OUVERTES', () => {
    assert.match(script, /Une session déjà ouverte sur un autre appareil le reste jusqu’à son expiration/)
  })
})
