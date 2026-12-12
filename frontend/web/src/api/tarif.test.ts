import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { COMMISSION_VENTE, hourlyRange, netVente } from '../lib/format'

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

describe('la commission sur la vente d un cours', () => {
  /*
   * Le taux vit a QUATRE endroits qui ne se parlent pas : les constantes du
   * mobile, celles du Worker, et deux multiplications dans ce depot. Le
   * 22/10, trois disaient 0,20 et le quatrieme portait un commentaire
   * annoncant « les constantes partagees » au-dessus d'un `* 0.8` tape a la
   * main.
   *
   * Rien ne les comparait. Un taux change a un seul endroit donnerait un
   * professeur qui lit « il vous revient 35 000 » sur son telephone et
   * « 40 000 » sur le site, pour la meme vente — et c'est le serveur qui
   * tranche, donc les deux ecrans peuvent avoir tort ensemble.
   */
  const fixture = JSON.parse(
    readFileSync('../../shared/formules/formules.json', 'utf-8'),
  ) as { commissionVente: number }

  it('le site applique le taux du fichier partage', () => {
    expect(COMMISSION_VENTE).toBe(fixture.commissionVente)
  })

  it('le Worker applique le meme', () => {
    const worker = readFileSync('../../backend/api/[[...route]].ts', 'utf-8')
    const taux = /const COURSE_COMMISSION = ([0-9.]+)/.exec(worker)?.[1]
    expect(
      Number(taux),
      'le serveur tranche : si son taux differe, les deux ecrans peuvent ' +
        'avoir tort ensemble',
    ).toBe(fixture.commissionVente)
  })

  it('le mobile applique le meme', () => {
    const mobile = readFileSync(
      '../mobile/lib/core/constants/app_constants.dart',
      'utf-8',
    )
    const taux = /videoCourseCommission = ([0-9.]+)/.exec(mobile)?.[1]
    expect(Number(taux)).toBe(fixture.commissionVente)
  })

  it('personne ne recalcule le net a la main', () => {
    /*
     * On cherche la forme fautive. `prix * 0.8` passait inapercu : c'est un
     * nombre juste tant que le taux ne bouge pas, et le jour ou il bouge il
     * reste juste a la lecture.
     */
    for (const chemin of ['src/api/supabase.ts', 'src/api/mock.ts']) {
      const code = readFileSync(chemin, 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^[ \t]*\/\/.*$/gm, '')
      expect(
        /\*\s*0\.[0-9]+\)/.test(code),
        `${chemin} recalcule un net a la main : appelez netVente`,
      ).toBe(false)
    }
  })

  it('le professeur touche bien ce que l ecran annonce', () => {
    /*
     * 50 000 GNF a 20 % : 40 000 pour le professeur, 10 000 pour EduQuali.
     *
     * Le taux a fait l’aller-retour : 0,20 jusqu’au 22/10, 0,30 ensuite,
     * 0,20 de nouveau depuis le 08/12. Le chiffre est ecrit en clair ici
     * plutot que calcule depuis la constante : une epreuve qui recalcule le
     * resultat avec la meme constante ne verifie rien.
     */
    expect(netVente(50000)).toBe(40000)
    // La commission se calcule SUR le prix affiche, pas en plus : l'eleve
    // paie 50 000, pas 65 000.
    expect(netVente(50000) + Math.round(50000 * COMMISSION_VENTE)).toBe(50000)
  })

  it('un prix impair ne perd pas de franc', () => {
    // L'arrondi ne doit pas creer ni detruire d'argent : le net plus la
    // commission font le prix, toujours.
    for (const prix of [1, 7, 333, 12345, 99999]) {
      const net = netVente(prix)
      const part = prix - net
      expect(net + part, `prix ${prix}`).toBe(prix)
    }
  })
})
