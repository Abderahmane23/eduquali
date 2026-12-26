import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { AUTRES, compteDe, matiereRetenue, ordreDesTitres, ranger, type Etat } from './rangement'

/*
 * « Pour que les exercices soient ordonnés et bien rangés » (23/12).
 *
 * Avant : l'ordre du serveur. La philosophie entre deux examens de
 * mathématiques, un examen noté entre deux à passer, « n° 10 » avant « n° 2 ».
 */

const MATIERES = [
  { id: 'sub_math', name: 'Mathématiques' },
  { id: 'sub_phys', name: 'Physique' },
  { id: 'sub_fran', name: 'Français' },
]

const ex = (titre: string, matiere: string | null, etat: Etat) => ({ titre, matiere, etat })
const lire = (e: { titre: string; matiere: string | null; etat: Etat }) => e

describe('le rangement des exercices', () => {
  it('UNE SECTION PAR MATIÈRE, DANS L’ORDRE DU RÉFÉRENTIEL, ET « AUTRES » À LA FIN', () => {
    const groupes = ranger(
      [ex('Dissertation', 'sub_fran', 'afaire'), ex('Sans matière', null, 'afaire'), ex('Ohm', 'sub_phys', 'afaire'), ex('Radicaux', 'sub_math', 'afaire')],
      lire,
      MATIERES,
    )
    expect(groupes.map((g) => g.nom)).toEqual(['Mathématiques', 'Physique', 'Français', 'Autres'])
    expect(groupes.at(-1)?.cle).toBe(AUTRES)
  })

  it('DANS UNE SECTION : EN COURS, PUIS À FAIRE, PUIS FAIT', () => {
    const [maths] = ranger(
      [ex('C', 'sub_math', 'fait'), ex('B', 'sub_math', 'afaire'), ex('A', 'sub_math', 'cours'), ex('D', 'sub_math', 'afaire')],
      lire,
      MATIERES,
    )
    expect(maths?.elements.map((e) => e.titre)).toEqual(['A', 'B', 'D', 'C'])
    expect(maths?.aFaire).toBe(3)
    expect(maths?.faits).toBe(1)
  })

  it('« N° 2 » PASSE AVANT « N° 10 », ET LA CASSE NE COMPTE PAS', () => {
    expect(ordreDesTitres('BAC blanc n° 2', 'BAC blanc n° 10')).toBeLessThan(0)
    expect(ordreDesTitres('élan', 'Zèbre')).toBeLessThan(0)
    const [maths] = ranger(
      [ex('Trigonométrie n° 10', 'sub_math', 'afaire'), ex('Trigonométrie n° 2', 'sub_math', 'afaire')],
      lire,
      MATIERES,
    )
    expect(maths?.elements.map((e) => e.titre)).toEqual(['Trigonométrie n° 2', 'Trigonométrie n° 10'])
  })

  it('UNE FICHE PORTE LE NOM DE SA MATIÈRE : ELLE RETROUVE SA SECTION', () => {
    const groupes = ranger(
      [ex('Dérivation', 'Mathématiques', 'afaire'), ex('La pile', 'Chimie', 'afaire'), ex('Notes', '', 'afaire'), ex('Complexes', 'mathématiques ', 'afaire')],
      lire,
      MATIERES,
    )
    expect(groupes.map((g) => [g.nom, g.elements.length])).toEqual([
      ['Mathématiques', 2],
      // Hors référentiel : elle garde son nom, après les matières connues.
      ['Chimie', 1],
      ['Autres', 1],
    ])
  })

  it('SANS RÉFÉRENTIEL, TOUT VA SOUS « AUTRES » : L’ÉCRAN N’EN FAIT PAS UNE SECTION', () => {
    const groupes = ranger([ex('A', 'sub_math', 'afaire'), ex('B', 'sub_phys', 'fait')], lire, [])
    expect(groupes.map((g) => g.cle)).toEqual([AUTRES])
    const ecran = readFileSync('src/components/Rangement.tsx', 'utf-8')
    expect(ecran).toContain('groupes.length === 1 && groupes[0]?.cle === AUTRES')
    expect(ecran).toContain('if (groupes.length < 2) return null')
  })

  it('À ÉTAT ÉGAL, L’ÉCRAN PEUT DÉPARTAGER : LES FICHES LES PLUS RÉCENTES D’ABORD', () => {
    const fiches = [
      { titre: 'A', matiere: 'Mathématiques', etat: 'afaire' as Etat, creeLe: '2026-12-01' },
      { titre: 'B', matiere: 'Mathématiques', etat: 'afaire' as Etat, creeLe: '2026-12-20' },
    ]
    const [maths] = ranger(fiches, (f) => f, MATIERES, (a, b) => Date.parse(b.creeLe) - Date.parse(a.creeLe))
    expect(maths?.elements.map((f) => f.titre)).toEqual(['B', 'A'])
  })

  it('UNE MATIÈRE QUI N’EST PLUS DANS LA LISTE NE FILTRE PLUS RIEN', () => {
    const groupes = ranger([ex('A', 'sub_math', 'afaire')], lire, MATIERES)
    expect(matiereRetenue(groupes, 'sub_math')).toBe('sub_math')
    // La philosophie choisie pour le BAC n'existe pas au BEPC : on montre tout.
    expect(matiereRetenue(groupes, 'sub_philo')).toBe('')
    expect(matiereRetenue(groupes, null)).toBe('')
  })

  it('LE COMPTE D’UNE SECTION DIT CE QU’IL RESTE', () => {
    const mots = { fait: 'passé', faits: 'passés' }
    expect(compteDe({ aFaire: 2, faits: 0 }, mots)).toBe('2 à faire')
    expect(compteDe({ aFaire: 2, faits: 3 }, mots)).toBe('2 à faire sur 5')
    expect(compteDe({ aFaire: 0, faits: 1 }, mots)).toBe('1 passé')
    expect(compteDe({ aFaire: 0, faits: 4 }, mots)).toBe('4 passés')
  })
})

describe('les trois sous-onglets se rangent de la même façon', () => {
  const lireEcran = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')

  it('EXAMENS, QUIZ ET FICHES PASSENT PAR LES MÊMES SECTIONS ET LE MÊME MENU', () => {
    for (const ecran of ['screens/Examens.tsx', 'screens/Quiz.tsx', 'screens/MesFiches.tsx']) {
      const source = lireEcran(ecran)
      expect(source, ecran).toContain('<FiltreMatiere groupes={groupes} matiere={matiere} onChoisir={choisir} />')
      expect(source, ecran).toContain('<Sections')
      expect(source, ecran).toContain('groupes={visibles}')
      expect(source, ecran).toContain('= ranger(')
    }
  })

  it('UN EXAMEN COMMENCÉ PASSE DEVANT, UN EXAMEN NOTÉ DERRIÈRE', () => {
    expect(lireEcran('screens/Examens.tsx')).toContain(
      "etat: e.termine && e.note !== null ? 'fait' : e.commence ? 'cours' : 'afaire',",
    )
    expect(lireEcran('screens/Quiz.tsx')).toContain("etat: q.passe ? 'fait' : 'afaire'")
  })

  it('LE CHOIX RESTE DANS L’ADRESSE : ON RETROUVE LA LISTE EN REVENANT', () => {
    const rangement = lireEcran('components/Rangement.tsx')
    expect(rangement).toContain("params.get('matiere')")
    expect(rangement).toContain('setParams(suite, { replace: true })')
    const examens = lireEcran('screens/Examens.tsx')
    expect(examens).toContain("params.get('examen')")
    expect(examens).toContain("suite.set('examen', suivant)")
  })

  it('SUR UN ÉCRAN LARGE, LES MATIÈRES SE POSENT CÔTE À CÔTE ; LE MENU NE GRANDIT PAS EN HAUTEUR', () => {
    const css = readFileSync('src/styles/app.css', 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(lireEcran('components/Rangement.tsx')).toContain("groupes.length > 1 ? ' rangement--colonnes' : ''")
    expect(css).toMatch(/\.rangement--colonnes \{\s*display: grid;\s*grid-template-columns: repeat\(auto-fill, minmax\(18rem, 1fr\)\);/)
    // `flex` seulement dans la barre : dans une pile, il étirait le menu de 230 px.
    expect(css).toMatch(/\n\.rangement__filtre \{\s*width: 100%;\s*\}/)
    expect(css).toContain('.rangement__barre > .rangement__filtre {')
  })

  it('LES SECTIONS ATTENDENT LE RÉFÉRENTIEL : LA LISTE NE SE RANGE PAS SOUS LES YEUX', () => {
    expect(lireEcran('screens/Examens.tsx')).toContain('{charge ? null : (')
    expect(lireEcran('screens/Quiz.tsx')).toContain('if (liste.loading || charge) return <Skeleton />')
    // `restantes` : les fiches, moins celles qu'on vient de supprimer (lot 6).
    expect(lireEcran('screens/MesFiches.tsx')).toContain('{!charge && liste.data && restantes.length > 0 ? (')
  })
})
