import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  JOURS_AVANT_PURGE,
  finDAbonnement,
  joursAvantEffacement,
  coursVerrouille,
} from './abonnement'

/**
 * La fin d'abonnement, telle que le site la compte.
 *
 * Décision du propriétaire, 07/12 : « blocage immédiat, 7 jours pour
 * renouveler ». Le serveur refuse de signer dès le lendemain de l'échéance ;
 * ce module traduit son refus en ce que l'écran affiche.
 */
describe('reconnaître le refus', () => {
  it('se fait sur `reason`, pas sur la phrase', () => {
    /*
     * Le point de ce test. Reconnaître la situation à la formulation du
     * message marche le jour où on l'écrit, et casse à la première retouche
     * — sans rien casser de visible : l'écran retombe sur le bandeau
     * générique, qui dit quelque chose de vrai. Il manque seulement les sept
     * jours et le bouton, c'est-à-dire tout ce qui sert.
     */
    expect(
      finDAbonnement({
        error: 'une phrase que personne n’a prévue',
        reason: 'SUBSCRIPTION_ENDED',
        endedAt: '2026-12-10T00:00:00.000Z',
        graceDays: 7,
      }),
    ).toEqual({
      endedAt: '2026-12-10T00:00:00.000Z',
      graceDays: 7,
      essai: false,
    })
  })

  it('et tout autre refus n’est pas une fin d’abonnement', () => {
    // Une vidéo en préparation, un cours non acheté, une panne : trois refus
    // qui n'appellent ni le compte à rebours ni le bouton.
    expect(finDAbonnement(undefined)).toBeNull()
    expect(finDAbonnement({})).toBeNull()
    expect(finDAbonnement({ reason: 'NOT_PURCHASED' })).toBeNull()
    expect(
      finDAbonnement({ error: 'Cette video est en preparation.' }),
    ).toBeNull()
  })

  it('un sursis absent retombe sur celui de la charte', () => {
    // Un serveur plus ancien que ce code ne l'envoie pas. Mieux vaut le
    // nombre du fichier partagé qu'un `NaN` dans la phrase.
    expect(
      finDAbonnement({
        reason: 'SUBSCRIPTION_ENDED',
        endedAt: '2026-12-10T00:00:00.000Z',
      }),
    ).toEqual({
      endedAt: '2026-12-10T00:00:00.000Z',
      graceDays: JOURS_AVANT_PURGE,
      essai: false,
    })
  })

  it('reconnaît la fin d’un essai, qui n’est pas celle d’une formule', () => {
    expect(
      finDAbonnement({
        reason: 'SUBSCRIPTION_ENDED',
        endedAt: '2026-12-10T00:00:00.000Z',
        essai: true,
      })?.essai,
    ).toBe(true)
  })
})

describe('compter les jours', () => {
  const fin = {
    endedAt: '2026-12-10T00:00:00.000Z',
    graceDays: 7,
    essai: false,
  } as const

  it('SEPT JOURS À PARTIR DE LA FERMETURE', () => {
    /*
     * Le jour de l'échéance compte encore — c'est la règle d'`isActive` côté
     * téléphone : couper à l'heure près punirait un décalage de fuseau. La
     * lecture ferme donc le 11, et la purge tombe le 18.
     */
    expect(
      joursAvantEffacement(fin, new Date('2026-12-11T00:00:00.000Z')),
    ).toBe(7)
    expect(
      joursAvantEffacement(fin, new Date('2026-12-16T00:00:00.000Z')),
    ).toBe(2)
  })

  it('tant qu’il reste une heure, la phrase dit « 1 jour »', () => {
    // « 0 jour » se lit « c'est perdu ». Zéro est réservé au moment où c'est
    // vraiment fait.
    expect(
      joursAvantEffacement(fin, new Date('2026-12-17T23:00:00.000Z')),
    ).toBe(1)
    expect(
      joursAvantEffacement(fin, new Date('2026-12-18T00:00:01.000Z')),
    ).toBe(0)
  })

  it('sans échéance, pas de compte à rebours', () => {
    /*
     * Inventer une date serait pire que se taire : l'écran annoncerait un
     * délai faux, et la personne y croirait. `null` fait disparaître la
     * phrase du milieu, et les deux autres restent.
     */
    expect(
      joursAvantEffacement(
        { endedAt: null, graceDays: 7, essai: false },
        new Date(),
      ),
    )
      .toBeNull()
    expect(
      joursAvantEffacement(
        { endedAt: 'pas une date', graceDays: 7, essai: false },
        new Date(),
      ),
    ).toBeNull()
  })
})

describe('les sept jours vivent à un seul endroit', () => {
  it('le site les lit dans le fichier partagé', () => {
    /*
     * La leçon de `commissionVente`, qui vivait à quatre endroits dont deux
     * se contredisaient. Un délai recopié mentira le jour où il change — et
     * il mentira à l'écran, parce que c'est le client qui affiche et le
     * serveur qui refuse.
     */
    const fixture = JSON.parse(
      readFileSync('../../shared/formules/formules.json', 'utf-8'),
    ) as { joursAvantPurge: number }

    expect(JOURS_AVANT_PURGE).toBe(fixture.joursAvantPurge)

    const source = readFileSync('src/lib/abonnement.ts', 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]*\/\/.*$/gm, '')
    expect(
      /JOURS_AVANT_PURGE\s*=\s*7\b/.test(source),
      'le sursis est tapé en clair : lisez-le dans formules.json',
    ).toBe(false)
  })
})

describe('le cours du mois déjà pris (19/12)', () => {
  it('se reconnaît à son motif, et garde le message du serveur', () => {
    const message = 'Votre abonnement Gratuit ouvre 1 cours enregistré par mois.'
    expect(coursVerrouille({ reason: 'QUOTA_COURS' }, message)).toBe(message)
  })

  it('ne se confond pas avec une fin d’abonnement', () => {
    expect(coursVerrouille({ reason: 'SUBSCRIPTION_ENDED' }, 'x')).toBeNull()
    expect(coursVerrouille(undefined, 'x')).toBeNull()
    expect(finDAbonnement({ reason: 'QUOTA_COURS' })).toBeNull()
  })
})
