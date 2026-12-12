import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  PRIX_COURS_VIDEO,
  PRIX_SEANCE_DIRECT,
  prixHorsBornes,
} from './prix'

/**
 * A5 — les bornes d'un prix, et les cinq endroits qui les écrivaient.
 *
 * Trois des cinq étaient faux. Ce fichier n'existe que pour qu'une sixième
 * divergence ne puisse pas s'installer en silence.
 */
const PARTAGE = JSON.parse(
  readFileSync(
    new URL('../../../../shared/formules/formules.json', import.meta.url),
    'utf8',
  ),
) as {
  prix: {
    coursVideo: { minGnf: number; maxGnf: number }
    seanceEnDirect: { minGnf: number; maxGnf: number }
  }
}

describe('Le fichier partagé et le site disent la même chose', () => {
  it('LES BORNES SONT CELLES DU FICHIER PARTAGÉ', () => {
    expect({
      minGnf: PRIX_COURS_VIDEO.minGnf,
      maxGnf: PRIX_COURS_VIDEO.maxGnf,
    }).toEqual(PARTAGE.prix.coursVideo)
    expect({
      minGnf: PRIX_SEANCE_DIRECT.minGnf,
      maxGnf: PRIX_SEANCE_DIRECT.maxGnf,
    }).toEqual(PARTAGE.prix.seanceEnDirect)
  })

  it('et seule la vidéo peut valoir zéro', () => {
    /*
     * Un cours offert fait venir du monde sur les suivants. Une séance en
     * direct coûte une salle de visioconférence à chaque fois, et quinze
     * places offertes se remplissent sans que personne vienne.
     */
    expect(PRIX_COURS_VIDEO.minGnf).toBe(0)
    expect(PRIX_SEANCE_DIRECT.minGnf).toBeGreaterThan(0)
  })
})

describe('Ce qui cloche avec un prix', () => {
  it('un cours offert passe, une séance offerte non', () => {
    expect(prixHorsBornes(0, PRIX_COURS_VIDEO)).toBeNull()
    expect(prixHorsBornes(0, PRIX_SEANCE_DIRECT)).not.toBeNull()
  })

  it('LA PHRASE NOMME LA BORNE FRANCHIE, AVEC SON MONTANT', () => {
    /*
     * « Prix invalide » oblige à deviner laquelle des deux bornes, et à
     * retaper au hasard. C'est la différence entre un refus qu'on corrige et
     * un refus qu'on contourne en baissant le prix jusqu'à ce que ça passe.
     */
    const trop = prixHorsBornes(5_000_000, PRIX_COURS_VIDEO)
    expect(trop).toContain('maximum')
    expect(trop).toContain('2')

    const peu = prixHorsBornes(500, PRIX_SEANCE_DIRECT)
    expect(peu).toContain('minimum')
    expect(peu).toContain('1')
  })

  it('un négatif est refusé sans parler de minimum', () => {
    // « Le prix minimum est de 0 GNF » ne veut rien dire.
    expect(prixHorsBornes(-1, PRIX_COURS_VIDEO)).toBe(
      'Le prix ne peut pas être négatif.',
    )
  })

  it('et un prix à virgule aussi', () => {
    // Le franc guinéen n'a pas de centime, et le serveur attend un entier.
    expect(prixHorsBornes(1500.5, PRIX_COURS_VIDEO)).toContain('entier')
    expect(prixHorsBornes(Number.NaN, PRIX_COURS_VIDEO)).not.toBeNull()
  })

  it('les bornes elles-mêmes passent', () => {
    // Un maximum qu'on ne peut pas atteindre est un maximum mal nommé.
    expect(prixHorsBornes(PRIX_COURS_VIDEO.maxGnf, PRIX_COURS_VIDEO)).toBeNull()
    expect(
      prixHorsBornes(PRIX_SEANCE_DIRECT.minGnf, PRIX_SEANCE_DIRECT),
    ).toBeNull()
    expect(
      prixHorsBornes(PRIX_SEANCE_DIRECT.maxGnf, PRIX_SEANCE_DIRECT),
    ).toBeNull()
  })
})
