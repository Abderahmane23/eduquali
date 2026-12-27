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
    // 27/12, soir : la carte, « Maintenant », l'après-séance, « Je me prépare »,
    // « Continuer », les cours ; puis la colonne : les séances, la question du
    // jour, mes cours. Sur un téléphone, `order` les intercale.
    const ordre = ['<CarteDeLEleve', '<Maintenant', '<ApresLaSeance />', '<JeMePrepare', '<Continuer', '<PourVotreClasse', '<AgendaEleve', '<QuestionDuJour />', '<MesCoursAchetes']
    const places = ordre.map((m) => a.indexOf(m))
    places.forEach((p, i) => expect(p, ordre[i]).toBeGreaterThan(-1))
    expect([...places].sort((x, y) => x - y)).toEqual(places)
    expect(a).not.toContain('ParQuoiCommencer')
    // Prochaine séance et dernière séance : hors du compte de l'élève (20/12) ;
    // les cours reviennent sous « Cours disponibles » (27/12), sans classement.
    // Il n'existe plus de compte de parent : l'accueil est celui de l'élève,
    // sans podium. « Reprendre » est devenu « Continuer ».
    expect(a).not.toContain('podium')
    expect(a).toContain("action: 'Reprendre l’examen'")
    expect(a).toContain("action: 'Reprendre le cours'")
  })

  it('le bouton « + » garde sa place sous le contenu', () => {
    expect(lire('src/styles/app.css')).toMatch(/\.screen:has\(\.ajout\) \{\s*padding-bottom:/)
  })
})
