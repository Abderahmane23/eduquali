import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Le questionnaire ne se présente qu'une fois, à la création du compte.
 *
 * --- Ce que ce fichier tenait avant, et pourquoi il a changé -------------
 *
 * Il tenait un **barrage** : tant que `essentielRepondu` valait faux, toute
 * navigation renvoyait à `/profil/essentiel`. Demande du 08/12, retirée le
 * 12/12 par le propriétaire — « le formulaire d'onboarding bloque tout, il
 * ne devrait se présenter qu'une seule fois et lors de la création de
 * compte, jamais après ».
 *
 * Le barrage faisait exactement ce qu'il promettait, et c'était le problème.
 * `essentielRepondu` est déduit de ce qui existe — les matières d'un
 * professeur, la classe d'un élève — et non lu dans un drapeau. Pour tous
 * les comptes créés **avant** que ces écrans existent, il valait donc faux
 * et le resterait : à chaque connexion, le questionnaire.
 *
 * Et le pop-up n'en sortait pas. Son « Plus tard » navigue vers l'accueil ;
 * le barrage le reprenait au vol et le renvoyait au questionnaire. Les deux
 * sorties menaient au même endroit.
 *
 * --- Ce que ce fichier tient maintenant ---------------------------------
 *
 * Que la porte reste ouverte. Un barrage qui revient par mégarde — un
 * `Navigate` ajouté dans `Guard`, une condition sur `essentielRepondu` —
 * enfermerait de nouveau tout le monde, et ne lèverait rien : l'application
 * marcherait, elle ne mènerait simplement nulle part.
 */
const sansCommentaires = (chemin: string) =>
  readFileSync(chemin, 'utf-8')
    /*
     * Sinon ces épreuves seraient rouges en lisant la justification du
     * retrait : les commentaires de `Guard` nomment `essentielRepondu` et
     * `/profil/essentiel` pour expliquer ce qui a été enlevé.
     */
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '')

const app = sansCommentaires('src/App.tsx')

/** Le corps de `Guard`, sans le reste du fichier. */
function corpsDuGarde(): string {
  const debut = app.indexOf('function Guard(')
  expect(debut, 'Guard a disparu de App.tsx').toBeGreaterThan(-1)
  const suite = app.indexOf('\nfunction ', debut + 1)
  return app.slice(debut, suite === -1 ? undefined : suite)
}

describe('LE QUESTIONNAIRE NE BARRE PLUS LA ROUTE', () => {
  it('Guard ne renvoie nulle part à cause de l’essentiel', () => {
    /*
     * La seule redirection qui reste est celle de la session absente : sans
     * compte, on va se connecter. C'est une porte, pas un barrage — elle
     * s'ouvre en se connectant.
     */
    const garde = corpsDuGarde()
    expect(garde).not.toContain('/profil/essentiel')
    expect(garde).toContain('/connexion')
  })

  it('ET IL NE JUGE PLUS SUR `essentielRepondu`', () => {
    /*
     * Le champ existe toujours — le pop-up s'en sert pour compter ce qui
     * reste — mais plus pour décider où quelqu'un a le droit d'aller.
     */
    expect(corpsDuGarde()).not.toContain('essentielRepondu')
  })

  it('et la liste des exceptions a disparu avec lui', () => {
    // Une liste de portes sans barrage est un reste qu'on finit par
    // recâbler sans s'en apercevoir.
    expect(app).not.toContain('PASSE_LE_BARRAGE')
  })
})

describe('MAIS IL SE PRÉSENTE ENCORE À LA CRÉATION', () => {
  it('l’inscription mène aux écrans essentiels', () => {
    /*
     * C'est l'autre bord, et il compte autant. Sans ces écrans à
     * l'inscription, un professeur s'inscrit sans aucune matière : il est
     * visible, introuvable dans toute recherche, et son onglet d'offres
     * reste vide. Trois pannes, aucune erreur.
     */
    expect(app).toContain("'/profil/essentiel'")
    expect(app).toContain("'/profil/compte-pret'")
  })

  it('ET IL RESTE ATTEIGNABLE VOLONTAIREMENT', () => {
    /*
     * C'est ce qui remplace le barrage : on peut y revenir, on n'y est plus
     * ramené. La route doit donc exister, sinon « Compléter mon profil »
     * mène à une page blanche.
     */
    expect(app).toContain("path=\"/profil/completer\"")
  })
})

describe('LA SORTIE DU POP-UP MÈNE AILLEURS QU’AU QUESTIONNAIRE', () => {
  it('« Plus tard » va à l’accueil', () => {
    /*
     * Le bouton naviguait déjà là ; c'est le barrage qui le reprenait au
     * vol. Il est parti, mais la ligne doit rester juste — « Plus tard » qui
     * mène au questionnaire est la boucle qu'on vient de casser.
     */
    const popup = app.slice(app.indexOf('function ComptePretRoute('))
    expect(popup).toContain('onPlusTard={() => navigate(accueil')
    expect(popup.slice(0, popup.indexOf('onCompleter'))).not.toContain(
      'essentiel',
    )
  })
})
