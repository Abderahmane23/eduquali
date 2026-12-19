import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { lireLaProvenance, noterLaProvenance, oublierLaProvenance } from './provenance'

function faux(): Storage {
  const v = new Map<string, string>()
  return {
    get length() {
      return v.size
    },
    clear: () => v.clear(),
    getItem: (k) => v.get(k) ?? null,
    key: (i) => [...v.keys()][i] ?? null,
    removeItem: (k) => {
      v.delete(k)
    },
    setItem: (k, x) => {
      v.set(k, x)
    },
  }
}

describe('la provenance d’un visiteur (19/12)', () => {
  beforeEach(() => vi.stubGlobal('localStorage', faux()))
  afterEach(() => vi.unstubAllGlobals())

  it('retient le code et la source du premier passage', () => {
    noterLaProvenance('?ref=AB12CD34&source=WhatsApp')
    expect(lireLaProvenance()).toEqual({ code: 'AB12CD34', source: 'whatsapp' })
  })

  it('un second lien n’efface pas le premier', () => {
    noterLaProvenance('?ref=PREMIER')
    noterLaProvenance('?ref=SECOND&utm_source=facebook')
    expect(lireLaProvenance()).toEqual({ code: 'PREMIER', source: 'facebook' })
  })

  it('s’oublie une fois rattachée au compte', () => {
    noterLaProvenance('?source=tiktok')
    oublierLaProvenance()
    expect(lireLaProvenance()).toEqual({})
  })
})
