import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Pas de sous-texte écrit à la main sous une fonctionnalité.
 *
 * --- Ce que cette règle dit, et ce qu'elle ne dit pas -------------------
 *
 * Demande du 15/11 : « delete all the descriptive subtexts », avec son
 * exemple — `sub="Il se vend sans toi, autant de fois qu'on l'achète"`.
 *
 * La coupure n'est pas « plus aucun `sub` ». Une date d'ouverture, un prix,
 * un nombre d'étapes, la bonne réponse d'une question : ce sont des données,
 * et les retirer enlèverait de l'information à l'écran. Ce qui part, c'est la
 * phrase qui explique ou qui vante — et une phrase pareille est **toujours
 * écrite à la main**, donc c'est un littéral.
 *
 * D'où la règle, qui est mécanique et sans jugement à porter :
 *
 *   * `sub="une phrase"` — interdit. Rien ne s'écrit à la main là.
 *   * `sub={expression}` — permis. La valeur vient de la donnée.
 *
 * Dix sous-textes sont partis sous cette règle : six au tableau de bord
 * (« Il se vend sans toi… », « Tu fixes ton tarif… », « Plan, exercices et
 * corrigés… »), la phrase de l'essai et celle de la mise en ligne d'un quiz,
 * la description de chaque type de quiz, et l'argument collé au taux de
 * complétion du dossier — dont le pourcentage, lui, est resté.
 *
 * --- La limite de ce contrôle, dite plutôt que cachée ------------------
 *
 * Il attrape la forme littérale, qui est celle que prend la prose quand on
 * l'ajoute sans y penser. Il n'attrape pas une phrase glissée dans une
 * accolade — `sub={publie ? 'Il est déjà en ligne.' : '…'}` serait passé.
 * Distinguer cela d'un `sub={'—'}` demanderait de juger la longueur d'une
 * chaîne, et un seuil mal placé signalerait « Commencé, aucune étape
 * enregistrée », qui est un état et non une description.
 *
 * Un contrôle qui attrape une forme et le dit vaut mieux qu'un contrôle qui
 * devine et se trompe : c'est la leçon des quatre faux positifs de
 * `check-migrations`.
 */
const DOSSIERS = ['src/screens', 'src/components', 'src/onboarding']

/**
 * Le code sans ses commentaires.
 *
 * Indispensable, et appris cinq fois : ce dépôt **cite** dans ses
 * commentaires ce qu’il retire du code. Le commentaire qui explique quelle
 * phrase est partie contient cette phrase, et un contrôle qui lit le
 * fichier brut la retrouve — puis se déclare en échec, ou pire, se déclare
 * satisfait.
 *
 * `min-height`, `form-col`, `classes-definies`, `navigation`, et celui-ci.
 */
const sansCommentaires = (code: string) =>
  code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<!:)\/\/.*$/gm, '')

/** Chaque fichier d'écran, avec son nom. */
const sources = (): { nom: string; code: string }[] => {
  const lus: { nom: string; code: string }[] = []
  for (const dossier of DOSSIERS) {
    for (const fichier of readdirSync(dossier)) {
      if (!fichier.endsWith('.tsx') || fichier.includes('.test.')) continue
      lus.push({
        nom: `${dossier}/${fichier}`,
        code: sansCommentaires(
          readFileSync(`${dossier}/${fichier}`, 'utf-8'),
        ),
      })
    }
  }
  return lus
}

describe('les sous-textes', () => {
  it('ne sont jamais écrits à la main', () => {
    const fautifs: string[] = []
    for (const { nom, code } of sources()) {
      for (const m of code.matchAll(/\bsub="([^"]*)"/g)) {
        fautifs.push(`${nom} : sub="${m[1]}"`)
      }
    }

    expect(
      fautifs,
      'un sous-texte écrit à la main est une phrase qui explique ou qui '
        + 'vante. Si c’est une donnée, elle se calcule : sub={…}',
    ).toEqual([])
  })

  it('mais ceux qui portent une donnée sont restés', () => {
    /*
     * Le contrôle inverse, et il compte autant.
     *
     * Une relecture trop zélée qui supprimerait **tous** les `sub` enlèverait
     * la date d'ouverture d'un concours, le prix d'un abonnement, le nombre
     * de questions d'un quiz et la bonne réponse d'une étape. L'écran
     * paraîtrait plus propre et dirait moins.
     */
     const calcules = sources().reduce(
      (total, { code }) => total + [...code.matchAll(/\bsub=\{/g)].length,
      0,
    )
    expect(
      calcules,
      'les sous-textes calculés ont disparu avec les autres : l’écran a perdu '
        + 'des données, pas de la prose',
    ).toBeGreaterThanOrEqual(10)
  })

  it('et le taux de complétion du dossier est resté un chiffre', () => {
    /*
     * Le seul cas mixte : « Profil complété à 60 % — les pièces vérifiées
     * font la différence ». Le pourcentage est une donnée, la suite est un
     * argument. Couper la phrase et garder le chiffre était le but ; garder
     * les deux, ou jeter les deux, serait manquer la demande.
     */
    const bord = sansCommentaires(
      readFileSync('src/screens/Dashboard.tsx', 'utf-8'),
    )
    expect(bord).toContain('Profil complété à ${fiche.data.completionRate} %')
    expect(
      bord.includes('les pièces vérifiées font la différence'),
      'l’argument est revenu derrière le pourcentage',
    ).toBe(false)
  })
})
