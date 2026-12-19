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

  it('UN SECOND COURS RESTE FERMÉ, et le refus dit quoi faire', () => {
    const second = lectureDuCours({ formule: FORMULES.FREE, dejaCompte: false, consomme: 1 })
    assert.equal(second.permis, false)
    assert.equal(second.compter, false)
    assert.match(second.message ?? '', /1 cours enregistré par mois/)
    assert.match(second.message ?? '', /Prenez un abonnement/)
    assert.match(second.message ?? '', /1er du mois prochain/)
    assert.match(second.message ?? '', /achetés restent à vous/)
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
    assert.match(refus.message ?? '', /Changez d’abonnement/)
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
