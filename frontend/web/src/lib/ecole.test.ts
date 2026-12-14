import { describe, expect, it } from 'vitest'

import type { PresenceDUnEleve, TableauEcole } from '../api/server'
import {
  aFaire,
  aSuivreDAbord,
  estVide,
  part,
  pluriel,
  presenceEnMots,
  quandEnMots,
  surCombien,
} from './ecole'

/*
 * Ce que le tableau de bord d'une école dit.
 *
 * Aucune de ces règles n'ouvre un droit ; elles décident de ce qui s'affiche,
 * et elles se trompent sans rien lever. Une division par zéro donne « NaN »,
 * un tri inversé met en tête les élèves qui vont bien.
 */

function tableau(modifs: Partial<TableauEcole['ecole']> = {}, reste: Partial<TableauEcole> = {}): TableauEcole {
  return {
    jours: 30,
    ecole: {
      classes: 2,
      professeurs: 3,
      elevesSaisis: 10,
      elevesInscrits: 10,
      elevesInvites: 0,
      ...modifs,
    },
    seances: { tenues: 4, aVenir: 2, prochaines: [] },
    presence: { places: 20, presences: 18, minutesDues: 1800, minutesSuivies: 1500 },
    parClasse: [],
    parSemaine: [],
    recrutement: { offresEnLigne: 0, candidaturesATraiter: 0 },
    visibilite: { vuesDeLaFiche: 0, misesEnAvant: 0, famillesAtteintes: 0 },
    ...reste,
  }
}

function eleve(nom: string, modifs: Partial<PresenceDUnEleve> = {}): PresenceDUnEleve {
  return {
    id: nom,
    classeId: 'c1',
    classe: '10e année A',
    nom,
    statut: 'ACTIVE',
    places: 4,
    presences: 4,
    minutesDues: 360,
    minutesSuivies: 360,
    dernierePresence: null,
    ...modifs,
  }
}

describe('la part suivie', () => {
  it('se lit entre 0 et 1', () => {
    expect(part(18, 20)).toBe(0.9)
    expect(part(0, 20)).toBe(0)
    expect(part(25, 20)).toBe(1)
  })

  it('SANS RIEN À SUIVRE, ZÉRO — ET PAS « NaN »', () => {
    expect(part(0, 0)).toBe(0)
    expect(part(3, 0)).toBe(0)
  })

  it('s’écrit en compte, pas en pourcentage', () => {
    expect(surCombien(18, 20)).toBe('18 sur 20')
  })

  it('accorde', () => {
    expect(pluriel(1, 'séance', 'séances')).toBe('1 séance')
    expect(pluriel(3, 'séance', 'séances')).toBe('3 séances')
    expect(pluriel(0, 'séance', 'séances')).toBe('0 séance')
  })
})

describe('une école qui arrive', () => {
  it('sans classe, le tableau est vide', () => {
    expect(estVide(tableau({ classes: 0 }))).toBe(true)
    expect(estVide(tableau())).toBe(false)
  })
})

describe('ce qui attend l’école', () => {
  it('rien à faire, rien à montrer', () => {
    expect(aFaire(tableau())).toEqual([])
  })

  it('DANS L’ORDRE DE CE QUI BLOQUE', () => {
    const liste = aFaire(
      tableau(
        { professeurs: 0, elevesSaisis: 0, elevesInscrits: 0 },
        { recrutement: { offresEnLigne: 1, candidaturesATraiter: 2 } },
      ),
    )
    // Sans professeur, pas de séance ; sans élève, personne à compter.
    expect(liste.map((c) => c.cle)).toEqual([
      'professeurs',
      'eleves',
      'candidatures',
    ])
  })

  it('trois au plus', () => {
    const liste = aFaire(
      tableau(
        { professeurs: 0, elevesSaisis: 0, elevesInscrits: 0, elevesInvites: 4 },
        { recrutement: { offresEnLigne: 1, candidaturesATraiter: 2 } },
      ),
    )
    expect(liste).toHaveLength(3)
  })

  it('accorde les invités', () => {
    const un = aFaire(tableau({ elevesInvites: 1 }))[0]
    const trois = aFaire(tableau({ elevesInvites: 3 }))[0]
    expect(un.titre).toBe('1 élève invité n’a pas encore ouvert son compte')
    expect(trois.titre).toBe(
      '3 élèves invités n’ont pas encore ouvert leur compte',
    )
  })

  it('signale une école prête dont aucun professeur n’a programmé de séance', () => {
    const liste = aFaire(
      tableau({}, { seances: { tenues: 0, aVenir: 0, prochaines: [] } }),
    )
    expect(liste.map((c) => c.cle)).toEqual(['seances'])
  })
})

describe('les élèves à appeler d’abord', () => {
  it('CEUX QUI ONT LE MOINS SUIVI VIENNENT EN TÊTE', () => {
    const liste = aSuivreDAbord([
      eleve('Aïssatou', { presences: 4 }),
      eleve('Mamadou', { presences: 1 }),
      eleve('Kadiatou', { presences: 3 }),
    ])
    expect(liste.map((e) => e.nom)).toEqual(['Mamadou', 'Kadiatou', 'Aïssatou'])
  })

  it('puis ceux qui n’avaient aucune séance, puis les invités', () => {
    const liste = aSuivreDAbord([
      eleve('Invitée', { statut: 'INVITED', places: 0, presences: 0 }),
      eleve('Sans séance', { places: 0, presences: 0 }),
      eleve('Présent', { presences: 4 }),
    ])
    expect(liste.map((e) => e.nom)).toEqual(['Présent', 'Sans séance', 'Invitée'])
  })

  it('à part égale, l’ordre alphabétique', () => {
    const liste = aSuivreDAbord([eleve('Zeinab'), eleve('Alpha'), eleve('Élise')])
    expect(liste.map((e) => e.nom)).toEqual(['Alpha', 'Élise', 'Zeinab'])
  })

  it('ne modifie pas la liste reçue', () => {
    const recue = [eleve('B', { presences: 4 }), eleve('A', { presences: 0 })]
    aSuivreDAbord(recue)
    expect(recue.map((e) => e.nom)).toEqual(['B', 'A'])
  })
})

describe('ce qu’on dit de la présence d’un élève', () => {
  it('UN FAIT, JAMAIS UN REPROCHE', () => {
    const mots = presenceEnMots(eleve('x', { presences: 1 }))
    expect(mots).toBe('1 séance suivie sur 4')
    expect(mots).not.toMatch(/absent/i)
  })

  it('accorde', () => {
    expect(presenceEnMots(eleve('x', { presences: 3 }))).toBe(
      '3 séances suivies sur 4',
    )
    expect(presenceEnMots(eleve('x', { presences: 0 }))).toBe(
      '0 séance suivie sur 4',
    )
  })

  it('dit pourquoi il n’y a rien à dire', () => {
    expect(presenceEnMots(eleve('x', { places: 0, presences: 0 }))).toBe(
      'Aucune séance sur la période',
    )
    expect(presenceEnMots(eleve('x', { statut: 'INVITED' }))).toBe(
      'Invité, compte pas encore ouvert',
    )
  })
})

describe('quand une séance a lieu', () => {
  it('s’écrit avec « h », comme on l’écrit', () => {
    const mots = quandEnMots('2026-12-15T16:00:00')
    expect(mots).toMatch(/15 déc\./)
    expect(mots).toMatch(/16 h 00$/)
  })

  it('une date illisible ne s’affiche pas', () => {
    expect(quandEnMots('pas une date')).toBe('')
  })
})
