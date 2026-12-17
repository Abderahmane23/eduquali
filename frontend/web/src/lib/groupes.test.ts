import { describe, expect, it } from 'vitest'

import type { Groupe } from '../api/server'
import { nomComplet, rangerGroupes, sousTitre } from './groupes'

const g = (id: string, name: string, autre: Partial<Groupe> = {}): Groupe => ({
  id,
  name,
  kind: 'MATIERE',
  sourceId: id,
  parentId: null,
  lastBody: null,
  lastAt: null,
  unread: 0,
  ...autre,
})

describe('les groupes de discussion', () => {
  const classeA = g('a', 'Terminale A', { kind: 'CLASSE_ECOLE' })
  const classeB = g('b', 'Terminale B', { kind: 'CLASSE_ECOLE' })
  const mathsA = g('ma', 'Mathématiques', { parentId: 'a', unread: 2 })
  const mathsB = g('mb', 'Mathématiques', { parentId: 'b' })

  it('chaque matière vient sous sa classe, en retrait', () => {
    const lignes = rangerGroupes([mathsA, classeA, classeB, mathsB])
    expect(lignes.map((l) => [l.groupe.id, l.profondeur])).toEqual([
      ['a', 0],
      ['ma', 1],
      ['b', 0],
      ['mb', 1],
    ])
  })

  it('les non-lus d’une matière remontent à sa classe', () => {
    const [a] = rangerGroupes([classeA, mathsA])
    expect(a.nonLus).toBe(2)
  })

  it('une matière sans sa classe remonte au premier niveau', () => {
    const lignes = rangerGroupes([mathsA])
    expect(lignes).toHaveLength(1)
    expect(lignes[0].profondeur).toBe(0)
  })

  it('dix « Mathématiques » se distinguent par leur classe', () => {
    const tous = [classeA, classeB, mathsA, mathsB]
    expect(nomComplet(mathsA, tous)).toBe('Terminale A · Mathématiques')
    expect(nomComplet(mathsB, tous)).toBe('Terminale B · Mathématiques')
  })

  it('une classe ne se présente pas comme un contrat', () => {
    expect(sousTitre('CLASSE_ECOLE')).not.toMatch(/contrat/)
    expect(sousTitre('MATIERE')).not.toMatch(/contrat/)
  })
})
