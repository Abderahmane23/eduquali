import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { ESSAI, FORMULES, lectureDuCours } from './formules.ts'

/**
 * Le cours du mois (19/12).
 *
 * Le gratuit annonce « 1 cours enregistré par mois » et la route de lecture
 * lui refusait tout. Décision du propriétaire : le gratuit lit son cours du
 * mois ; au-delà, la vidéo reste fermée jusqu'à l'achat d'un abonnement.
 */
describe('un cours enregistré se lit-il ?', () => {
  it('LE GRATUIT LIT SON COURS DU MOIS', () => {
    const premier = lectureDuCours({ formule: FORMULES.FREE, dejaCompte: false, consomme: 0 })
    assert.deepEqual(premier, { permis: true, compter: true })
  })

  it('et le relit sans rien consommer', () => {
    const relu = lectureDuCours({ formule: FORMULES.FREE, dejaCompte: true, consomme: 1 })
    assert.deepEqual(relu, { permis: true, compter: false })
  })

  it('UN SECOND COURS GRATUIT RESTE FERMÉ, et le refus dit quand il s’ouvre', () => {
    const second = lectureDuCours({ formule: FORMULES.FREE, dejaCompte: false, consomme: 1 })
    assert.equal(second.permis, false)
    assert.equal(second.compter, false)
    assert.match(second.message ?? '', /1 cours gratuit par mois/)
    // Aucun abonnement d'élève n'est en vente (29/12) : le refus n'en propose pas.
    assert.doesNotMatch(second.message ?? '', /abonnement pour lire/)
    assert.match(second.message ?? '', /1er du mois prochain/)
    assert.match(second.message ?? '', /Les cours que vous payez ne sont jamais limités/)
  })

  it('UN COURS PAYÉ NE PASSE JAMAIS PAR LE QUOTA (29/12)', async () => {
    const { readFileSync } = await import('node:fs')
    const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    assert.match(worker, /if \(coursId && !\(await coursPayePar\(userId, coursId\)\)\) \{/)
    assert.match(worker, /\.gt\('amount', 0\)/)
  })

  it('Découverte ouvre quatre cours, puis renvoie vers un autre abonnement', () => {
    const max = FORMULES.PRO.quotas.cours.max ?? 0
    assert.ok(max > 1)
    assert.equal(
      lectureDuCours({ formule: FORMULES.PRO, dejaCompte: false, consomme: max - 1 }).permis,
      true,
    )
    const refus = lectureDuCours({ formule: FORMULES.PRO, dejaCompte: false, consomme: max })
    assert.equal(refus.permis, false)
    // Découverte n'est plus en vente (29/12) : son abonné en cours lit la date.
    assert.match(refus.message ?? '', /autre cours gratuit s’ouvre/)
  })

  it('L’ESSAI ET ILLIMITÉ NE COMPTENT RIEN', () => {
    for (const formule of [ESSAI, FORMULES.MASTER]) {
      assert.deepEqual(
        lectureDuCours({ formule, dejaCompte: false, consomme: 99 }),
        { permis: true, compter: false },
      )
    }
  })
})
