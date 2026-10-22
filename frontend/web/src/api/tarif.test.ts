import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { hourlyRange } from '../lib/format'

/**
 * Le tarif horaire, eprouve contre la fixture que l'application relit aussi.
 *
 * `shared/tarifs/intervalles.json` est la seule source : une formule ecrite
 * deux fois diverge deux fois, et un professeur qui voit un intervalle sur
 * son telephone et un prix unique sur le site ne sait plus ce que les
 * familles lisent — ni comment le decouvrir.
 *
 * Les caracteres comptent et ne se voient pas : le separateur des milliers
 * est une espace **fine insecable** (U+202F), le tiret un demi-cadratin
 * (U+2013). Tapes a la main on ecrit une espace ordinaire sans s'en
 * apercevoir, et deux chaines qui se ressemblent ne sont pas la meme.
 */
const fixture = JSON.parse(
  readFileSync('../../shared/tarifs/intervalles.json', 'utf-8'),
) as {
  cas: { _lire: string; min: number | null; max: number | null; attendu: string | null }[]
}

describe('le tarif horaire d une offre', () => {
  it('la fixture a vraiment ete lue', () => {
    // Deux ensembles vides passeraient sans rien prouver.
    expect(fixture.cas.length).toBeGreaterThanOrEqual(8)
  })

  for (const c of fixture.cas) {
    it(`${c.min} / ${c.max} → ${c.attendu ?? 'rien'}`, () => {
      expect(hourlyRange(c.min, c.max), c._lire).toBe(c.attendu)
    })
  }

  it('les caracteres invisibles sont les bons', () => {
    // Une epreuve qui compare deux chaines venues du meme endroit passerait
    // meme si les deux portaient une espace ordinaire. Celle-ci nomme les
    // points de code.
    const rendu = hourlyRange(50000, 80000)!
    expect(rendu).toContain(' ')
    expect(rendu).toContain('–')
    expect(rendu).not.toContain('  ')
  })

  it('l unite n est ecrite qu une fois', () => {
    expect(hourlyRange(50000, 80000)!.match(/GNF/g)).toHaveLength(1)
  })
})

describe('la chaine du tarif, du serveur a l ecran', () => {
  /*
   * Un intervalle n'arrive a une famille que si CHAQUE maillon le porte :
   * la colonne dans le SELECT, le champ dans la reponse, le champ dans
   * l'ecriture. Un maillon qui manque ne leve rien — l'offre s'affiche, avec
   * un prix unique, et le professeur croit avoir publie un intervalle.
   *
   * C'est la forme exacte des pannes de ce projet : une liste vide, un champ
   * qui accepte tout, une page qui s'affiche. On va donc les chercher.
   */
  const worker = readFileSync('../../backend/api/[[...route]].ts', 'utf-8')

  it('le Worker selectionne la colonne du plafond', () => {
    // Absente du SELECT, Supabase ne la rend pas, et `offre.hourly_rate_max`
    // vaut `undefined` sans erreur.
    const selects = worker.match(/hourly_rate_max/g) ?? []
    expect(
      selects.length,
      'hourly_rate_max doit figurer dans les deux SELECT, la reponse et ' +
        'l’ecriture',
    ).toBeGreaterThanOrEqual(4)
  })

  it('les deux routes d offres rendent le plafond', () => {
    // Une seule des deux suffirait a faire diverger la liste publique et
    // celle du professeur : il verrait son intervalle, les familles non.
    const rendus = worker.match(/hourlyRateMax: offre\.hourly_rate_max/g) ?? []
    expect(rendus).toHaveLength(2)
  })

  it('le Worker refuse un plafond sous le plancher', () => {
    // La base le refuse aussi. Mais une contrainte Postgres rend un message
    // qui ne parle pas francais, et il arrive apres l'envoi.
    expect(worker).toContain('hourlyRateMax >= o.hourlyRate')
  })

  it('la migration pose la meme borne en base', () => {
    // La file de synchronisation ecrit la meme colonne sans traverser la
    // route : une borne qui ne vivrait que dans le Worker ne protegerait
    // que le Worker.
    const sql = readFileSync(
      '../../backend/supabase/migrations/0039_tarif_en_intervalle.sql',
      'utf-8',
    )
    expect(sql).toContain('hourly_rate_max >= hourly_rate')
  })
})

describe('personne ne reformate un tarif a la main', () => {
  /*
   * Le tarif se lit a cinq endroits. Ecrite cinq fois, la regle diverge cinq
   * fois — et c'est exactement ce qui est arrive a l'heure, affichee
   * « 17 h 00 » sur le site et « 17:00 » dans l'application pour la meme
   * seance.
   *
   * On cherche donc la forme fautive : un montant suivi de « / h » assemble
   * ailleurs que dans la regle partagee.
   */
  const sources = [
    'src/screens/Teachers.tsx',
    '../mobile/lib/presentation/widgets/tutoring_cards.dart',
    '../mobile/lib/presentation/screens/tutoring/book_tutoring_sheet.dart',
    '../mobile/lib/presentation/screens/institution/home_teachers_screen.dart',
  ]

  for (const chemin of sources) {
    it(`${chemin} passe par la regle partagee`, () => {
      const code = readFileSync(chemin, 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^[ \t]*\/\/.*$/gm, '')

      expect(
        /money\(.*\)\s*\}?\s*\/ h/.test(code),
        'ce fichier assemble un tarif a la main : utilisez hourlyRange ' +
          '(site) ou Tarif.horaire (mobile), sinon les deux clients ' +
          'finiront par afficher deux choses',
      ).toBe(false)
    })
  }
})
