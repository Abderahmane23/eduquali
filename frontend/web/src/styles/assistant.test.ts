import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * L'apparence de l'assistant, refondue le 28/10.
 *
 * Trois demandes : **plus de bordures, plein écran, texte plus petit.**
 *
 * --- Pourquoi une épreuve, pour une question d'apparence ----------------
 *
 * Parce que le défaut qu'elle garde est invisible dans les deux sens.
 *
 * `.chat__room`, `.chat__thread` et `.compose` sont **partagées** entre
 * l'assistant et la messagerie entre personnes. Les deux écrans n'ont pas le
 * même besoin : la messagerie a un voisin — la liste des groupes — dont il
 * faut bien la séparer, l'assistant occupe tout l'écran et n'a rien à
 * délimiter.
 *
 * Retirer le cadre sans le porter par `.assistant` effacerait donc la
 * séparation de la messagerie, et personne ne s'en apercevrait ici. À
 * l'inverse, quelqu'un qui plus tard « range » en remettant une bordure sur
 * `.chat__room` sans voir la surcharge la remettrait sur l'assistant.
 *
 * Ce fichier tient les deux bouts : ce que l'assistant retire, et ce que la
 * messagerie garde.
 */

const app = readFileSync('src/styles/app.css', 'utf-8')
const ecran = readFileSync('src/screens/Assistant.tsx', 'utf-8')

/**
 * La feuille sans ses commentaires.
 *
 * La leçon est déjà écrite dans `layout.test.ts`, et elle a été payée deux
 * fois dans ce dépôt : un garde qui lit la prose autour du code trouve ce
 * qu'il cherche dans la phrase qui explique *pourquoi on l'a retiré*.
 */
const regles = app.replace(/\/\*[\s\S]*?\*\//g, '')

/** Le corps d'une règle, par son sélecteur exact, ancré en début de ligne. */
function regle(selecteur: string): string {
  const motif = new RegExp(
    `^[ ]*${selecteur.replace(/[.]/g, '[.]').replace(/ /g, '[ ]')}[ ][{]`,
    'm',
  )
  const trouve = motif.exec(regles)
  expect(trouve, `${selecteur} introuvable`).not.toBeNull()
  const i = trouve!.index
  return regles.slice(i, regles.indexOf('}', i))
}

describe('l’assistant n’a plus de cadre', () => {
  it('LA SALLE DE L’ASSISTANT N’A NI TRAIT, NI COIN, NI FOND', () => {
    /*
     * Les trois ensemble, et pas seulement le trait : un fond `feuille` sans
     * bordure reste une carte posée sur la page — on voit le rectangle
     * quand même, parce que `papier` et `feuille` ne sont pas la même
     * couleur.
     */
    const bloc = regle('.assistant .chat__room')
    expect(bloc).toMatch(/border:\s*0/)
    expect(bloc).toMatch(/border-radius:\s*0/)
    expect(bloc).toMatch(/background:\s*transparent/)
  })

  it('mais LA MESSAGERIE GARDE LE SIEN', () => {
    /*
     * **L'autre moitié du garde.** `.chat__room` sert aussi la messagerie
     * entre personnes, où le fil est posé à côté de la liste des groupes.
     * Sans bordure, les deux panneaux se confondent — et ce défaut-là ne se
     * verrait pas depuis l'assistant.
     */
    const bloc = regle('.chat__room')
    expect(bloc).toContain('border: var(--trait-fin) solid var(--ligne)')
    expect(bloc).toContain('background: var(--feuille)')
  })

  it('la saisie perd son trait, et le champ garde le sien', () => {
    /*
     * Le trait au-dessus de la saisie séparait deux choses que la position
     * sépare déjà. Le contour du **champ**, lui, reste : un `textarea` sans
     * bord ne se voit pas, et c'est le seul endroit de l'écran où il faut
     * comprendre « on tape ici » avant d'avoir essayé.
     */
    expect(regle('.assistant .compose')).toMatch(/border-top:\s*0/)

    const champ = regle('.compose__champ')
    expect(
      champ,
      'un champ de saisie sans bord ne se voit pas : ce n’est pas une '
        + 'bordure de décoration',
    ).toContain('border: var(--trait-fin) solid var(--ligne)')
  })
})

describe('l’assistant prend l’écran, sans perdre sa colonne de lecture', () => {
  it('la colonne et les marges de `.screen` sautent', () => {
    const bloc = regle('.assistant')
    expect(bloc).toMatch(/max-width:\s*none/)
    expect(bloc).toMatch(/padding:\s*0/)
    expect(bloc).toContain('100dvh')
  })

  it('MAIS LE TEXTE RESTE DANS UNE COLONNE DE 720 POINTS', () => {
    /*
     * **L'épreuve qui empêche « plein écran » de devenir illisible.**
     *
     * Sur un ordinateur, un fil qui traverse la fenêtre donne des lignes de
     * quatre-vingt-dix signes : on perd le début de la ligne suivante, et
     * dix lignes d'affilée deviennent pénibles.
     *
     * Le remplissage centre le contenu sans conteneur : la zone qui défile
     * reste pleine largeur — c'est elle qui porte la barre de défilement, et
     * une barre au milieu de l'écran se remarque — tandis que les tours
     * s'alignent sur `--col-narrow`.
     */
    /*
     * Le sélecteur est groupé sur trois lignes — le fil, la saisie et le
     * bandeau partagent ce remplissage — donc `regle()` ne sait pas le lire :
     * elle ancre « sélecteur, espace, accolade » sur une seule ligne. On
     * lit le bloc par sa dernière ligne de sélecteur.
     */
    const depart = regles.indexOf('.assistant > .banner {')
    expect(depart, 'le remplissage centré a disparu').toBeGreaterThan(-1)

    const groupe = regles.slice(
      regles.lastIndexOf('.assistant .chat__thread', depart),
      regles.indexOf('}', depart),
    )
    expect(groupe).toContain('--largeur-lecture')
    expect(groupe).toContain('--gouttiere')
  })
})

describe('le texte, et le mobilier autour', () => {
  it('LE TEXTE DES TOURS N’EST PAS RAPETISSÉ', () => {
    /*
     * La demande disait « texte plus petit ». Ce qui a été réduit, c'est le
     * **mobilier** — les avatars, les étiquettes, l'aide sous le champ.
     *
     * Le texte de la conversation reste à 16 px, et ce n'est pas un oubli :
     * `charte.test.ts` l'interdit plus bas, parce qu'on lit ici sur un
     * téléphone modeste, souvent en plein soleil, et souvent par quelqu'un
     * qui lit peu. Cette épreuve existe pour que le jour où on voudra passer
     * outre, on tombe sur la raison avant sur la règle.
     */
    expect(
      regles,
      'le texte de la conversation descendrait sous 16 px',
    ).not.toMatch(/\.assistant[^{]*\.tour__texte[^}]*font-size/)
  })

  it('les avatars sont partis du balisage', () => {
    // Deux carrés de 28 points par tour, soit vingt petits objets dans un
    // fil de dix tours, autour de la seule chose qu'on vient lire.
    expect(ecran).not.toContain('tour__qui')
  })

  it('mais LE NOM RESTE POUR LES LECTEURS D’ÉCRAN', () => {
    /*
     * **Ce qui aurait été perdu en retirant l'étiquette.** L'alignement et
     * le fond disent qui parle à l'œil ; ils ne s'entendent pas. Sans le
     * nom, un fil se lit à voix haute comme un seul texte continu où la
     * question et la réponse se confondent.
     */
    const noms = ecran.match(/className="tour__nom[^"]*"/g) ?? []
    expect(noms.length, 'le nom du locuteur a disparu du balisage').toBe(2)
    for (const nom of noms) {
      expect(nom, 'le nom doit rester lisible par un lecteur d’écran').toContain(
        'sr-only',
      )
    }
  })
})
