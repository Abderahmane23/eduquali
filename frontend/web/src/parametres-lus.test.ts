import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Un paramètre écrit dans une adresse est lu quelque part.
 *
 * =======================================================================
 * « Continuer » forkait un second quiz (08/11)
 * =======================================================================
 *
 * `MesQuiz` envoyait sur `/quiz/:id/saisie?depart=5`. L'écran d'arrivée ne
 * lisait **ni** le `:id` de la route **ni** le `depart` — il repartait d'un
 * quiz vide à l'étape 1. Et comme le serveur enregistre une étape avec
 * `on conflict (quiz_id, position) do update`, le professeur écrasait sa
 * première question en croyant ajouter la cinquième.
 *
 * Rien ne levait. Les deux paramètres étaient là, écrits, et personne ne
 * les ouvrait.
 *
 * --- Pourquoi un contrôle sur la classe entière ------------------------
 *
 * C'est la troisième fois de la même journée qu'un passage de contexte reste
 * lettre morte dans ce dépôt : `refusNumero` est posé dans l'état, rendu
 * dans une bannière, et jamais renseigné ; `depart` était écrit et jamais
 * lu ; l'identifiant de route non plus.
 *
 * Un paramètre qu'on écrit sans le lire ne casse rien visiblement — il rend
 * juste l'écran faux. Ce contrôle le rend bruyant : si une adresse porte
 * `?x=`, quelqu'un, quelque part, doit faire `get('x')`.
 */

const RACINE = join(import.meta.dirname ?? 'src')

/** Les paramètres écrits dans une adresse : `?x=` ou `&x=`. */
const ECRITS = /[?&]([a-zA-Z][a-zA-Z0-9_]*)=/g

/** Les paramètres relus : `.get('x')`. */
const LUS = /\.get\(\s*['"]([a-zA-Z][a-zA-Z0-9_]*)['"]\s*\)/g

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

describe('les paramètres d’adresse', () => {
  const liste = fichiers(RACINE)

  it('les fichiers ont bien été lus', () => {
    expect(liste.length).toBeGreaterThan(40)
  })

  it('chacun est lu quelque part', () => {
    const ecrits = new Map<string, string[]>()
    const lus = new Set<string>()

    for (const p of liste) {
      const src = readFileSync(p, 'utf-8')
      const court = p.replace(/.*[\\/]src[\\/]/, '')

      // Seules les adresses internes comptent : une adresse d'API porte les
      // paramètres que le serveur lit, et il n'est pas dans ce dossier.
      for (const ligne of src.split('\n')) {
        if (!/navigate\(|to=|href=|Link\s/.test(ligne)) continue
        /*
         * Une adresse absolue vers un autre site n'est pas « interne » non
         * plus (14/12) : `https://wa.me/…?text=…` porte un paramètre que
         * WhatsApp lit, et aucun écran d'ici n'a à le relire. C'est la même
         * raison que pour une adresse d'API, deux lignes plus haut — le
         * lecteur n'est pas dans ce dossier.
         */
        if (/https?:\/\//.test(ligne)) continue
        for (const m of ligne.matchAll(ECRITS)) {
          const nom = m[1]!
          ecrits.set(nom, [...(ecrits.get(nom) ?? []), court])
        }
      }

      for (const m of src.matchAll(LUS)) lus.add(m[1]!)
    }

    const morts = [...ecrits.entries()]
      .filter(([nom]) => !lus.has(nom))
      .map(([nom, ou]) => `${nom} — écrit dans ${[...new Set(ou)].join(', ')}`)

    expect(
      morts,
      'ces paramètres sont écrits dans une adresse et relus nulle part. '
        + 'L’écran d’arrivée ignore donc le contexte qu’on lui passe, sans '
        + 'que rien ne le signale.\n'
        + morts.join('\n'),
    ).toEqual([])
  })
})
