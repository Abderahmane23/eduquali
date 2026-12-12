import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Le site tutoie, dans ses chaînes **et** entre ses balises.
 *
 * =======================================================================
 * Le trou que ce contrôle bouche (06/11)
 * =======================================================================
 *
 * Le passage au tutoiement du 30/10 lisait les **littérales** : tout ce
 * qui vit entre guillemets. React porte une large part de son texte
 * ailleurs — entre les balises, sans guillemets du tout :
 *
 *     <strong>Vos groupes restent privés dans les deux cas.</strong>
 *
 * 78 occurrences dans 23 fichiers y sont donc restées au vouvoiement,
 * pendant que l'application annonçait le tutoiement partout. Rien ne
 * levait : c'est du texte valide, simplement dans le mauvais registre, et
 * un registre ne casse pas une page.
 *
 * Mobile n'a pas ce risque — Dart n'a pas de JSX, tout son texte est dans
 * des littérales — donc ce contrôle n'existe que côté site.
 *
 * --- Ce qu'il ne regarde pas -------------------------------------------
 *
 * Les commentaires. Ils s'adressent au développeur et citent souvent
 * l'ancienne formulation pour expliquer pourquoi elle a changé ; les
 * refuser obligerait à réécrire l'histoire du dépôt.
 */

const RACINE = join(import.meta.dirname ?? 'src')
const VOUS = /\b(vous|votre|vos|Vous|Votre|Vos)\b/

/**
 * Les IMPÉRATIFS au vouvoiement, que les pronoms ne montrent pas.
 *
 * Ce fichier a longtemps été vert avec **54 chaînes au vouvoiement** à
 * l'écran. Il ne cherchait que « vous / votre / vos », et le chemin
 * d'échec n'en contient aucun : il dit « Réessayez », « Choisissez une
 * matière », « Indiquez un montant ». Le verbe vouvoie, le pronom est
 * absent, et le garde ne voyait rien.
 *
 * La couture était nette : tout ce qu'on lit quand ça marche tutoyait,
 * tout ce qui est écrit dans une erreur, une aide de champ ou un
 * validateur vouvoyait. Deux mains, un fichier.
 */
const IMPERATIFS =
  /\b(Réessayez|Choisissez|Indiquez|Cochez|Décochez|Marquez|Tapez|Retapez|Laissez|Vérifiez|Déposez|Ajoutez|Recopiez|Écrivez|Comptez|Continuez|Ouvrez|Transmettez|Retirez|Envoyez|Remplissez|Patientez|Confirmez|Sélectionnez|Appuyez|Cliquez)\b/

/** Le fichier, commentaires remplacés par des espaces. */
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
    // Une chaîne : on la garde, c'est du texte d'interface.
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

describe('le site tutoie', () => {
  const liste = fichiers(RACINE)

  it('les fichiers ont bien été lus', () => {
    // Sans ce compte, un chemin faux rendrait zéro fichier et le
    // contrôle passerait en ne vérifiant rien.
    expect(liste.length).toBeGreaterThan(40)
  })

  it('aucun texte d’interface n’emploie un impératif au vouvoiement', () => {
    const fautes: string[] = []

    for (const p of liste) {
      const nu = sansCommentaires(readFileSync(p, 'utf-8'))
      nu.split('\n').forEach((ligne, n) => {
        if (IMPERATIFS.test(ligne)) {
          fautes.push(
            `${p.replace(/.*[\\/]src[\\/]/, '')}:${n + 1}  `
              + ligne.trim().slice(0, 78),
          )
        }
      })
    }

    expect(
      fautes,
      'un verbe vouvoie, sans pronom pour le trahir. C’est par là que '
        + '54 chaînes ont survécu à deux passes de tutoiement.' + "\n"
        + fautes.join("\n"),
    ).toEqual([])
  })

  it('aucun texte d’interface ne vouvoie', () => {
    const fautes: string[] = []

    for (const p of liste) {
      const nu = sansCommentaires(readFileSync(p, 'utf-8'))
      nu.split('\n').forEach((ligne, n) => {
        if (VOUS.test(ligne)) {
          fautes.push(`${p.replace(/.*[\\/]src[\\/]/, '')}:${n + 1}  ${ligne.trim().slice(0, 78)}`)
        }
      })
    }

    expect(
      fautes,
      'ces textes vouvoient alors que le reste de l’application tutoie. '
        + 'Le passage du 30/10 ne lisait que les littérales ; le texte '
        + 'entre balises lui avait échappé.\n'
        + fautes.join('\n'),
    ).toEqual([])
  })
})
