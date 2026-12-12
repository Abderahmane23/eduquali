import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { cumul, moyenneSur20, type NoteChiffree } from './moyenne.ts'

/**
 * La moyenne d'un élève.
 *
 * Chaque épreuve de ce fichier est construite pour **séparer les deux
 * formules**. Avec des barèmes égaux elles rendent le même nombre, et une
 * épreuve écrite sans y penser serait verte quelle que soit celle qui est
 * écrite — le genre de garde qui ne garde rien.
 */
describe('La moyenne sur vingt', () => {
  it('est le rapport des sommes, et non la moyenne des rapports', () => {
    /*
     * **Le cas qui sépare.** 18/20 et 1/5.
     *
     *   rapport des sommes   : 19/25 = 0,76 → 15,20/20
     *   moyenne des rapports : (0,90 + 0,20)/2 = 0,55 → 11,00/20
     *
     * Quatre points d'écart, au détriment de l'élève. Et la seconde est la
     * plus facile à écrire par mégarde : `notes.reduce((a, n) => a + n.score
     * / n.maxScore, 0) / notes.length` se lit comme une moyenne.
     */
    const notes: NoteChiffree[] = [
      { score: 18, maxScore: 20 },
      { score: 1, maxScore: 5 },
    ]

    assert.equal(moyenneSur20(notes), 15.2)
    assert.notEqual(
      moyenneSur20(notes),
      11,
      'c’est la moyenne des rapports qui est écrite : un élève qui réussit '
        + 'son devoir et rate une interrogation perd quatre points',
    )
  })

  it('pondère par le barème, et le gros devoir pèse plus', () => {
    // 20/40 et 10/10 : la moitié d'un gros devoir, et un petit tout juste.
    //   rapport des sommes   : 30/50 = 12,00/20
    //   moyenne des rapports : (0,50 + 1,00)/2 = 15,00/20
    assert.equal(
      moyenneSur20([
        { score: 20, maxScore: 40 },
        { score: 10, maxScore: 10 },
      ]),
      12,
    )
  })

  it('rend null sans aucune note, et jamais zéro', () => {
    /*
     * « 0/20 » dirait qu'un enfant a tout raté alors qu'il n'a rien rendu.
     * C'est la même règle que les revenus d'un professeur et que le catalogue
     * : un vide et un échec ne se confondent pas.
     */
    assert.equal(moyenneSur20([]), null)
  })

  it('et un zéro véritable reste un zéro', () => {
    // Celui-là a rendu, et il a eu zéro. Le distinguer du précédent est tout
    // l'intérêt de `null`.
    assert.equal(moyenneSur20([{ score: 0, maxScore: 20 }]), 0)
  })

  it('ignore un barème nul plutôt que de diviser par zéro', () => {
    // Impossible par la contrainte de la base (`max_score between 1 and 100`),
    // mais une réponse mal formée ou une ancienne ligne y mènerait — et le
    // résultat serait `Infinity`, qui s'affiche « ∞/20 ».
    assert.equal(moyenneSur20([{ score: 5, maxScore: 0 }]), null)
    assert.equal(
      moyenneSur20([
        { score: 5, maxScore: 0 },
        { score: 10, maxScore: 20 },
      ]),
      10,
    )
  })

  it('s’arrête au centième, comme un bulletin', () => {
    // 1/3 sur 20 = 6,666… → 6,67. Pas 6,6666666666666.
    assert.equal(moyenneSur20([{ score: 1, maxScore: 3 }]), 6.67)
  })

  it('rend le détail du calcul, pour qu’un écran puisse l’expliquer', () => {
    /*
     * Une moyenne qu'on ne peut pas vérifier est une moyenne qu'on conteste.
     * L'écran affiche « 15,20 — 19 points sur 25 », et la famille recompte.
     */
    assert.deepEqual(
      cumul([
        { score: 18, maxScore: 20 },
        { score: 1, maxScore: 5 },
      ]),
      { earned: 19, outOf: 25 },
    )
  })

  it('et la route emploie bien ce module', async () => {
    /*
     * Sans cette épreuve, le module pourrait être parfait et la route garder
     * son propre calcul. C'est arrivé ailleurs dans ce dépôt : un helper
     * écrit, testé, et jamais appelé.
     */
    const { readFileSync } = await import('node:fs')
    const code = readFileSync('api/[[...route]].ts', 'utf8')

    assert.match(
      code,
      /from '\.\/_lib\/moyenne/,
      'la route n’importe pas le module de la moyenne',
    )
    assert.match(
      code,
      /moyenneSur20\(/,
      'la route n’appelle pas `moyenneSur20` : elle refait le calcul, et '
        + 'rien ne dit laquelle des deux formules elle a prise',
    )
  })
})
