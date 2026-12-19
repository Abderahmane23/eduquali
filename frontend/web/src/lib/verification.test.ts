import { describe, expect, it } from 'vitest'

import { mentionDeVerification } from './verification'

describe('la mention de vérification d’un professeur (19/12)', () => {
  it('ne dit que ce qui a été contrôlé', () => {
    expect(mentionDeVerification({ identity: true, diploma: true })).toBe(
      'Identité et diplôme vérifiés',
    )
    expect(mentionDeVerification({ identity: true, diploma: false })).toBe(
      'Identité vérifiée',
    )
    expect(mentionDeVerification({ identity: false, diploma: true })).toBe(
      'Diplôme vérifié',
    )
  })
})
