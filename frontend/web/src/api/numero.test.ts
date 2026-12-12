import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { adresseDuCompte, numeroEnForme, numeroNational } from './numero'

/*
 * Le tableau des formes vient de `shared/identite/numeros.json`, et pas de ce
 * fichier. L'epreuve jumelle du mobile (`test/numero_test.dart`) lit le meme
 * fichier : c'est la seule facon de garantir que les deux formules disent la
 * meme chose. Deux formules qui divergent feraient deux comptes pour une
 * personne, et ce serait invisible jusqu'au jour ou elle change d'appareil.
 */
const TABLE = JSON.parse(
  readFileSync('../../shared/identite/numeros.json', 'utf-8'),
) as {
  _domaine: string
  meme_personne: { national: string; saisies: string[] }
  intouchables: { cas: { saisi: string; national: string }[] }
}

describe('le numero qui identifie un compte', () => {
  it('ramene toutes les facons de taper un numero a la meme adresse', () => {
    const attendue = `${TABLE.meme_personne.national}@${TABLE._domaine}`

    /*
     * `Array.from` et non `[...new Set()]` : etale sur plusieurs lignes, le
     * second rendait `[]` sous vitest — l'epreuve passait en ne verifiant
     * rien. Verifie le 16/10 en la cassant expres.
     */
    const adresses = Array.from(
      new Set(TABLE.meme_personne.saisies.map((s) => adresseDuCompte(s))),
    )

    expect(adresses).toEqual([attendue])
    expect(TABLE.meme_personne.saisies.length).toBeGreaterThan(5)
  })

  /*
   * L'epreuve qui aurait attrape le defaut. On la garde nommee d'apres lui,
   * pour qu'une regression se lise comme le retour de ce bug precis.
   */
  it('ne cree pas un second compte pour un numero colle avec son indicatif', () => {
    expect(adresseDuCompte('+224620000101')).toBe(adresseDuCompte('620000101'))
    expect(adresseDuCompte('0620000101')).toBe(adresseDuCompte('620000101'))
    expect(adresseDuCompte('00224620000101')).toBe(
      adresseDuCompte('620000101'),
    )
  })

  it('garde les neuf chiffres, et rien devant', () => {
    expect(numeroNational('+224 628 11 22 33')).toBe('628112233')
    expect(numeroNational('628112233')).toHaveLength(9)
  })

  it('ne confond pas un indicatif avec le debut d un numero', () => {
    for (const cas of TABLE.intouchables.cas) {
      expect(numeroNational(cas.saisi)).toBe(cas.national)
    }
  })

  it('ne rend pas une adresse valide pour une saisie vide', () => {
    // Le module identifie, il ne valide pas : la saisie vide ressort vide,
    // et c'est au champ de le dire.
    expect(numeroNational('')).toBe('')
    expect(numeroNational('abc')).toBe('')
  })
})

describe('La mise en forme du numero', () => {
  it('coupe en 3 puis 2-2-2', () => {
    expect(numeroEnForme('620000101')).toBe('620 00 01 01')
  })

  it('se forme au fil de la frappe, sans sauter', () => {
    /*
     * Chaque etat intermediaire compte : un champ qui n'affiche rien avant le
     * neuvieme chiffre donne l'impression de ne pas enregistrer, et on
     * recommence.
     */
    const attendus = [
      ['6', '6'],
      ['62', '62'],
      ['620', '620'],
      ['6200', '620 0'],
      ['62000', '620 00'],
      ['620000', '620 00 0'],
      ['6200001', '620 00 01'],
      ['62000010', '620 00 01 0'],
      ['620000101', '620 00 01 01'],
    ] as const
    for (const [saisi, attendu] of attendus) {
      expect(numeroEnForme(saisi), saisi).toBe(attendu)
    }
  })

  it('L HABILLAGE NE CHANGE JAMAIS LE COMPTE TROUVE', () => {
    /*
     * **L'epreuve qui compte.** Deux fonctions touchent au meme numero :
     * l'une l'habille, l'autre decide du compte. Si l'habillage modifiait ce
     * que `numeroNational` trouve, une personne aurait deux comptes selon
     * l'ecran par lequel elle est passee — et ce serait invisible jusqu'au
     * jour ou elle change d'appareil.
     *
     * On le verifie sur les dix formes du fichier partage, qui sont toutes la
     * meme personne.
     */
    for (const saisie of TABLE.meme_personne.saisies) {
      expect(
        numeroNational(numeroEnForme(saisie)),
        `${saisie} habille puis identifie`,
      ).toBe(numeroNational(saisie))
    }
  })

  it('ne tronque pas silencieusement un numero trop long', () => {
    /*
     * Un abonne dont le numero compte dix chiffres doit pouvoir le taper et
     * lire un message de champ. Voir ses frappes disparaitre sans explication
     * le laisserait croire a un clavier casse.
     *
     * La mise en forme s'arrete a neuf, donc le dixieme ne s'affiche pas —
     * mais `numeroNational`, lui, garde tout : c'est a la validation du champ
     * de parler, pas a l'habillage de decider.
     */
    expect(numeroNational('6200001019')).toBe('6200001019')
  })

  it('une saisie vide ressort vide, pas un espace', () => {
    expect(numeroEnForme('')).toBe('')
    expect(numeroEnForme('abc')).toBe('')
  })
})
