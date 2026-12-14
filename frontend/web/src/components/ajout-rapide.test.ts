import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ACTIONS_PAR_ROLE } from './AjoutRapide'

/**
 * Le bouton (+) du tableau de bord.
 *
 * Demande du propriétaire du 07/12 : « bouton d'ajout (+) sur l'écran
 * principal du dashboard ».
 *
 * --- Les trois façons de se tromper ici --------------------------------
 *
 *   1. une action qui mène à une route inexistante. Elle s'affiche très
 *      bien, et c'est au clic qu'on tombe sur « Page introuvable » ;
 *   2. un (+) posé sur un tableau où il n'y a rien à créer — un bouton
 *      décoratif, que la charte refuse ;
 *   3. un menu qui diverge de celui du téléphone.
 */
const app = readFileSync('src/App.tsx', 'utf-8')

describe('chaque action mène quelque part', () => {
  it('LA ROUTE DE CHAQUE ACTION EXISTE', () => {
    /*
     * L'épreuve qui compte. Un `<Link to="/cours/nouveau">` vers une route
     * absente se rend sans erreur : rien ne lève, le bouton s'affiche, et
     * c'est au clic qu'on arrive sur « Page introuvable ».
     *
     * On lit les chemins déclarés dans le routeur plutôt que de les énumérer
     * ici : une liste écrite deux fois finit par ne plus se ressembler, et
     * c'est justement le défaut que ce test surveille.
     */
    const routes = new Set(
      [...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]),
    )

    const introuvables: string[] = []
    for (const [role, actions] of Object.entries(ACTIONS_PAR_ROLE)) {
      for (const action of actions ?? []) {
        if (!routes.has(action.to)) {
          introuvables.push(`${role} → ${action.to} (${action.label})`)
        }
      }
    }

    expect(
      introuvables,
      'une action du menu (+) mène à une route qui n’existe pas : le bouton '
        + 's’affiche, et c’est au clic qu’on tombe sur « Page introuvable »',
    ).toEqual([])
  })
})

describe('qui a un bouton, et qui n’en a pas', () => {
  it('UN ÉLÈVE N’EN A PAS, ET C’EST UN CHOIX', () => {
    /*
     * Il ne crée rien : il achète des cours, réserve des places, passe des
     * quiz. Un (+) sur son tableau serait un bouton décoratif, et la charte
     * les refuse — « jamais d'élément décoratif ».
     *
     * Écrit comme une épreuve et non comme une absence : sans elle,
     * quelqu'un ajouterait un jour trois entrées au hasard pour « remplir »
     * son tableau.
     */
    expect(
      ACTIONS_PAR_ROLE.STUDENT,
      'un élève s’est vu donner un bouton d’ajout : que crée-t-il ?',
    ).toBeUndefined()
  })

  it('un compte d’exploitation non plus', () => {
    // Il traite des files qu'il n'alimente pas.
    expect(ACTIONS_PAR_ROLE.ADMIN).toBeUndefined()
  })

  it('le professeur crée trois choses, l’école trois', () => {
    expect(ACTIONS_PAR_ROLE.TEACHER).toHaveLength(3)
    expect(ACTIONS_PAR_ROLE.INSTITUTION).toHaveLength(3)
  })

  it('LE LIBELLÉ ET LA DESTINATION PARLENT DE LA MÊME CHOSE', () => {
    /*
     * « Une offre d'emploi » menait à `/recruter`, qui inscrit un
     * professeur. On touchait « offre », on arrivait sur un formulaire de
     * compte, et rien ne disait qu'on s'était trompé de porte.
     */
    const vers = Object.fromEntries(
      (ACTIONS_PAR_ROLE.INSTITUTION ?? []).map((a) => [a.label, a.to]),
    )
    expect(vers['Une offre d’emploi']).toBe('/offres')
    expect(vers['Une classe']).toBe('/configuration')
    expect(vers['Un professeur']).toBe('/recruter')
  })

  it('et le composant ne rend rien quand il n’y a rien à créer', () => {
    /*
     * `null`, et non un bouton grisé. Un bouton désactivé promet une action
     * qui arrivera ; celle-ci n'arrivera pas.
     */
    const source = readFileSync('src/components/AjoutRapide.tsx', 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    expect(source).toContain('if (!actions || actions.length === 0) return null')
    expect(
      source.includes('disabled'),
      'un bouton grisé promet une action qui n’arrivera pas',
    ).toBe(false)
  })
})

describe('ce que chaque entrée dit', () => {
  it('un libellé, et ce que l’action produit', () => {
    /*
     * « Un cours en direct » dit quoi ; « Quinze places, à une date » dit ce
     * qu'on obtient. Un menu d'actions sans cette seconde ligne force à
     * cliquer pour savoir, et on clique sur la mauvaise.
     */
    for (const actions of Object.values(ACTIONS_PAR_ROLE)) {
      for (const action of actions ?? []) {
        expect(action.label.length, action.label).toBeGreaterThan(3)
        expect(action.hint.length, action.label).toBeGreaterThan(8)

        // Un titre d'entrée tient sur une ligne de téléphone : au-delà de
        // 30 caractères il se coupe, et un libellé coupé ne dit plus rien.
        expect(action.label.length, action.label).toBeLessThanOrEqual(30)
      }
    }
  })

  it('et aucune ne promet un résultat', () => {
    /*
     * La règle de la charte : « promettre seulement ce qui est mesuré ». Un
     * menu de création ne peut promettre ni élève, ni vente, ni réussite —
     * il ne décide de rien de tout cela.
     */
    const interdits = [
      'gagne',
      'réussi',
      'facile',
      'rapide',
      'meilleur',
      'vendu',
    ]
    for (const actions of Object.values(ACTIONS_PAR_ROLE)) {
      for (const action of actions ?? []) {
        const texte = `${action.label} ${action.hint}`.toLowerCase()
        for (const mot of interdits) {
          expect(texte, `« ${mot} » promet un résultat`).not.toContain(mot)
        }
      }
    }
  })
})

describe('le bouton reste atteignable', () => {
  it('ÉCHAP FERME, ET UN CLIC À CÔTÉ AUSSI', () => {
    /*
     * Sans cette sortie, le menu ouvert retient le focus au clavier et il
     * n'y a plus qu'à recharger la page. La charte l'exige pour tout ce qui
     * se superpose.
     */
    const source = readFileSync('src/components/AjoutRapide.tsx', 'utf-8')
    expect(source).toContain("e.key === 'Escape'")
    expect(source).toContain('cadre.current?.contains')
  })

  it('et le signe porte un libellé', () => {
    /*
     * « + » seul ne se lit pas : un lecteur d'écran annonce « plus », qui ne
     * dit ni quoi ni où. La charte l'exige — jamais d'information portée par
     * la seule icône.
     */
    const source = readFileSync('src/components/AjoutRapide.tsx', 'utf-8')
    expect(source).toContain('aria-label=')
    expect(source).toContain('aria-expanded=')
    expect(source).toContain('aria-haspopup="menu"')
  })

  it('la cible ne rétrécit jamais avec la largeur', () => {
    /*
     * Règle du dépôt, posée le 08/11 : « les cibles tactiles ne rapetissent
     * que selon le pointeur, jamais selon la largeur ». Une tablette tactile
     * de 1 024 px hériterait sinon d'un bouton trop petit pour un doigt.
     */
    const css = readFileSync('src/styles/app.css', 'utf-8')
    const i = css.indexOf('.ajout__bouton {')
    expect(i).toBeGreaterThan(-1)
    const bloc = css.slice(i, css.indexOf('}', i))
    expect(bloc).toContain('var(--cible-principale)')
  })
})
