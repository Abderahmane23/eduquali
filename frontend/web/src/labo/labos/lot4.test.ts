import { describe, expect, it } from 'vitest'

import { DEFIS_PAR_JOUR, tirer, type Candidat } from '../defis'
import {
  argument,
  candidatsComplexes,
  carreDuModule,
  conjugue,
  DEPART as POINT_DE_DEPART,
  ecrireArgument,
  ecrireRacine,
  ecrireZ,
  EQUATIONS,
  foisI,
  huitiemes,
  oppose,
  PRODUITS,
  solution,
  tousLesReglages as reglagesComplexes,
} from './complexes.regles'
import {
  candidatsGenetique,
  caractere,
  CARACTERES,
  DEPART as CROISEMENT_DE_DEPART,
  echiquier,
  ecrireDescendance,
  ecrireGenotype,
  ecrireGenotypes,
  genotypes,
  lecon,
  phenotypes,
  tousLesReglages as reglagesGenetique,
} from './genetique.regles'
import {
  candidatsPhrase,
  complete,
  depart,
  ecrire,
  entiere,
  juste,
  malPlaces,
  melange,
  PHRASES,
  POINTS,
  pointDe,
  poser,
  resoudre,
  restants,
  retirer,
} from './phrase.regles'

/*
 * Les labos du 23/12, lot 4 : le plan complexe, les croisements, la phrase
 * en morceaux. Terminale pour les deux premiers, 10e année pour le dernier.
 */
const JOURS = Array.from({ length: 21 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10))

function cinqParJour<E>(labo: 'complexes' | 'genetique' | 'phrase', candidats: Candidat<E>[]) {
  for (const jour of JOURS) {
    const defis = tirer(jour, labo, candidats)
    expect(defis.length, jour).toBe(DEFIS_PAR_JOUR)
    expect(new Set(defis.map((d) => d.consigne)).size, jour).toBe(DEFIS_PAR_JOUR)
  }
}

describe('le plan complexe', () => {
  it('LA FORME ALGÉBRIQUE S’ÉCRIT COMME AU TABLEAU', () => {
    expect(ecrireZ(3, 4)).toBe('3 + 4i')
    expect(ecrireZ(-2, -1)).toBe('−2 − i')
    expect(ecrireZ(0, 1)).toBe('i')
    expect(ecrireZ(0, -3)).toBe('−3i')
    expect(ecrireZ(-5, 0)).toBe('−5')
    expect(ecrireZ(0, 0)).toBe('0')
  })

  it('LE MODULE S’ÉCRIT EXACT, SOUS SA RACINE SIMPLIFIÉE', () => {
    expect(carreDuModule({ a: 3, b: 4 })).toBe(25)
    expect(ecrireRacine(25)).toBe('5')
    expect(ecrireRacine(13)).toBe('√13')
    expect(ecrireRacine(8)).toBe('2√2')
    expect(ecrireRacine(72)).toBe('6√2')
    expect(ecrireRacine(0)).toBe('0')
  })

  it('L’ARGUMENT : EXACT SUR UN HUITIÈME DE TOUR, APPROCHÉ AILLEURS, ABSENT POUR ZÉRO', () => {
    expect(ecrireArgument({ a: 2, b: 2 })).toBe('π/4')
    expect(ecrireArgument({ a: -3, b: 3 })).toBe('3π/4')
    expect(ecrireArgument({ a: 0, b: -4 })).toBe('−π/2')
    expect(ecrireArgument({ a: -1, b: 0 })).toBe('π')
    expect(ecrireArgument({ a: 5, b: 0 })).toBe('0')
    expect(ecrireArgument({ a: -2, b: -2 })).toBe('−3π/4')
    expect(ecrireArgument({ a: 3, b: 4 })).toBe('≈ 53,1°')
    expect(ecrireArgument({ a: 3, b: -4 })).toBe('≈ −53,1°')
    expect(argument({ a: 0, b: 0 })).toBeNull()
    expect(huitiemes({ a: 0, b: 0 })).toBeNull()
    expect(ecrireArgument({ a: 0, b: 0 })).toBe('aucun')
  })

  it('MULTIPLIER PAR i TOURNE D’UN QUART DE TOUR ; LE CONJUGUÉ ET L’OPPOSÉ SE REFLÈTENT', () => {
    const z = { a: 3, b: 1 }
    expect(foisI(z)).toEqual({ a: -1, b: 3 })
    // Quatre quarts de tour ramènent au départ, et le module ne change pas.
    expect(foisI(foisI(foisI(foisI(z))))).toEqual(z)
    expect(carreDuModule(foisI(z))).toBe(carreDuModule(z))
    expect(foisI(foisI(z))).toEqual(oppose(z))
    expect(conjugue(z)).toEqual({ a: 3, b: -1 })
    expect(conjugue(conjugue(z))).toEqual(z)
    // Jamais de « −0 » à l'écran.
    for (const f of [foisI, conjugue, oppose]) {
      const image = f({ a: 0, b: 0 })
      expect(Object.is(image.a, 0) && Object.is(image.b, 0)).toBe(true)
    }
  })

  it('LES PRODUITS ET LES ÉQUATIONS ONT LEUR RÉPONSE DANS LE REPÈRE', () => {
    const reglages = reglagesComplexes()
    expect(reglages.length).toBe(169)
    const parTexte = (texte: string) => candidatsComplexes().find((c) => c.consigne.includes(texte))!
    expect(parTexte('(1 + i)²').reussi({ a: 0, b: 2 })).toBe(true)
    expect(parTexte('(1 + 2i)(2 − i)').reussi({ a: 4, b: 3 })).toBe(true)
    expect(parTexte('(3 + i)(1 − i)').reussi({ a: 4, b: -2 })).toBe(true)
    expect(parTexte('i(3 − 2i)').reussi({ a: 2, b: 3 })).toBe(true)
    expect(PRODUITS.length).toBe(12)
    // Une équation du second degré à coefficients réels : deux solutions conjuguées, et pas une de plus.
    for (const eq of EQUATIONS) {
      const solutions = reglages.filter((e) => solution(e, eq))
      expect(solutions.length, eq.texte).toBe(2)
      if (eq.s === 0 && eq.p !== 0) expect(solutions[0]!.a, eq.texte).toBe(solutions[1]!.a)
    }
    expect(solution({ a: -1, b: 2 }, EQUATIONS.find((e) => e.texte === 'z² + 2z + 5 = 0')!)).toBe(true)
    expect(solution({ a: 1, b: 1 }, EQUATIONS.find((e) => e.texte === 'z² = 2i')!)).toBe(true)
  })

  it('CHAQUE CONSIGNE A UN POINT QUI LA RÉUSSIT, ET LE POINT DE L’OUVERTURE N’EN RÉUSSIT AUCUNE', () => {
    const reglages = reglagesComplexes()
    const candidats = candidatsComplexes()
    expect(new Set(candidats.map((c) => c.consigne)).size).toBe(candidats.length)
    for (const c of candidats) {
      expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
      expect(c.reussi(POINT_DE_DEPART), c.consigne).toBe(false)
    }
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('complexes', candidatsComplexes()))
})

describe('les croisements', () => {
  const pois = (p1: 'AA' | 'Aa' | 'aa' | null, p2: 'AA' | 'Aa' | 'aa' | null) => ({ caractere: 'pois' as const, p1, p2 })

  it('L’ÉCHIQUIER DONNE LES QUATRE RENCONTRES DES GAMÈTES', () => {
    expect(echiquier(pois('Aa', 'Aa'))).toEqual(['AA', 'Aa', 'Aa', 'aa'])
    expect(echiquier(pois('AA', 'aa'))).toEqual(['Aa', 'Aa', 'Aa', 'Aa'])
    // Les gamètes du parent 1 sont en colonnes, ceux du parent 2 en lignes.
    expect(echiquier(pois('Aa', 'aa'))).toEqual(['Aa', 'aa', 'Aa', 'aa'])
    expect(echiquier(pois('aa', 'Aa'))).toEqual(['Aa', 'Aa', 'aa', 'aa'])
    expect(genotypes(pois('Aa', 'Aa'))).toEqual({ AA: 1, Aa: 2, aa: 1 })
    // Quatre cases, toujours.
    for (const e of reglagesGenetique()) {
      const n = genotypes(e)
      if (n) expect(n.AA + n.Aa + n.aa).toBe(4)
    }
  })

  it('SANS LES DEUX PARENTS, L’ÉCHIQUIER RESTE VIDE', () => {
    for (const e of [pois(null, null), pois('Aa', null), pois(null, 'aa')]) {
      expect([echiquier(e), genotypes(e), phenotypes(e), ecrireDescendance(e), ecrireGenotypes(e), lecon(e)]).toEqual([null, null, null, null, null, null])
    }
  })

  it('AVEC DOMINANCE, TROIS QUARTS ET UN QUART ; SANS DOMINANCE, LES TROIS COULEURS', () => {
    expect(ecrireDescendance(pois('Aa', 'Aa'))).toBe('3/4 lisses · 1/4 ridées')
    expect(ecrireGenotypes(pois('Aa', 'Aa'))).toBe('1/4 LL · 1/2 Lr · 1/4 rr')
    expect(ecrireDescendance(pois('AA', 'aa'))).toBe('Toutes lisses')
    expect(ecrireGenotypes(pois('AA', 'aa'))).toBe('tous Lr')
    expect(ecrireDescendance(pois('aa', 'Aa'))).toBe('1/2 lisses · 1/2 ridées')
    expect(ecrireDescendance({ caractere: 'belle', p1: 'Aa', p2: 'Aa' })).toBe('1/4 rouges · 1/2 roses · 1/4 blanches')
    expect(ecrireDescendance({ caractere: 'souris', p1: 'Aa', p2: 'aa' })).toBe('1/2 grises · 1/2 blanches')
    expect(ecrireGenotype(caractere('belle'), 'Aa')).toBe('RB')
    expect(ecrireGenotype(caractere('souris'), 'aa')).toBe('bb')
    // Un caractère à dominance cache l'hétérozygote ; la belle-de-nuit le montre.
    for (const c of CARACTERES) expect(c.phenotypes.AA.un === c.phenotypes.Aa.un, c.id).toBe(c.dominance)
  })

  it('CHAQUE CROISEMENT A SA LEÇON', () => {
    expect(lecon(pois('Aa', 'Aa'))).toContain('reparaît chez un descendant sur quatre')
    expect(lecon(pois('aa', 'Aa'))).toContain('Croisement-test')
    expect(lecon(pois('aa', 'AA'))).toContain('toute la descendance est hétérozygote')
    expect(lecon({ caractere: 'belle', p1: 'Aa', p2: 'Aa' })).toContain('sans dominance')
    for (const e of reglagesGenetique()) {
      if (e.p1 && e.p2) expect(lecon(e), `${e.caractere} ${e.p1} ${e.p2}`).toBeTruthy()
    }
  })

  it('CHAQUE CONSIGNE A UN CROISEMENT QUI LA RÉUSSIT, ET L’ÉCHIQUIER VIDE N’EN RÉUSSIT AUCUNE', () => {
    const reglages = reglagesGenetique()
    expect(reglages.length).toBe(48)
    const candidats = candidatsGenetique()
    expect(new Set(candidats.map((c) => c.consigne)).size).toBe(candidats.length)
    for (const c of candidats) {
      expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
      expect(c.reussi(CROISEMENT_DE_DEPART), c.consigne).toBe(false)
      // Un seul parent choisi ne réussit rien non plus.
      expect(reglages.filter((e) => !e.p1 || !e.p2).some((e) => c.reussi(e)), c.consigne).toBe(false)
      // La consigne nomme son caractère : elle ne se réussit que sur lui.
      const id = CARACTERES.find((k) => c.consigne.startsWith(`${k.nom} : `))?.id
      expect(id, c.consigne).toBeDefined()
      expect(reglages.filter((e) => c.reussi(e)).every((e) => e.caractere === id), c.consigne).toBe(true)
    }
  })

  it('CE QUE LA CONSIGNE DEMANDE EST CE QUE L’ÉCHIQUIER MONTRE', () => {
    const reglages = reglagesGenetique()
    const lire = (debut: string) => {
      const c = candidatsGenetique().find((k) => k.consigne.startsWith(debut))!
      return reglages.filter((e) => c.reussi(e)).map((e) => ecrireDescendance(e))
    }
    expect(new Set(lire('Pois : obtenez trois quarts'))).toEqual(new Set(['3/4 lisses · 1/4 ridées']))
    expect(new Set(lire('Souris : obtenez autant'))).toEqual(new Set(['1/2 grises · 1/2 blanches']))
    expect(new Set(lire('Belle-de-nuit : obtenez uniquement des fleurs roses'))).toEqual(new Set(['Toutes roses']))
    expect(new Set(lire('Belle-de-nuit : obtenez autant de fleurs rouges que de roses'))).toEqual(new Set(['1/2 rouges · 1/2 roses']))
    expect(new Set(lire('Belle-de-nuit : le parent 1 est rose'))).toEqual(new Set(['1/2 rouges · 1/2 roses']))
    expect(new Set(lire('Pois : le parent 2 est ridé'))).toEqual(new Set(['1/2 lisses · 1/2 ridées']))
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('genetique', candidatsGenetique()))
})

describe('la phrase en morceaux', () => {
  it('TRENTE PHRASES, TROIS PAR POINT DE GRAMMAIRE, DANS LES DEUX LANGUES', () => {
    expect(POINTS.length).toBe(10)
    expect(PHRASES.length).toBe(30)
    expect(new Set(PHRASES.map((p) => p.id)).size).toBe(30)
    for (const point of POINTS) expect(PHRASES.filter((p) => p.point === point.id).length, point.id).toBe(3)
    expect(POINTS.filter((p) => p.langue === 'fr').length).toBe(5)
    expect(POINTS.filter((p) => p.langue === 'en').length).toBe(5)
  })

  it('UNE PHRASE COMMENCE PAR UNE MAJUSCULE, FINIT PAR SA PONCTUATION, ET TIENT EN QUATRE À SIX MORCEAUX', () => {
    for (const p of PHRASES) {
      expect(p.morceaux.length, p.id).toBeGreaterThanOrEqual(4)
      expect(p.morceaux.length, p.id).toBeLessThanOrEqual(6)
      expect(p.morceaux[0]!, p.id).toMatch(/^\p{Lu}/u)
      expect(p.morceaux[p.morceaux.length - 1]!, p.id).toMatch(/[.?]$/)
      // Seul le premier morceau porte une majuscule de début de phrase, seul le dernier une ponctuation finale.
      expect(p.morceaux.slice(0, -1).some((m) => /[.?!]$/.test(m)), p.id).toBe(false)
      // Aucun morceau en double : deux boutons identiques ne se distingueraient pas.
      expect(new Set(p.morceaux).size, p.id).toBe(p.morceaux.length)
      // En français, une espace insécable devant « ? » ; en anglais, aucune.
      const fin = p.morceaux[p.morceaux.length - 1]!
      if (fin.endsWith('?')) expect(fin.endsWith('\u00a0?'), p.id).toBe(pointDe(p).langue === 'fr')
    }
  })

  it('LES MORCEAUX S’OFFRENT MÉLANGÉS, TOUJOURS DANS LE MÊME DÉSORDRE', () => {
    for (const p of PHRASES) {
      const ordre = melange(p)
      expect([...ordre].sort((x, y) => x - y), p.id).toEqual(p.morceaux.map((_, i) => i))
      expect(ordre.every((r, i) => r === i), p.id).toBe(false)
      expect(melange(p), p.id).toEqual(ordre)
    }
  })

  it('ON POSE, ON RETIRE, ET LA PHRASE SE LIT', () => {
    const id = 'fr-negation-1'
    let e = depart(id)
    expect(restants(e).length).toBe(5)
    e = poser(e, 0)
    e = poser(e, 2)
    expect(ecrire(e)).toBe('Les élèves pas encore')
    expect(poser(e, 2)).toBe(e)
    expect(poser(e, 9)).toBe(e)
    expect(restants(e)).not.toContain(2)
    e = retirer(e, 2)
    expect(retirer(e, 2)).toBe(e)
    expect(ecrire(e)).toBe('Les élèves')
    expect(complete(e)).toBe(false)
    expect(juste(e)).toBe(false)
  })

  it('UNE PHRASE COMPLÈTE MAIS MAL RANGÉE DIT COMBIEN DE MORCEAUX SONT À DÉPLACER', () => {
    let e = depart('fr-negation-1')
    for (const rang of [0, 2, 1, 3, 4]) e = poser(e, rang)
    expect(complete(e)).toBe(true)
    expect(juste(e)).toBe(false)
    expect(malPlaces(e)).toBe(2)
    expect(ecrire(e)).toBe('Les élèves pas encore n’ont fini leur devoir.')
  })

  it('CHAQUE PHRASE SE RECONSTRUIT, ET UN DÉFI NE SE RÉUSSIT QUE SUR SA PHRASE', () => {
    const candidats = candidatsPhrase()
    expect(new Set(candidats.map((c) => c.consigne)).size).toBe(30)
    for (const p of PHRASES) {
      const fin = resoudre(p.id)
      expect(juste(fin), p.id).toBe(true)
      expect(ecrire(fin), p.id).toBe(entiere(p))
      const reussis = candidats.filter((c) => c.reussi(fin))
      expect(reussis.map((c) => c.cible), p.id).toEqual([p.id])
      // Aucune phrase n'est juste en arrivant, ni dans l'ordre où ses morceaux s'offrent.
      expect(candidats.some((c) => c.reussi(depart(p.id))), p.id).toBe(false)
      let offerte = depart(p.id)
      for (const rang of melange(p)) offerte = poser(offerte, rang)
      expect(juste(offerte), p.id).toBe(false)
    }
    expect(candidats[0]!.consigne).toBe('Français, la négation : remettez en ordre la phrase qui commence par «\u00a0Les élèves\u00a0».')
    expect(candidats.find((c) => c.cible === 'en-question-1')!.consigne).toBe('Anglais, la question : remettez en ordre la phrase qui commence par «\u00a0Where\u00a0».')
    expect(entiere(PHRASES.find((p) => p.id === 'fr-question-1')!)).toBe('Pourquoi la rivière déborde-t-elle chaque année\u00a0?')
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('phrase', candidatsPhrase()))
})
