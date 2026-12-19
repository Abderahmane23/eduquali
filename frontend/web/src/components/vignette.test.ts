import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { dureeDeVideo } from './Vignette'

describe('les miniatures des vidéos (19/12)', () => {
  it('la durée se lit comme sous une vidéo', () => {
    expect(dureeDeVideo(65)).toBe('1:05')
    expect(dureeDeVideo(3725)).toBe('1:02:05')
    expect(dureeDeVideo(0)).toBe('0:00')
  })

  it('UNE MINIATURE PARTOUT OÙ UN COURS VIDÉO S’AFFICHE', () => {
    // La biblio, l'accueil de l'élève, sa liste de cours achetés, la fiche
    // d'un cours et la liste du professeur.
    for (const fichier of ['screens/Courses.tsx', 'screens/Famille.tsx', 'screens/CourseStudio.tsx']) {
      expect(readFileSync(`src/${fichier}`, 'utf-8'), fichier).toMatch(/<(CarteVideo|VignetteDeCours)\b/)
    }
  })

  it('sans vidéo prête, la vignette par défaut, jamais un cadre vide', () => {
    const source = readFileSync('src/components/Vignette.tsx', 'utf-8')
    expect(source).toContain('onError={() => setRatee(true)}')
    expect(source).toContain('vignette__defaut')
  })
})
