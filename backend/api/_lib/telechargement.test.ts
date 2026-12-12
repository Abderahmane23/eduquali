import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { fenetreOuverte, peutTelecharger } from './telechargement.ts'

/*
 * --- Pourquoi ces epreuves --------------------------------------------------
 *
 * A7. La porte se referme sur un service PAYE, et une erreur silencieuse
 * irait dans le mauvais sens : une date illisible qui ouvrirait la porte
 * donnerait le telechargement a une ecole qui n'a jamais souscrit, et
 * personne ne le verrait jamais — ca marche, donc ca va.
 */

const MAINTENANT = new Date('2026-12-11T10:00:00.000Z')

describe('La fenetre d’abonnement', () => {
  it('ouverte tant que la fin est devant', () => {
    assert.equal(fenetreOuverte('2026-12-12T00:00:00.000Z', MAINTENANT), true)
  })

  it('fermee des que la fin est passee', () => {
    assert.equal(fenetreOuverte('2026-12-11T09:59:59.000Z', MAINTENANT), false)
  })

  it('LA BORNE EST STRICTE', () => {
    /*
     * `finit_le` est l'instant ou l'acces se ferme, pas le dernier instant ou
     * il est ouvert. Une comparaison large laisserait passer la milliseconde
     * exacte de l'expiration — cas qui n'arrive jamais a la main, et toujours
     * dans une epreuve.
     */
    assert.equal(fenetreOuverte(MAINTENANT.toISOString(), MAINTENANT), false)
  })

  it('ET UNE DATE QU’ON NE SAIT PAS LIRE FERME', () => {
    /*
     * Dans l'autre sens, le telechargement s'ouvrirait a une ecole qui n'a
     * jamais souscrit, et rien ne le signalerait : ca marche, donc ca va.
     */
    assert.equal(fenetreOuverte('pas une date', MAINTENANT), false)
    assert.equal(fenetreOuverte('', MAINTENANT), false)
    assert.equal(fenetreOuverte(null, MAINTENANT), false)
    assert.equal(fenetreOuverte(undefined, MAINTENANT), false)
  })
})

describe('Le verdict', () => {
  it('une ecole abonnee ouvre la porte', () => {
    const verdict = peutTelecharger({
      institutionId: 'ecole-1',
      finitLe: '2027-01-01T00:00:00.000Z',
      maintenant: MAINTENANT,
    })
    assert.equal(verdict.autorise, true)
    assert.equal(verdict.refus, undefined)
  })

  it('SANS ECOLE N’EST PAS LA MEME CHOSE QUE SANS ABONNEMENT', () => {
    /*
     * Les deux refus demandent deux gestes differents, et un seul message
     * pour les deux enverrait la moitie des gens au mauvais endroit :
     *
     *   * sans ecole — il faut rejoindre une classe, et c'est le cas le plus
     *     frequent : la plupart des eleves ne passent par aucune ecole ;
     *   * ecole non abonnee — il faut en parler a son etablissement, et
     *     l'eleve n'y peut rien lui-meme.
     */
    const sansEcole = peutTelecharger({
      institutionId: null,
      finitLe: '2027-01-01T00:00:00.000Z',
      maintenant: MAINTENANT,
    })
    assert.equal(sansEcole.refus, 'SANS_ECOLE')

    const nonAbonnee = peutTelecharger({
      institutionId: 'ecole-1',
      finitLe: '2026-01-01T00:00:00.000Z',
      maintenant: MAINTENANT,
    })
    assert.equal(nonAbonnee.refus, 'ECOLE_NON_ABONNEE')
  })

  it('et une ecole sans abonnement garde sa date nulle', () => {
    // L'ecran dit « jamais souscrit » plutot qu'une echeance inventee.
    const verdict = peutTelecharger({
      institutionId: 'ecole-1',
      finitLe: null,
      maintenant: MAINTENANT,
    })
    assert.equal(verdict.autorise, false)
    assert.equal(verdict.finitLe, null)
  })
})
