import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { ecoleQuiCouvre } from './seance-comprise.ts'

describe('une séance comprise dans l’abonnement de l’école (19/12)', () => {
  it('L’ÉLÈVE DE L’ÉCOLE, AVEC UN PROFESSEUR DE L’ÉCOLE, NE PAIE PAS SA PLACE', () => {
    assert.equal(
      ecoleQuiCouvre({ ecolesDuProfesseur: ['e1'], ecolesDeLEleve: ['e1'], ecolesOuvertes: ['e1'] }),
      'e1',
    )
  })

  it('un élève d’ailleurs paie', () => {
    assert.equal(
      ecoleQuiCouvre({ ecolesDuProfesseur: ['e1'], ecolesDeLEleve: ['e2'], ecolesOuvertes: ['e1', 'e2'] }),
      null,
    )
  })

  it('un professeur qui n’est pas de l’école : la place se paie', () => {
    assert.equal(
      ecoleQuiCouvre({ ecolesDuProfesseur: [], ecolesDeLEleve: ['e1'], ecolesOuvertes: ['e1'] }),
      null,
    )
  })

  it('une école sans accès — essai fini, abonnement échu — ne couvre plus rien', () => {
    assert.equal(
      ecoleQuiCouvre({ ecolesDuProfesseur: ['e1'], ecolesDeLEleve: ['e1'], ecolesOuvertes: [] }),
      null,
    )
  })

  it('la route demande l’accès à `ecole_a_acces`, l’essai compris', () => {
    const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const debut = route.indexOf('async function ecoleQuiCouvreLaPlace(')
    assert.ok(debut > 0, 'la lecture des écoles a disparu')
    const corps = route.slice(debut, route.indexOf('\n}\n', debut))
    assert.match(corps, /rpc\('ecole_a_acces', \{ p_institution: ecole \}\)/)
    const enrol = route.slice(route.indexOf("app.post('/live/enrol'"))
    assert.ok(
      enrol.indexOf('ecoleQuiCouvreLaPlace(') < enrol.indexOf("from('course_purchases')\n          .insert"),
      'la place comprise est vérifiée après la création du paiement',
    )
  })
})
