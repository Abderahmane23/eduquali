import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  JOURS_DE_SESSION,
  daterSiBesoin,
  oublier,
  retenir,
  seSouvient,
  sessionExpiree,
  stockage,
  stockageDeSession,
} from './souvenir'

/** Un stockage en mémoire, comme celui du navigateur. */
function faux(): Storage {
  const valeurs = new Map<string, string>()
  return {
    get length() {
      return valeurs.size
    },
    clear: () => valeurs.clear(),
    getItem: (cle) => valeurs.get(cle) ?? null,
    key: (i) => [...valeurs.keys()][i] ?? null,
    removeItem: (cle) => {
      valeurs.delete(cle)
    },
    setItem: (cle, valeur) => {
      valeurs.set(cle, valeur)
    },
  }
}

const JOUR = 24 * 60 * 60 * 1000

describe('« Se souvenir de moi » (19/12)', () => {
  let appareil: Storage
  let onglet: Storage

  beforeEach(() => {
    appareil = faux()
    onglet = faux()
    vi.stubGlobal('localStorage', appareil)
    vi.stubGlobal('sessionStorage', onglet)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('COCHÉ PAR DÉFAUT : la session reste sur l’appareil', () => {
    expect(seSouvient()).toBe(true)
    expect(stockage()).toBe(appareil)
  })

  it('décoché, la session part avec l’onglet', () => {
    retenir(false)
    expect(stockage()).toBe(onglet)
    stockageDeSession.setItem('sb-x-auth-token', 'jeton')
    expect(onglet.getItem('sb-x-auth-token')).toBe('jeton')
    expect(appareil.getItem('sb-x-auth-token')).toBeNull()
  })

  it('LA SESSION EXPIRE APRÈS TROIS JOURS, comptés depuis la connexion', () => {
    expect(JOURS_DE_SESSION).toBe(3)
    const connexion = Date.UTC(2026, 11, 19, 8)
    retenir(true, connexion)
    expect(sessionExpiree(connexion + 2 * JOUR)).toBe(false)
    expect(sessionExpiree(connexion + 3 * JOUR - 1000)).toBe(false)
    expect(sessionExpiree(connexion + 3 * JOUR + 1000)).toBe(true)
  })

  it('une session ouverte avant la règle prend sa date, sans être coupée', () => {
    expect(sessionExpiree()).toBe(false)
    const maintenant = Date.UTC(2026, 11, 19, 8)
    daterSiBesoin(maintenant)
    expect(sessionExpiree(maintenant + 4 * JOUR)).toBe(true)
  })

  it('la déconnexion efface le jeton des deux côtés', () => {
    appareil.setItem('sb-x-auth-token', 'a')
    onglet.setItem('sb-x-auth-token', 'b')
    stockageDeSession.removeItem('sb-x-auth-token')
    expect(appareil.getItem('sb-x-auth-token')).toBeNull()
    expect(onglet.getItem('sb-x-auth-token')).toBeNull()
    retenir(true)
    oublier()
    expect(sessionExpiree(Date.now() + 10 * JOUR)).toBe(false)
  })
})
