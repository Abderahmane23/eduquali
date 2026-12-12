import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Aucun crochet React après un retour anticipé.
 *
 * =======================================================================
 * `/inscription` plantait en production (09/11)
 * =======================================================================
 *
 *     Minified React error #310
 *     Rendered more hooks than during the previous render.
 *
 * `OnboardingFlow` sortait tôt — « parcours en chargement », « parcours
 * indisponible » — **avant** son `useEffect` du numéro. Premier rendu : le
 * fichier de parcours n'est pas là, on sort après six crochets. Le fichier
 * arrive, le composant va jusqu'au bout, en appelle sept. React refuse, et
 * l'écran entier tombe dans la barrière d'erreur.
 *
 * --- Pourquoi la suite ne l'a pas vu ----------------------------------
 *
 * Les 498 épreuves passaient **avant** la correction comme après. Une
 * violation d'ordre des crochets demande **deux** rendus du même composant
 * avec un état différent : une épreuve qui rend une fois ne la voit jamais,
 * et une épreuve qui lit la source ne compte pas les crochets.
 *
 * En développement, un parcours déjà en cache arrive au premier rendu et le
 * défaut dort. Il se réveille sur une connexion lente — c'est-à-dire chez
 * tout le monde ici.
 *
 * --- Ce que ce contrôle lit, et sa limite -----------------------------
 *
 * Il s'appuie sur l'indentation, pas sur un arbre syntaxique : dans ce
 * dépôt, le corps d'un composant est à deux espaces. Un crochet à deux
 * espaces qui suit un retour à deux espaces est la faute. C'est grossier, et
 * cela attrape exactement la forme qui est tombée.
 *
 * Il ne voit pas un crochet appelé dans une fonction imbriquée, ni un retour
 * dans une condition écrite sur une seule ligne. Un garde-fou qui attrape la
 * panne connue vaut mieux qu'aucun ; il est dit ici ce qu'il laisse passer.
 */

const RACINE = join(import.meta.dirname ?? 'src')

/** Un appel de crochet au premier niveau du corps d'un composant. */
const CROCHET = /^ {2}(?:const .*=\s*)?use[A-Z][A-Za-z]*[(<]/

/** Un retour au premier niveau. */
const RETOUR = /^ {2}return[\s(;]/

/** Une condition au premier niveau qui ouvre un bloc. */
const CONDITION = /^ {2}if \(.*\{\s*$/

/**
 * Le début d'une portée de crochets : un composant **ou** un crochet
 * personnalisé.
 *
 * La première version n'acceptait qu'un nom capitalisé, et `app/session.tsx`
 * a donc été signalé à tort : le `useContext` de `useSession` était attribué
 * au `SessionProvider` déclaré au-dessus, dont le `return` final le précède.
 * Un `useX` ouvre une portée, exactement comme un composant.
 */
const COMPOSANT = /^(?:export )?(?:function|const) ([A-Za-z][A-Za-z0-9]*)\b/

function fichiers(dir: string): string[] {
  const out: string[] = []
  for (const nom of readdirSync(dir)) {
    const p = join(dir, nom)
    if (statSync(p).isDirectory()) {
      out.push(...fichiers(p))
    } else if (/\.tsx$/.test(nom) && !nom.includes('.test.')) {
      out.push(p)
    }
  }
  return out
}

/** Les fautes d'un fichier : `composant:ligne  crochet`. */
export function fautes(src: string): string[] {
  const lignes = src.split('\n')
  const trouvees: string[] = []

  let composant: string | null = null
  let sorti = false
  let sortieA = 0

  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i]!

    const debut = COMPOSANT.exec(l)
    if (debut) {
      composant = debut[1]!
      sorti = false
      continue
    }
    if (composant == null) continue

    if (RETOUR.test(l)) {
      // Le dernier retour d'un composant n'est pas « anticipé » — mais on
      // ne peut pas le savoir d'ici, et un crochet après lui est fautif
      // dans les deux cas.
      sorti = true
      sortieA = i + 1
      continue
    }

    if (CONDITION.test(l)) {
      // Le bloc contient-il un retour ? On regarde jusqu'à sa fermeture.
      for (let j = i + 1; j < lignes.length; j++) {
        const m = lignes[j]!
        if (/^ {2}\}/.test(m)) break
        if (/^ {4}return[\s(;]/.test(m)) {
          sorti = true
          sortieA = j + 1
          break
        }
      }
      continue
    }

    if (sorti && CROCHET.test(l)) {
      trouvees.push(
        `${composant} : crochet ligne ${i + 1}, après un retour ligne ${sortieA}`
          + `  — ${l.trim().slice(0, 56)}`,
      )
    }
  }

  return trouvees
}

describe('l’ordre des crochets', () => {
  const liste = fichiers(RACINE)

  it('les fichiers ont bien été lus', () => {
    expect(liste.length).toBeGreaterThan(30)
  })

  it('aucun crochet n’est appelé après un retour', () => {
    const toutes: string[] = []
    for (const p of liste) {
      for (const f of fautes(readFileSync(p, 'utf-8'))) {
        toutes.push(`${p.replace(/.*[\\/]src[\\/]/, '')} — ${f}`)
      }
    }

    expect(
      toutes,
      'React compte les crochets à chaque rendu : un composant qui sort tôt '
        + 'en appelle moins, puis plus quand ses données arrivent, et l’écran '
        + 'entier tombe (erreur #310). Les crochets vont avant les retours.\n'
        + toutes.join('\n'),
    ).toEqual([])
  })
})
