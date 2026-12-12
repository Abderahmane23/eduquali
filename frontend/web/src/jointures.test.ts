import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Deux littérales jointes par `+` ne collent pas deux mots.
 *
 * =======================================================================
 * Les 22 mots soudés du téléphone (30/10, trouvés le 06/11)
 * =======================================================================
 *
 * Le passage au tutoiement remplaçait « vous » **avec son espace de fin**
 * par « tu » sans espace. Partout où une phrase occupait deux littérales,
 * la jointure a soudé deux mots :
 *
 *     'Réessaie des que tu'       → « Réessaie des que tuavez du reseau. »
 *       + 'avez du reseau.'
 *
 * Vingt-deux phrases sont parties ainsi dans l'APK 1.24.2+31. Rien ne
 * levait : les deux littérales sont valides, la concaténation est valide,
 * et la faute n'existe qu'à l'écran.
 *
 * --- Pourquoi ce fichier existe en plus de celui du téléphone ----------
 *
 * Le premier contrôle écrit cherchait des littérales **adjacentes**, la
 * forme de Dart :
 *
 *     'une'  'deux'          // Dart : colle les deux
 *
 * TypeScript ne colle rien tout seul — `'une' 'deux'` ne compile pas. Ici
 * la jointure s'écrit avec un `+`, et le contrôle du téléphone, appliqué
 * tel quel au site, rendait « aucune faute » : non pas parce que le site
 * était sain, mais parce qu'il cherchait une forme qui n'y existe pas.
 *
 * Un garde-fou qui ne peut pas échouer est pire qu'aucun garde-fou : il
 * répond « rien à signaler » et on le croit.
 */

const RACINE = join(import.meta.dirname ?? 'src')

/** Une littérale simple, double ou gabarit, échappements compris. */
const LITTERALE = String.raw`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\`(?:[^\`\\]|\\.)*\``

/**
 * Deux littérales séparées par un `+`, sauts de ligne compris.
 *
 * --- La seconde est dans un **regard en avant**, et c'est la correction ---
 *
 * La première version capturait les deux. Sur une chaîne de trois —
 * `A + B + C`, ce qu'écrit n'importe quelle phrase un peu longue —
 * `matchAll` consommait A **et B** pour rendre la paire (A, B), puis
 * reprenait après B. La jointure (B, C) n'était donc jamais regardée : deux
 * correspondances ne se chevauchent pas.
 *
 * Le 09/11, `OnboardingFlow` portait « …qui l'a ouvert, ton » + « direction
 * t'a remis… » en troisième position d'une chaîne. L'écran d'inscription
 * affichait « tondirection », et ce contrôle restait au vert : il avait vu
 * la paire d'avant, qui était correcte.
 *
 * Avec un regard en avant, la position n'avance que de la première littérale
 * et du `+`. La suivante redevient une première, et chaque jointure est vue.
 */
const JOINTURE = new RegExp(
  `(${LITTERALE})\\s*\\+\\s*(?=(${LITTERALE}))`,
  'g',
)

const LETTRE = /[A-Za-zÀ-ÿ]/

/** Le contenu d'une littérale, sans ses guillemets. */
function contenu(lit: string): string {
  return lit.slice(1, -1)
}

function fichiers(dir: string): string[] {
  const out: string[] = []
  for (const nom of readdirSync(dir)) {
    const p = join(dir, nom)
    if (statSync(p).isDirectory()) {
      out.push(...fichiers(p))
    } else if (/\.tsx?$/.test(nom) && !nom.includes('.test.')) {
      out.push(p)
    }
  }
  return out
}

/** Le fichier, commentaires remplacés par des espaces, longueur gardée. */
function sansCommentaires(src: string): string {
  const out = src.split('')
  let i = 0
  while (i < src.length) {
    if (src.startsWith('//', i)) {
      const j = src.indexOf('\n', i)
      const fin = j < 0 ? src.length : j
      for (let k = i; k < fin; k++) out[k] = ' '
      i = fin
      continue
    }
    if (src.startsWith('/*', i)) {
      const j = src.indexOf('*/', i)
      const fin = j < 0 ? src.length : j + 2
      for (let k = i; k < fin; k++) if (src[k] !== '\n') out[k] = ' '
      i = fin
      continue
    }
    if (src[i] === "'" || src[i] === '"' || src[i] === '`') {
      const g = src[i]
      let j = i + 1
      while (j < src.length && src[j] !== g) {
        if (src[j] === '\\') {
          j += 2
          continue
        }
        if (src[j] === '\n' && g !== '`') break
        j++
      }
      i = j + 1
      continue
    }
    i++
  }
  return out.join('')
}

describe('les jointures de littérales', () => {
  const liste = fichiers(RACINE)

  it('les sources ont bien été lues', () => {
    // Sans ce compte, un chemin faux rendrait zéro fichier et le contrôle
    // passerait en ne vérifiant rien.
    expect(liste.length).toBeGreaterThan(40)
  })

  it('aucune ne colle deux mots', () => {
    const fautes: string[] = []

    for (const p of liste) {
      const src = readFileSync(p, 'utf-8')
      const nu = sansCommentaires(src)

      for (const m of src.matchAll(JOINTURE)) {
        // La jointure doit vivre hors commentaire : on compare la position
        // dans la source et dans la version blanchie.
        const debut = m.index ?? 0
        if (nu.slice(debut, debut + 1) !== src.slice(debut, debut + 1)) continue

        const fin = contenu(m[1])
        const suite = contenu(m[2])
        if (fin.length === 0 || suite.length === 0) continue
        // Une littérale qui finit par `\n` porte déjà sa coupure.
        if (fin.endsWith('\\n') || fin.endsWith('\\t')) continue

        if (LETTRE.test(fin.slice(-1)) && LETTRE.test(suite[0])) {
          const ligne = src.slice(0, debut).split('\n').length
          fautes.push(
            `${p.replace(/.*[\\/]src[\\/]/, '')}:${ligne}`
              + `  …${fin.slice(-30)}[]${suite.slice(0, 30)}…`,
          )
        }
      }
    }

    expect(
      fautes,
      'ces deux littérales se collent sans espace : la phrase rendue soude '
        + 'deux mots. L’espace de la jointure se met à la fin de la première '
        + 'littérale.\n'
        + fautes.join('\n'),
    ).toEqual([])
  })
})
