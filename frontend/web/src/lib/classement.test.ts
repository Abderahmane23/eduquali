import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  classer,
  estNeuf,
  placesNeuves,
  FENETRE_JOURS,
  PART_NEUFS,
  type Classable,
} from './classement'

/**
 * Le classement des cours video.
 *
 * --- Ce que ces epreuves gardent -----------------------------------------
 *
 * Le classement d'avant : `liste.sort((a, b) => b.sales - a.sales)`. Une
 * ligne, et rien de faux dedans — tant que les vues ne valaient rien.
 *
 * Le lot 6 paie 10 000 GNF pour 1 000 vues. A partir de la, un classement par
 * popularite se nourrit de lui-meme : le premier est vu parce qu'il est
 * premier, donc il reste premier, donc il est paye. Et un cours neuf entre a
 * zero derriere tout le monde, pour toujours.
 *
 * Aucun des deux ne leve. Une liste ordonnee a l'air d'une liste ordonnee.
 */

const LE_JOUR = new Date('2026-10-23T12:00:00Z')

/** Un cours, decrit par ce qui le classe et rien d'autre. */
function cours(
  nom: string,
  attrs: Partial<Classable> & { ageJours?: number } = {},
): Classable & { nom: string } {
  const ageJours = attrs.ageJours ?? 100
  return {
    nom,
    pertinence: attrs.pertinence ?? 0,
    vues: attrs.vues ?? 0,
    ventes: attrs.ventes ?? 0,
    creeLe:
      attrs.creeLe ??
      new Date(LE_JOUR.getTime() - ageJours * 86_400_000).toISOString(),
  }
}

const noms = (liste: readonly { nom: string }[]) => liste.map((c) => c.nom)

describe('Les deux nombres viennent du fichier partage', () => {
  const fixture = JSON.parse(
    readFileSync('../../shared/classement/regles.json', 'utf-8'),
  ) as { fenetreJours: number; partNeufs: number }

  it('la fenetre et la part sont celles du fichier', () => {
    expect(FENETRE_JOURS).toBe(fixture.fenetreJours)
    expect(PART_NEUFS).toBe(fixture.partNeufs)
  })

  it('le mobile applique les memes', () => {
    const mobile = readFileSync(
      '../mobile/lib/domain/usecases/classement.dart',
      'utf-8',
    )
    expect(
      Number(/fenetreJours = (\d+)/.exec(mobile)?.[1]),
      'le site et l’application classeraient le meme catalogue ' +
        'differemment : deux produits pour un seul',
    ).toBe(fixture.fenetreJours)
    expect(Number(/partNeufs = ([0-9.]+)/.exec(mobile)?.[1])).toBe(
      fixture.partNeufs,
    )
  })
})

describe('La pertinence passe avant la popularite', () => {
  it('un cours tres vu mais hors sujet reste derriere', () => {
    /*
     * Le cas concret : une famille suit un enfant de CE1, et le cours le plus
     * vu du catalogue est un cours de terminale. Le lui montrer en tete
     * apprend que l'accueil ne sait pas a qui il parle.
     */
    const liste = classer(
      [
        cours('terminale', { vues: 9000, pertinence: 0 }),
        cours('ce1', { vues: 3, pertinence: 1 }),
      ],
      { parPage: 8, maintenant: LE_JOUR },
    )
    expect(noms(liste)).toEqual(['ce1', 'terminale'])
  })

  it('a pertinence egale, la popularite tranche', () => {
    const liste = classer(
      [
        cours('peu', { vues: 10, pertinence: 1 }),
        cours('beaucoup', { vues: 900, pertinence: 1 }),
      ],
      { parPage: 8, maintenant: LE_JOUR },
    )
    expect(noms(liste)).toEqual(['beaucoup', 'peu'])
  })

  it('a vues egales, les ventes tranchent', () => {
    // Un achat est un jugement plus couteux qu'une vue.
    const liste = classer(
      [
        cours('vu', { vues: 500, ventes: 0 }),
        cours('vendu', { vues: 500, ventes: 4 }),
      ],
      { parPage: 8, maintenant: LE_JOUR },
    )
    expect(noms(liste)).toEqual(['vendu', 'vu'])
  })
})

describe('La fenetre de sept jours', () => {
  it('un cours de six jours est neuf, un de huit ne l’est plus', () => {
    expect(estNeuf(cours('six', { ageJours: 6 }), LE_JOUR)).toBe(true)
    expect(estNeuf(cours('huit', { ageJours: 8 }), LE_JOUR)).toBe(false)
  })

  it('une date dans le futur n’est pas une nouveaute', () => {
    // Une horloge de travers donnerait la premiere page pour toujours.
    expect(estNeuf(cours('demain', { ageJours: -1 }), LE_JOUR)).toBe(false)
  })

  it('deux places sur une page de huit, une seule sur une page de deux', () => {
    expect(placesNeuves(8)).toBe(2)
    expect(placesNeuves(20)).toBe(5)
    // Au moins une : sinon la fenetre est une politesse sans effet.
    expect(placesNeuves(2)).toBe(1)
    expect(placesNeuves(1)).toBe(1)
  })

  it('un cours neuf sans compteurs entre en premiere page', () => {
    /*
     * Sans cette regle, « neuf » finit dernier et n'a aucune facon d'obtenir
     * sa premiere vue : il est a zero derriere des cours qui sont a mille
     * parce qu'ils ont ete montres.
     */
    const liste = classer(
      [
        cours('etabli1', { vues: 5000 }),
        cours('etabli2', { vues: 4000 }),
        cours('etabli3', { vues: 3000 }),
        cours('neuf', { vues: 0, ageJours: 1 }),
      ],
      { parPage: 8, maintenant: LE_JOUR },
    )
    expect(noms(liste)[0]).toBe('neuf')
  })

  it('la fenetre ne donne pas toute la page aux nouveautes', () => {
    // Trois cours neufs, deux places : le troisieme attend son tour comme
    // les autres. La moitie d'une page de nouveautes rendrait la popularite
    // muette.
    const liste = classer(
      [
        cours('etabli', { vues: 5000 }),
        cours('neuf1', { ageJours: 1 }),
        cours('neuf2', { ageJours: 2 }),
        cours('neuf3', { ageJours: 3 }),
      ],
      { parPage: 8, maintenant: LE_JOUR },
    )
    expect(noms(liste)).toEqual(['neuf1', 'neuf2', 'etabli', 'neuf3'])
  })

  it('les places reservees ne se redistribuent pas a chaque pertinence', () => {
    /*
     * Un accueil de vingt cours sur quatre niveaux de pertinence aurait
     * autrement huit nouveautes dispersees dans la liste, et la pertinence
     * ne se lirait plus.
     */
    const liste = classer(
      [
        cours('pertinent-etabli', { pertinence: 2, vues: 900 }),
        cours('pertinent-neuf', { pertinence: 2, ageJours: 1 }),
        cours('autre-etabli', { pertinence: 1, vues: 900 }),
        cours('autre-neuf', { pertinence: 1, ageJours: 1 }),
      ],
      { parPage: 4, maintenant: LE_JOUR },
    )
    expect(noms(liste)).toEqual([
      'pertinent-neuf',
      'pertinent-etabli',
      'autre-etabli',
      'autre-neuf',
    ])
  })
})

describe('Ce que le classement ne fait pas', () => {
  it('il ne coupe pas la liste', () => {
    // `parPage` dit sur combien de places la part reservee se calcule. Ce
    // que l'ecran montre, c'est l'ecran qui le tranche.
    const liste = classer(
      Array.from({ length: 30 }, (_, i) => cours(`c$i`, { vues: i })),
      { parPage: 8, maintenant: LE_JOUR },
    )
    expect(liste).toHaveLength(30)
  })

  it('une liste vide reste vide', () => {
    expect(classer([], { parPage: 8, maintenant: LE_JOUR })).toEqual([])
  })
})
