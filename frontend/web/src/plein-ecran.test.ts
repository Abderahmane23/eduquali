import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Les écrans de lecture passent en plein écran, et seulement eux.
 *
 * =======================================================================
 * Ce que ce contrôle tient
 * =======================================================================
 *
 * Sur un ordinateur, `/cours/:id/lecture`, `/direct/:id/rediffusion` et
 * `/direct/:id/salle` se passent du rail : on y vient pour regarder, et la
 * largeur rendue à l'image vaut mieux que huit onglets qu'on ne lira pas.
 *
 * La décision se prend sur la **fin du chemin** — `/lecture`, `/salle`,
 * `/rediffusion`. C'est lisible, et c'est fragile de la même façon qu'un
 * paramètre d'adresse : renommer une route en `/visionnage` rendrait le rail
 * à un lecteur sans que rien ne le dise, et personne ne regarde une capture
 * d'écran de 1440 px après chaque renommage.
 *
 * On vérifie donc les deux sens :
 *
 *   1. chaque composant de lecture est servi par une route dont la fin est
 *      dans la liste ;
 *   2. la liste ne contient rien d'autre — un suffixe en trop retirerait la
 *      navigation à un écran qui en a besoin, et là on enferme quelqu'un.
 */

const SRC = join(import.meta.dirname ?? 'src')
const app = readFileSync(join(SRC, 'App.tsx'), 'utf-8')

/** Les fins de chemin déclarées dans `App.tsx`. */
function finsDeclarees(): string[] {
  const m = app.match(/\[([^\]]*)\]\.some\(\(fin\) =>/)
  if (!m) return []
  return [...m[1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!)
}

/** La route qui sert [composant], telle qu'elle est écrite. */
function routeDe(composant: string): string | null {
  // `path="…"` puis, dans les lignes suivantes, `element={…<Composant …`.
  const re = new RegExp(
    `path="([^"]+)"[\\s\\S]{0,160}?<${composant}\\b`,
    'g',
  )
  const m = re.exec(app)
  return m ? m[1]! : null
}

describe('le plein écran des lecteurs', () => {
  const fins = finsDeclarees()

  it('la liste des fins de chemin est bien lue', () => {
    // Sans ce compte, une liste introuvable rendrait zéro et tout le reste
    // passerait en ne vérifiant rien.
    expect(fins.length).toBeGreaterThan(0)
  })

  it('chaque écran de lecture est servi par une route qui y entre', () => {
    const manquants: string[] = []
    for (const composant of ['CoursePlayer', 'Replay', 'LiveRoom']) {
      const chemin = routeDe(composant)
      if (chemin == null) {
        manquants.push(`${composant} : aucune route trouvée`)
        continue
      }
      if (!fins.some((f) => chemin.endsWith(f))) {
        manquants.push(`${composant} → ${chemin}`)
      }
    }

    expect(
      manquants,
      'ces écrans de lecture gardent le rail sur un ordinateur : leur chemin '
        + 'ne finit par aucune des fins déclarées. Un renommage de route suffit '
        + 'à le provoquer, et cela ne se voit pas.\n'
        + manquants.join('\n'),
    ).toEqual([])
  })

  it('et la liste ne retire la navigation à rien d’autre', () => {
    /*
     * L'autre sens, et c'est le plus grave des deux. Un suffixe trop large —
     * `/e`, ou `/salle` si une page `/salle-des-profs` existait — retirerait
     * le rail à un écran qui n'a pas de sortie, et on enfermerait quelqu'un.
     */
    const cheminsDeclares = [...app.matchAll(/path="([^"]+)"/g)].map(
      (m) => m[1]!,
    )
    const lecteurs = new Set(
      ['CoursePlayer', 'Replay', 'LiveRoom']
        .map(routeDe)
        .filter((x): x is string => x != null),
    )

    const trop = cheminsDeclares.filter(
      (c) => fins.some((f) => c.endsWith(f)) && !lecteurs.has(c),
    )

    expect(
      trop,
      'ces routes perdraient leur navigation sans être des lecteurs :\n'
        + trop.join('\n'),
    ).toEqual([])
  })
})
