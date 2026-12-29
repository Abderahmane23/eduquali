import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  POIDS_MAXIMAL,
  TAILLE_DUNE_PARTIE,
  avancement,
  bornesDeLaPartie,
  nombreDeParties,
  tempsRestant,
} from './envoi'

/**
 * A2 — l'envoi en parties, et les trois endroits qui le découpent.
 *
 * Le serveur signe une plage, le site en envoie une autre, R2 recolle. Chaque
 * étape répond « réussi » et le fichier est troué : la vidéo se lit jusqu'au
 * premier saut, et personne ne sait pourquoi.
 *
 * C'est la seule classe d'erreurs que ce fichier protège, et elle ne se voit
 * autrement qu'en regardant la vidéo jusqu'au bout.
 */

const serveur = readFileSync(
  new URL('../../../../backend/api/_lib/envoi.ts', import.meta.url),
  'utf8',
)
const telephone = readFileSync(
  new URL(
    '../../../mobile/lib/domain/usecases/envoi_reprenable.dart',
    import.meta.url,
  ),
  'utf8',
)

describe('Les trois découpages sont le même', () => {
  it('LA TAILLE D’UNE PARTIE EST LA MÊME PARTOUT', () => {
    expect(serveur).toContain('TAILLE_DUNE_PARTIE = 5 * 1024 * 1024')
    expect(telephone).toContain('tailleDUnePartie = 5 * 1024 * 1024')
    expect(TAILLE_DUNE_PARTIE).toBe(5 * 1024 * 1024)
  })

  it('et le poids maximal aussi', () => {
    expect(serveur).toContain('POIDS_MAXIMAL = 600 * 1000 * 1000')
    expect(POIDS_MAXIMAL).toBe(600 * 1000 * 1000)
  })
})

describe('Le découpage', () => {
  it('un fichier plus petit qu’une partie en fait une seule', () => {
    expect(nombreDeParties(0)).toBe(1)
    expect(nombreDeParties(1)).toBe(1)
    expect(nombreDeParties(TAILLE_DUNE_PARTIE)).toBe(1)
  })

  it('et un fichier de 300 Mo en fait soixante', () => {
    expect(nombreDeParties(TAILLE_DUNE_PARTIE * 60)).toBe(60)
    expect(nombreDeParties(TAILLE_DUNE_PARTIE * 60 + 1)).toBe(61)
  })

  it('LA DERNIÈRE PARTIE S’ARRÊTE AU FICHIER, PAS AU MULTIPLE', () => {
    /*
     * `File.slice(debut, fin)` prend ces bornes telles quelles. Une fin posée
     * sur le multiple rendrait un morceau plus court que déclaré : R2
     * refuserait la confirmation, après l'envoi.
     */
    const taille = TAILLE_DUNE_PARTIE + 10
    expect(bornesDeLaPartie(2, taille)).toEqual({
      debut: TAILLE_DUNE_PARTIE,
      fin: taille,
    })
  })

  it('et les parties se suivent sans trou ni recouvrement', () => {
    const taille = TAILLE_DUNE_PARTIE * 3 + 777
    let attendu = 0
    for (let n = 1; n <= nombreDeParties(taille); n++) {
      const { debut, fin } = bornesDeLaPartie(n, taille)
      expect(debut, `la partie ${n} ne suit pas la précédente`).toBe(attendu)
      expect(fin).toBeGreaterThan(debut)
      attendu = fin
    }
    // Tout le fichier est couvert : un octet oublié est un octet manquant
    // dans la vidéo recollée.
    expect(attendu).toBe(taille)
  })
})

describe('L’avancement', () => {
  it('se compte en parties confirmées', () => {
    expect(avancement(0, 4)).toBe(0)
    expect(avancement(2, 4)).toBe(0.5)
    expect(avancement(4, 4)).toBe(1)
  })

  it('et ne dépasse jamais 1', () => {
    // Une reprise peut confirmer une partie déjà comptée. Une barre à 120 %
    // se lit comme une panne.
    expect(avancement(5, 4)).toBe(1)
    expect(avancement(1, 0)).toBe(0)
  })
})

describe('le temps restant de l’envoi (29/12)', () => {
  it('se tait au début, puis suit le débit mesuré', () => {
    expect(tempsRestant(0, 3, 60_000)).toBeNull()
    expect(tempsRestant(0, 20, 5_000)).toBeNull()
    // 25 % en 2 min : il en reste 6.
    expect(tempsRestant(0, 25, 120_000)).toBe('environ 6 min')
    expect(tempsRestant(0, 90, 120_000)).toBe('moins d’une minute')
    // 10 % en 10 min : 1 h 30 restantes.
    expect(tempsRestant(0, 10, 600_000)).toBe('environ 1 h 30')
    expect(tempsRestant(0, 100, 600_000)).toBeNull()
  })
})
