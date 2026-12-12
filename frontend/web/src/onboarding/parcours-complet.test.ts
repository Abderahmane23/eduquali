import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { canContinue, flatSteps, stepApplies } from './spec'
import type { Answers, FlowSpec, Step } from './spec'

/**
 * Chaque parcours se termine.
 *
 * =======================================================================
 * « Ça bloque sur Terminer » (08/11)
 * =======================================================================
 *
 * Le bouton du dernier écran est désactivé tant que `canContinue(step,
 * answers)` est faux, et il ne dit pas pourquoi : un bouton gris n'a pas de
 * message d'erreur. Signalé sur les trois types de compte et sur les deux
 * clients — donc dans ce qui est commun, c'est-à-dire la règle de
 * validation et les fichiers de parcours partagés.
 *
 * Cette épreuve remplit chaque pas d'une réponse plausible, dans l'ordre,
 * et vérifie qu'aucun ne refuse d'avancer. Si un pas refuse une réponse
 * pourtant bien formée, c'est lui qui bloque, et elle le nomme.
 */

const RACINE = join(import.meta.dirname ?? 'src', '../../../../shared/onboarding')

function lire(nom: string): FlowSpec {
  return JSON.parse(
    readFileSync(join(RACINE, `${nom}_onboarding.json`), 'utf-8'),
  ) as FlowSpec
}

/**
 * Une réponse plausible pour [step].
 *
 * On ne cherche pas à imiter un vrai choix : on donne la forme que
 * `canContinue` attend. Si elle refuse cela, elle refuserait aussi la vraie.
 */
function repondre(step: Step, answers: Answers): void {
  const poser = (cle: string | undefined, valeur: unknown) => {
    if (cle) answers[cle] = valeur as Answers[string]
  }

  switch (step.type) {
    case 'form':
      for (const field of step.fields ?? []) {
        if (field.type === 'days') {
          poser(field.id, ['MON', 'TUE', 'WED'])
        } else if (field.minLength != null) {
          poser(field.id, 'x'.repeat(Math.max(field.minLength, 8)))
        } else {
          poser(field.id, 'reponse')
        }
      }
      break

    case 'single_choice':
    case 'role_select':
      // La valeur d'une option déclarée en ligne quand il y en a une, sinon
      // une valeur quelconque : `canContinue` ne vérifie que la présence.
      poser(step.fieldId, step.options?.[0]?.value ?? 'OPTION')
      break

    case 'multi_choice':
      poser(step.fieldId, [step.options?.[0]?.value ?? 'OPTION'])
      break

    case 'day_hours':
      // Trois jours : `home_availability` demande `minSelected: 3`, et une
      // seule journée ferait échouer cette épreuve sur une règle du produit
      // plutôt que sur un défaut.
      poser(step.fieldId, {
        MON: ['MORNING'],
        TUE: ['MORNING'],
        WED: ['AFTERNOON'],
      })
      break

    case 'range':
      poser(step.fieldId, 5)
      break

    default:
      // statement, steps_preview, upload… : rien à répondre.
      break
  }
}

describe('chaque parcours se termine', () => {
  for (const nom of ['student', 'teacher', 'institution']) {
    it(`${nom} : aucun pas ne refuse une réponse plausible`, () => {
      const spec = lire(nom)
      const answers: Answers = {}
      const bloquants: string[] = []

      for (const step of flatSteps(spec)) {
        if (!stepApplies(step, answers)) continue
        repondre(step, answers)
        if (!canContinue(step, answers)) {
          bloquants.push(
            `${step.id} (type ${step.type}, fieldId ${step.fieldId ?? '—'})`,
          )
        }
      }

      expect(
        bloquants,
        `ces pas gardent le bouton désactivé malgré une réponse bien formée. '
          + 'Un bouton gris ne porte aucun message : l'inscription s'arrête '
          + 'sans rien dire.\n${bloquants.join('\n')}`,
      ).toEqual([])
    })
  }

  it('le dernier pas visible de chaque parcours est franchissable', () => {
    const refus: string[] = []
    for (const nom of ['student', 'teacher', 'institution']) {
      const spec = lire(nom)
      const answers: Answers = {}
      let dernier: Step | undefined
      for (const step of flatSteps(spec)) {
        if (!stepApplies(step, answers)) continue
        repondre(step, answers)
        dernier = step
      }
      if (dernier && !canContinue(dernier, answers)) {
        refus.push(`${nom} → ${dernier.id} (${dernier.type})`)
      }
    }
    expect(refus, `« Terminer » reste gris :\n${refus.join('\n')}`).toEqual([])
  })
})
