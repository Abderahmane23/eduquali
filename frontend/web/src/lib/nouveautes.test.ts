import { describe, expect, it } from 'vitest'

import { nouveaux } from './nouveautes'

describe('les cours nouveaux depuis la dernière visite (19/12)', () => {
  const cours = [
    { id: 'a', createdAt: '2026-12-10T10:00:00Z' },
    { id: 'b', createdAt: '2026-12-18T10:00:00Z' },
    { id: 'c', createdAt: '2026-12-19T09:00:00Z' },
  ]

  it('compte ceux créés après la visite d’avant', () => {
    const depuis = Date.parse('2026-12-15T00:00:00Z')
    expect(nouveaux(cours, depuis).map((c) => c.id)).toEqual(['b', 'c'])
  })

  it('ne dit rien à la première visite', () => {
    expect(nouveaux(cours, null)).toEqual([])
  })
})
