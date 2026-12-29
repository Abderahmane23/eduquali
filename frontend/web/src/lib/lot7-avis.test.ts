import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { noteLue } from '../components/AvisDuCours'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 7, les avis sur les cours (29/12)', () => {
  it('LA NOTE SE LIT À LA FRANÇAISE, UNE DÉCIMALE', () => {
    expect(noteLue(4.6)).toBe('4,6')
    expect(noteLue(5)).toBe('5')
  })

  it('LA FICHE D’UN COURS PORTE SES AVIS ; LES CARTES, LEUR MOYENNE', () => {
    const cours = lire('../screens/Courses.tsx')
    expect(cours).toContain('<AvisDuCours coursId={c.id} />')
    expect(cours).toContain('avisDesCours.notes(')
  })

  it('SEULES LES INITIALES SONT DITES, ET LE FORMULAIRE NE S’OUVRE QU’À QUI A ACHETÉ', () => {
    const avis = lire('../components/AvisDuCours.tsx')
    expect(avis).toContain('Seules vos initiales seront affichées.')
    expect(avis).toContain('{a.peutNoter && !modifier ? (')
    expect(avis).toContain('<strong>{un.initiales}</strong>')
  })

  it('L’ÉQUIPE RELIT AUSSI LES AVIS', () => {
    expect(lire('../admin/Publications.tsx')).toContain("AVIS: 'Avis',")
  })
})
