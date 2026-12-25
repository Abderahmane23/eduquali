import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { argument, candidatsComplexes, ecrireArgument, huitiemes } from './labos/complexes.regles'
import { candidatsOptique, image } from './labos/optique.regles'
import { POINTS } from './labos/phrase.regles'
import { candidatsStats } from './labos/stats.regles'
import { candidatsTangente, local } from './labos/tangente.regles'

/*
 * Ce qu'un élève verrait de faux (revue du 24/12, lot 2).
 *
 * Cinq défauts trouvés par la revue de code et la revue des textes : une
 * consigne qui demandait autre chose que ce que le labo validait, ou un
 * affichage faux. Chaque épreuve garde le cas précis qui a été signalé.
 */
describe('ce qu’un élève verrait de faux', () => {
  it('PLAN COMPLEXE : UN RÉEL NÉGATIF A POUR ARGUMENT π, MÊME ATTEINT PAR LE BAS', () => {
    // `Math.round(-0.3)` rend −0 : c'est ce que le glisser donnait sur l'axe, en venant du bas.
    const parLeBas = { a: -3, b: -0 }
    expect(argument(parLeBas)).toBe(180)
    expect(huitiemes(parLeBas)).toBe(4)
    expect(ecrireArgument(parLeBas)).toBe('π')
    const defi = candidatsComplexes().find((c) => c.consigne === 'Placez le point z d’argument π et de module 3.')!
    expect(defi.reussi(parLeBas)).toBe(true)
    expect(defi.reussi({ a: -3, b: 0 })).toBe(true)
    // Et le glisser ne laisse plus passer de zéro négatif.
    for (const vue of ['Complexes', 'Droites']) {
      expect(readFileSync(`src/labo/labos/${vue}.tsx`, 'utf-8'), vue).toContain('Math.max(-BORNE, Math.min(BORNE, v)) + 0')
    }
  })

  it('TANGENTE : SUR x³ ÷ 3 − x, L’EXTREMUM EST « LOCAL »', () => {
    // La tangente est horizontale en x = −1, mais la courbe monte plus haut en x = 3.
    expect(local({ fonction: 'cube', x0: -1 })).toBe(true)
    expect(local({ fonction: 'cube', x0: 1 })).toBe(true)
    // Sur une parabole, le sommet est bien le point le plus haut, ou le plus bas.
    expect(local({ fonction: 'bosse', x0: 1 })).toBe(false)
    expect(local({ fonction: 'carre', x0: 0 })).toBe(false)
    expect(local({ fonction: 'carre', x0: 2 })).toBe(false)
    const consignes = candidatsTangente().map((c) => c.consigne)
    expect(consignes).toContain('Sur f(x) = x³ ÷ 3 − x, placez-vous au maximum local de la courbe.')
    expect(consignes).toContain('Sur f(x) = x³ ÷ 3 − x, placez-vous au minimum local de la courbe.')
    expect(consignes).toContain('Sur f(x) = −0,5x² + x + 2, placez-vous au maximum de la courbe.')
    expect(consignes).toContain('Sur f(x) = 0,5x² − 2, placez-vous au minimum de la courbe.')
    // L'écran dit le même mot que la consigne.
    expect(readFileSync('src/labo/labos/Tangente.tsx', 'utf-8')).toContain("local(etat) ? '$1 local.' : '$1.'")
  })

  it('NOTES : LA CONSIGNE DIT « AU MOINS 5 ÉLÈVES » QUAND LE LABO L’EXIGE', () => {
    // La classe 8, 12, 12, 12 : moyenne 11, médiane 12, mode 12. Elle répondait au texte, pas au labo.
    const quatre = { effectifs: [1, 0, 3, 0, 0] }
    for (const c of candidatsStats()) {
      // Refusée à quatre élèves : la consigne doit donc donner un effectif.
      const exigeUnEffectif = !c.reussi(quatre) && /moyenne|médiane|fréquente|classe a/.test(c.consigne)
      if (exigeUnEffectif) expect(c.consigne, c.consigne).toMatch(/au moins (\d+|dix) élèves|classe de \d+ élèves/)
    }
    const consignes = candidatsStats().map((c) => c.consigne)
    expect(consignes).toContain('Composez une classe d’au moins 5 élèves dont la moyenne est 11 et la médiane 12.')
    expect(consignes).toContain('Faites de 12 la note la plus fréquente, dans une classe d’au moins 5 élèves dont la moyenne est 11.')
    expect(consignes.some((c) => c.startsWith('Composez une classe dont'))).toBe(false)
    // À quatre élèves, plus aucune consigne ne se valide, et aucune ne le laisse croire.
    expect(candidatsStats().some((c) => c.reussi(quatre))).toBe(false)
    // Deux notes à égalité : la série a plusieurs modes, pas aucun. La phrase
    // vit dans les règles depuis le 25/12 (une ligne par valeur).
    const regles = readFileSync('src/labo/labos/stats.regles.ts', 'utf-8')
    expect(regles).toContain('La note la plus fréquente. Ici, plusieurs notes sont à égalité.')
    expect(regles).not.toContain('pas de mode')
    expect(readFileSync('src/labo/labos/Stats.tsx', 'utf-8')).not.toContain('pas de mode')
  })

  it('LENTILLE : « UNE IMAGE RÉELLE À 15 CM », PUISQUE L’IMAGE VIRTUELLE À 15 CM EST REFUSÉE', () => {
    // Focale 10 cm, objet à 6 cm : une image virtuelle à 15 cm, que la consigne ne valide pas.
    const loupe = { f: 10, d: 6 }
    const vue = image(loupe)
    expect(vue.genre).toBe('virtuelle')
    expect(vue.genre === 'virtuelle' && Math.round(vue.distance)).toBe(15)
    const defi = candidatsOptique().find((c) => c.consigne === 'Avec la lentille de 10 cm de focale, formez une image réelle à 15 cm de la lentille.')!
    expect(defi).toBeDefined()
    expect(defi.reussi(loupe)).toBe(false)
    expect(defi.reussi({ f: 10, d: 30 })).toBe(true)
    expect(candidatsOptique().some((c) => /formez l’image à \d+ cm/.test(c.consigne))).toBe(false)
  })

  it('FORMULES : LA DIVISION PORTE SUR TOUT LE DÉNOMINATEUR', () => {
    // « ÷ 2g » se lit « divisé par 2, puis multiplié par g ».
    const sources = [
      ...readdirSync('src/labo/labos').filter((f) => !f.includes('.test.')).map((f) => `src/labo/labos/${f}`),
      'src/labo/defis.ts',
      'src/labo/LaboTableau.tsx',
    ]
    for (const fichier of sources) {
      expect(readFileSync(fichier, 'utf-8'), fichier).not.toMatch(/÷ 2[a-zA-Z]/)
    }
    expect(readFileSync('src/labo/labos/projectile.regles.ts', 'utf-8')).toContain('H = v² × sin²θ ÷ (2g)')
    expect(readFileSync('src/labo/labos/complexes.regles.ts', 'utf-8')).toContain('z = (−b ± i√(−Δ)) ÷ (2a)')
    expect(readFileSync('src/labo/defis.ts', 'utf-8')).toContain('x = −b ÷ (2a)')
  })

  it('GRAMMAIRE : LE PRONOM REPREND LE SUJET, PAS LE VERBE', () => {
    const interrogation = POINTS.find((p) => p.id === 'fr-question')!
    expect(interrogation.regle).toContain('le verbe et le pronom qui reprend le sujet')
    expect(interrogation.regle).not.toContain('le verbe repris par un pronom')
    // Chaque phrase de la règle tient sous vingt mots.
    for (const phrase of interrogation.regle.split('. ')) expect(phrase.split(/\s+/).length).toBeLessThanOrEqual(20)
  })

  it('UN IMAGINAIRE PUR A UNE PARTIE RÉELLE, ET ELLE EST NULLE', () => {
    const indices = candidatsComplexes().map((c) => c.indice)
    expect(indices).toContain('La partie réelle d’un imaginaire pur est nulle : il est sur l’axe vertical.')
    expect(indices).toContain('La partie imaginaire d’un réel est nulle : il est sur l’axe horizontal.')
    expect(indices.some((i) => /n’a pas de partie/.test(i))).toBe(false)
    // Avec a = 0 et b = 0, la droite est l'axe lui-même.
    // La phrase vit avec les autres mots du labo depuis le 25/12.
    expect(readFileSync('src/labo/explications.ts', 'utf-8')).toContain('Une droite horizontale, confondue avec l’axe des abscisses.')
  })
})
