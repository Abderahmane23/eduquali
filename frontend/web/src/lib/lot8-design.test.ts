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

  it('LES TUILES « JE ME PRÉPARE » SONT TOUTES VIOLETTES (30/12)', () => {
    // Le vert veut dire « favorable » : il ne décore plus une tuile.
    const famille = lire('../screens/Famille.tsx')
    expect(famille).toContain('className="tuile-preparer" data-ton={t.ton}')
    expect(famille).not.toMatch(/ton: '(jaune|vert)'/)
    expect(css).toContain(".tuile-preparer[data-ton='violette']")
    expect(css).not.toContain(".tuile-preparer[data-ton='vert']")
  })

  it('LE Q EN FILIGRANE EST RETIRÉ (30/12, REVUE)', () => {
    // Un décor qui chevauchait le titre d'un écran vide.
    expect(css).not.toContain('--filigrane-q')
  })
})
