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
    const ordre = ['<Reprendre moi={moi}', '<MaSemaine />', '<QuestionDuJour />', '<ApresLaSeance />', '<h2 className="section-title">En direct']
    const places = ordre.map((m) => a.indexOf(m))
    places.forEach((p, i) => expect(p, ordre[i]).toBeGreaterThan(-1))
    expect([...places].sort((x, y) => x - y)).toEqual(places)
    expect(a).not.toContain('ParQuoiCommencer')
    // Quiz, prochaine séance, cours à découvrir et dernière séance : hors du
    // compte de l'élève (20/12).
    expect(a).toContain("{session?.role !== 'STUDENT' && (")
  })

  it('le bouton « + » garde sa place sous le contenu', () => {
    expect(lire('src/styles/app.css')).toMatch(/\.screen:has\(\.ajout\) \{\s*padding-bottom:/)
  })
})
