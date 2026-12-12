import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Un chemin fixe passe avant un parametre qui pourrait l'avaler.
 *
 * --- Le defaut qui a fait ecrire ce fichier -------------------------------
 *
 * Le 25/10, `GET /institutions/:id` a ete pose **avant**
 * `GET /institutions/stats`. Hono resout dans l'ordre de declaration : la
 * route des chiffres d'une ecole devenait donc inatteignable, et le tableau
 * de bord recevait « Etablissement introuvable » — un 404 parfaitement
 * credible, sur une route qui existe.
 *
 * Rien ne l'aurait signale. Le fichier compile, la suite passe, les deux
 * routes sont la et chacune est correcte. Seul l'ordre est faux, et personne
 * ne pense a l'ordre des declarations en lisant un 404.
 *
 * --- Pourquoi une epreuve generale et non deux assertions ---------------
 *
 * Deux assertions sur ces deux routes-la auraient garde le cas connu et
 * laisse passer le suivant. Ce fichier compare **toutes** les routes du
 * Worker deux a deux, et il y en a plus de deux cents : le prochain
 * `:id` pose trop tot tombe sans qu'on ait a y penser.
 */

const worker = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
).replace(/^\s*\/\/.*$/gm, '')

/** Chaque route declaree, dans l'ordre, avec sa methode et son chemin. */
function routes(): { methode: string; chemin: string; ligne: number }[] {
  const trouvees: { methode: string; chemin: string; ligne: number }[] = []

  for (const m of worker.matchAll(
    /app\.(get|post|patch|put|delete)\(\s*'([^']+)'/g,
  )) {
    trouvees.push({
      methode: m[1],
      chemin: m[2],
      ligne: worker.slice(0, m.index).split('\n').length,
    })
  }
  return trouvees
}

/**
 * Le chemin `candidat` serait-il avale par le motif `motif` ?
 *
 * Meme methode, meme nombre de segments, et chaque segment du motif est soit
 * identique, soit un parametre. `/institutions/:id` avale
 * `/institutions/stats` ; il n'avale pas `/institutions/:id/stats`, qui a un
 * segment de plus.
 */
function avale(motif: string, candidat: string): boolean {
  const a = motif.split('/')
  const b = candidat.split('/')
  if (a.length !== b.length) return false

  let auMoinsUnParametre = false
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) {
      auMoinsUnParametre = true
      continue
    }
    if (a[i] !== b[i]) return false
  }
  // Sans parametre, les deux chemins sont identiques — c'est un doublon, pas
  // un recouvrement, et ce n'est pas le defaut que ce fichier garde.
  return auMoinsUnParametre
}

describe('l ordre des routes', () => {
  const liste = routes()

  it('la lecture en trouve, et le motif tient', () => {
    // Cent vingt-cinq au 25/10. Le seuil est **bas** a dessein : il est la
    // pour attraper un motif de lecture casse — s'il ne lisait plus rien,
    // l'epreuve suivante passerait en ne comparant rien — et non pour figer
    // un nombre de routes qui monte a chaque lot.
    assert.ok(
      liste.length >= 100,
      `seulement ${liste.length} route(s) : le motif de lecture a change`,
    )
    // Les deux routes du defaut d'origine, pour que l'epreuve dise quelque
    // chose meme si tout le reste bougeait.
    assert.ok(
      liste.some((r) => r.chemin === '/institutions/stats'),
      '/institutions/stats introuvable',
    )
    assert.ok(
      liste.some((r) => r.chemin === '/institutions/:id'),
      '/institutions/:id introuvable',
    )
  })

  it('aucun chemin fixe n est avale par un parametre declare avant lui', () => {
    const avales: string[] = []

    for (let i = 0; i < liste.length; i++) {
      const motif = liste[i]
      if (!motif.chemin.includes(':')) continue

      for (let j = i + 1; j < liste.length; j++) {
        const apres = liste[j]
        if (apres.methode !== motif.methode) continue
        if (apres.chemin.includes(':')) continue
        if (!avale(motif.chemin, apres.chemin)) continue

        avales.push(
          `${apres.methode.toUpperCase()} ${apres.chemin} (ligne ${apres.ligne}) `
            + `est avalee par ${motif.chemin} (ligne ${motif.ligne})`,
        )
      }
    }

    assert.deepEqual(
      avales,
      [],
      'ces routes sont inatteignables : le parametre declare plus haut les '
        + 'capture. Elles rendront la reponse de l autre route — souvent un '
        + '404 parfaitement credible sur un chemin qui existe. Deplacez le '
        + 'chemin fixe **avant** le parametre.',
    )
  })

  it('et deux routes ne declarent pas le meme chemin', () => {
    /*
     * Le defaut voisin : la seconde declaration est morte, et c'est la
     * premiere qui repond. Si les deux font des choses differentes, on
     * corrige la mauvaise pendant des jours.
     */
    const vus = new Map<string, number>()
    const doublons: string[] = []

    for (const r of liste) {
      const cle = `${r.methode} ${r.chemin}`
      const premiere = vus.get(cle)
      if (premiere !== undefined) {
        doublons.push(
          `${cle} declaree ligne ${premiere} puis ligne ${r.ligne} — la `
            + 'seconde est morte',
        )
      } else {
        vus.set(cle, r.ligne)
      }
    }

    assert.deepEqual(doublons, [], doublons.join('\n'))
  })
})
