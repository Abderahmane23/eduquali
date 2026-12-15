import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  etapeServie,
  formeDe,
  melanger,
  quizServi,
  refusDeLaSaisie,
  type EtapeBrute,
} from './quiz-formes.ts'

/**
 * Ce que chaque type de quiz montre, et ce qu'il cache.
 *
 * --- Pourquoi ces epreuves existent -------------------------------------
 *
 * Les trois types ajoutes le 14/12 cachent chacun quelque chose de
 * different, et **se tromper ne se voit pas a l'ecran** :
 *
 *   * un « remettre dans l'ordre » servi dans l'ordre s'affiche
 *     normalement, et donne la reponse ;
 *   * un appariement servi ligne par ligne s'affiche normalement, et donne
 *     la reponse.
 *
 * Deux fuites qu'aucune relecture d'ecran ne rattrape. Elles se verifient
 * ici, sans base ni reseau, avec un tirage qu'on peut rejouer.
 */

/** Un tirage previsible : sans lui, un melange ne s'eprouve pas. */
const tirageFige = (suite: readonly number[]) => {
  let i = 0
  return () => suite[i++ % suite.length]
}

const etape = (answers: EtapeBrute['answers']): EtapeBrute => ({
  id: 'etape-1',
  position: 1,
  secondes: 10,
  question: 'Remets ces evenements dans l’ordre',
  imagePath: null,
  answers,
})

const SUITE = etape([
  { id: 'a', position: 1, libelle: 'Premier' },
  { id: 'b', position: 2, libelle: 'Deuxieme' },
  { id: 'c', position: 3, libelle: 'Troisieme' },
  { id: 'd', position: 4, libelle: 'Quatrieme' },
])

const COUPLES = etape([
  { id: 'a', position: 1, libelle: 'Conakry', paire: 'Guinee' },
  { id: 'b', position: 2, libelle: 'Bamako', paire: 'Mali' },
  { id: 'c', position: 3, libelle: 'Dakar', paire: 'Senegal' },
])

describe('Le melange melange vraiment', () => {
  it('il rend les memes elements, et n’abime pas l’entree', () => {
    const entree = [1, 2, 3, 4, 5]
    const sorti = melanger(entree, tirageFige([0.9, 0.1, 0.7, 0.3]))
    assert.deepEqual([...sorti].sort(), [1, 2, 3, 4, 5])
    assert.deepEqual(entree, [1, 2, 3, 4, 5], 'l’entree a ete modifiee')
  })

  it('IL N’EST PAS UN `sort` AU HASARD', () => {
    /*
     * `sort(() => Math.random() - 0.5)` ne melange pas : il rend un ordre
     * biaise, qui laisse les premiers elements en tete plus souvent
     * qu'ailleurs. Sur « remettre dans l'ordre », cela veut dire servir la
     * bonne reponse une fois sur quelques-unes.
     *
     * On compte donc, sur mille melanges d'une liste de quatre, combien de
     * fois le premier element reste premier. Au hasard, c'est un quart.
     */
    let premierEnTete = 0
    for (let i = 0; i < 1000; i += 1) {
      const sorti = melanger(['a', 'b', 'c', 'd'])
      if (sorti[0] === 'a') premierEnTete += 1
    }
    assert.ok(
      premierEnTete > 170 && premierEnTete < 330,
      `le premier reste en tete ${premierEnTete} fois sur 1000`,
    )
  })
})

describe('Remettre dans l’ordre ne livre pas l’ordre', () => {
  it('L’ORDRE SERVI N’EST PAS L’ORDRE DES `position`', () => {
    /*
     * **L'epreuve qui compte.** `position` porte la bonne reponse : servir
     * les reponses triees reviendrait a l'ecrire sur l'ecran.
     */
    const servie = etapeServie('ORDER', SUITE, tirageFige([0.99, 0.01, 0.99]))
    assert.notDeepEqual(
      servie.answers.map((r) => r.id),
      ['a', 'b', 'c', 'd'],
    )
    // Et rien n’est perdu en route.
    assert.deepEqual(
      servie.answers.map((r) => r.id).sort(),
      ['a', 'b', 'c', 'd'],
    )
  })

  it('et il ne sort aucune colonne de droite', () => {
    const servie = etapeServie('ORDER', SUITE, tirageFige([0.5]))
    assert.equal(servie.droites, undefined)
    for (const r of servie.answers) {
      assert.ok(!('paire' in r), 'un vis-a-vis est sorti')
    }
  })
})

describe('Associer deux colonnes ne livre pas l’appariement', () => {
  it('LA LIGNE NE PORTE PLUS SON VIS-A-VIS', () => {
    /*
     * **L'autre epreuve qui compte.** Les deux cotes d'un couple vivent sur
     * la meme ligne : rendre `paire` avec sa reponse reviendrait a rendre
     * l'appariement, quelle que soit la mise en page.
     */
    const servie = etapeServie('MATCH', COUPLES, tirageFige([0.9, 0.2]))
    for (const r of servie.answers) {
      assert.ok(!('paire' in r), 'le vis-a-vis est reste sur la ligne')
    }
  })

  it('la colonne de gauche garde son ordre, la droite est melangee', () => {
    const servie = etapeServie('MATCH', COUPLES, tirageFige([0.99, 0.01]))
    assert.deepEqual(
      servie.answers.map((r) => r.libelle),
      ['Conakry', 'Bamako', 'Dakar'],
      'la colonne de gauche a bouge',
    )
    assert.deepEqual(
      [...(servie.droites ?? [])].sort(),
      ['Guinee', 'Mali', 'Senegal'],
    )
  })

  it('et ce sont des mots, jamais des identifiants', () => {
    // Le client renvoie des mots : `corriger_etape` les compare a `paire`.
    const servie = etapeServie('MATCH', COUPLES, tirageFige([0.5]))
    for (const mot of servie.droites ?? []) {
      assert.equal(typeof mot, 'string')
      assert.ok(!['a', 'b', 'c'].includes(mot))
    }
  })
})

describe('Les deux types qui ne cachent rien de plus', () => {
  it('`QA` et `TF` servent les reponses dans l’ordre de saisie', () => {
    for (const forme of ['QA', 'TF'] as const) {
      const servie = etapeServie(forme, SUITE, tirageFige([0.99, 0.01]))
      assert.deepEqual(
        servie.answers.map((r) => r.id),
        ['a', 'b', 'c', 'd'],
        `${forme} a melange les reponses`,
      )
      assert.equal(servie.droites, undefined)
    }
  })

  it('UN TYPE INCONNU SE RABAT SUR `QA`, ET NON SUR `ORDER`', () => {
    /*
     * Le sens du repli compte. Se tromper vers « liste de reponses » ne
     * divulgue rien ; se tromper vers `ORDER` servirait une liste non
     * melangee, c'est-a-dire la bonne reponse.
     */
    assert.equal(formeDe('ORDRE'), 'QA')
    assert.equal(formeDe(null), 'QA')
    assert.equal(formeDe(''), 'QA')
    assert.equal(formeDe('ORDER'), 'ORDER')
  })
})

describe('Le quiz entier', () => {
  it('garde ses autres champs, et met ses etapes en forme', () => {
    const servi = quizServi(
      {
        id: 'q1',
        title: 'Les capitales',
        kind: 'MATCH',
        subjectId: 'geo',
        steps: [COUPLES],
      },
      tirageFige([0.9, 0.2]),
    )
    assert.equal(servi.title, 'Les capitales')
    assert.equal(servi.subjectId, 'geo')
    assert.equal(servi.steps.length, 1)
    assert.equal(servi.steps[0].droites?.length, 3)
  })

  it('et un quiz sans etape ne casse rien', () => {
    assert.deepEqual(quizServi({ kind: 'ORDER' }).steps, [])
  })
})

describe('La saisie du professeur, refusee en francais', () => {
  it('un vrai ou faux a deux reponses et une seule vraie', () => {
    assert.match(
      refusDeLaSaisie('TF', [
        { libelle: 'Vrai', correcte: true },
        { libelle: 'Faux' },
        { libelle: 'Peut-etre' },
      ]) ?? '',
      /deux réponses/,
    )
    assert.match(
      refusDeLaSaisie('TF', [
        { libelle: 'Vrai', correcte: true },
        { libelle: 'Faux', correcte: true },
      ]) ?? '',
      /laquelle des deux/,
    )
    assert.equal(
      refusDeLaSaisie('TF', [
        { libelle: 'Vrai', correcte: true },
        { libelle: 'Faux' },
      ]),
      null,
    )
  })

  it('un « remettre dans l’ordre » n’a rien a cocher', () => {
    assert.match(
      refusDeLaSaisie('ORDER', [
        { libelle: 'Premier', correcte: true },
        { libelle: 'Deuxieme' },
      ]) ?? '',
      /l’ordre de saisie/,
    )
    assert.equal(
      refusDeLaSaisie('ORDER', [
        { libelle: 'Premier' },
        { libelle: 'Deuxieme' },
      ]),
      null,
    )
  })

  it('UN APPARIEMENT REFUSE DEUX VIS-A-VIS IDENTIQUES', () => {
    /*
     * La correction compare des mots, pas des identifiants — parce que
     * rendre l'identifiant du vis-a-vis donnerait l'appariement. Deux
     * « 1789 » dans la colonne de droite, et l'eleve a raison des deux
     * cotes : la note ne veut plus rien dire.
     */
    assert.match(
      refusDeLaSaisie('MATCH', [
        { libelle: 'Prise de la Bastille', paire: '1789' },
        { libelle: 'Declaration des droits', paire: '1789' },
      ]) ?? '',
      /identiques/,
    )
    assert.match(
      refusDeLaSaisie('MATCH', [
        { libelle: 'Conakry', paire: 'Guinee' },
        { libelle: 'Bamako', paire: '  ' },
      ]) ?? '',
      /vis-a-vis/,
    )
    assert.equal(
      refusDeLaSaisie('MATCH', [
        { libelle: 'Conakry', paire: 'Guinee' },
        { libelle: 'Bamako', paire: 'Mali' },
      ]),
      null,
    )
  })

  it('et un `QA` sans reponse vraie est impassable', () => {
    assert.match(
      refusDeLaSaisie('QA', [{ libelle: 'Un' }, { libelle: 'Deux' }]) ?? '',
      /Cochez au moins une réponse vraie/,
    )
  })

  it('deux reponses au minimum, quel que soit le type', () => {
    for (const forme of ['QA', 'TF', 'ORDER', 'MATCH'] as const) {
      assert.match(
        refusDeLaSaisie(forme, [{ libelle: 'Seule' }]) ?? '',
        /au moins deux/,
        forme,
      )
    }
  })
})
