import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 8, le design de l’accueil de l’élève (29/12)', () => {
  const css = lire('../styles/app.css')

  it('LA BANDE VIOLETTE FONCÉE N’EST QUE CHEZ L’ÉLÈVE', () => {
    expect(lire('../screens/Famille.tsx')).toContain("className={eleve ? 'screen tb tb--bande' : 'screen tb'}")
    expect(css).toContain('main:has(> .tb--bande) {\n  overflow-x: clip;')
  })

  it('LES TUILES « JE ME PRÉPARE » PORTENT LEUR COULEUR', () => {
    expect(lire('../screens/Famille.tsx')).toContain('className="tuile-preparer" data-ton={t.ton}')
    for (const ton of ['violette', 'jaune', 'vert']) expect(css).toContain(`.tuile-preparer[data-ton='${ton}']`)
  })

  it('LE Q EN FILIGRANE, TROIS FOIS AU PLUS', () => {
    const fois = css.match(/mask: var\(--filigrane-q\)/g) ?? []
    expect(fois.length).toBeGreaterThan(0)
    expect(fois.length).toBeLessThanOrEqual(3)
  })
})
