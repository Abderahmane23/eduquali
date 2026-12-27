import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(chemin, 'utf-8')

describe('les réussites et l’accueil de l’élève (20/12)', () => {
  it('LA FÊTE AUX VRAIES RÉUSSITES, ET AU PASSAGE POUR UN PAIEMENT', () => {
    expect(lire('src/screens/Quiz.tsx')).toMatch(/await quizApi\.publier\(quizId\)\s*setPublie\(true\)\s*void celebrer\(\)/)
    expect(lire('src/screens/Shop.tsx')).toMatch(/await boutique\.echanger\(lot\.id\)\s*void celebrer\(\)/)
    expect(lire('src/screens/Live.tsx')).toContain("useFeteAuPassage(suivi?.status === 'PAID')")
    expect(lire('src/screens/MesOlympiades.tsx')).toContain('void celebrer()')
    expect(lire('src/components/MaSemaine.tsx')).toContain('Nouveau badge')
  })

  it('RIEN NE BOUGE QUAND LE SYSTÈME DEMANDE MOINS D’ANIMATIONS', () => {
    const r = lire('src/components/Reussite.tsx')
    expect(r).toContain("matchMedia('(prefers-reduced-motion: reduce)')")
    expect(r.match(/if \(moinsDAnimations\(\)\)/g)?.length).toBeGreaterThanOrEqual(2)
    expect(r).toContain("await import('canvas-confetti')")
  })

  it('L’ACCUEIL, DU PLUS URGENT AU MOINS URGENT', () => {
    const a = lire('src/screens/Famille.tsx')
    // Le croquis du 27/12 : la carte de l'élève (avec « Reprendre »), les cours, « Je me prépare », puis la semaine.
    const ordre = ['<CarteDeLEleve', 'aria-label="Cours disponibles"', 'aria-label="Je me prépare"', '<MaSemaine />', '<QuestionDuJour />', '<ApresLaSeance />']
    const places = ordre.map((m) => a.indexOf(m))
    places.forEach((p, i) => expect(p, ordre[i]).toBeGreaterThan(-1))
    expect([...places].sort((x, y) => x - y)).toEqual(places)
    expect(a).not.toContain('ParQuoiCommencer')
    // Prochaine séance et dernière séance : hors du compte de l'élève (20/12) ;
    // les cours reviennent sous « Cours disponibles » (27/12), sans classement.
    expect(a).toContain("{session?.role !== 'STUDENT' && (")
    expect(a).toContain('{eleve ? null : podium}')
    expect(lire('src/components/CarteDeLEleve.tsx')).toContain('<Reprendre moi={moi} epreuveDite={epreuveDite} enLigne />')
  })

  it('le bouton « + » garde sa place sous le contenu', () => {
    expect(lire('src/styles/app.css')).toMatch(/\.screen:has\(\.ajout\) \{\s*padding-bottom:/)
  })
})
