import { describe, expect, it } from 'vitest'

import { aEnvoyer, cleDuCompte, CLE_VISITEUR, jourDeLaCle, recentes, separer } from './faits'

describe('les défis gardés dans le téléphone', () => {
  it('UNE LISTE PAR COMPTE, ET UNE POUR LE VISITEUR', () => {
    expect(cleDuCompte(null)).toBe(CLE_VISITEUR)
    expect(cleDuCompte('u1')).toBe('labo-defis:u1')
    // Deux élèves sur le même téléphone ne partagent pas leurs coches.
    expect(cleDuCompte('u1')).not.toBe(cleDuCompte('u2'))
  })

  it('LE JOUR SE LIT DANS LA CLÉ', () => {
    expect(jourDeLaCle('ohm:2026-12-24-0')).toBe('2026-12-24')
    expect(jourDeLaCle('phrase:2026-12-24-4')).toBe('2026-12-24')
    // Les défis fixes d'avant le 21/12 n'ont pas de date.
    expect(jourDeLaCle('ohm:allumer')).toBeNull()
    expect(separer('ohm:2026-12-24-0')).toEqual({ labo: 'ohm', defi: '2026-12-24-0' })
    expect(separer('sans-labo')).toBeNull()
    expect(separer('ohm:')).toBeNull()
  })

  it('ON NE GARDE QUE LA VEILLE, LE JOUR ET LE LENDEMAIN', () => {
    const cles = ['ohm:2026-12-22-0', 'ohm:2026-12-23-1', 'pile:2026-12-24-2', 'pile:2026-12-24-2', 'ph:2026-12-25-0', 'ph:2026-12-26-0', 'ohm:allumer']
    expect(recentes(cles, '2026-12-24')).toEqual(['ohm:2026-12-23-1', 'pile:2026-12-24-2', 'ph:2026-12-25-0'])
    // Le passage d'un mois à l'autre, et d'une année à l'autre.
    expect(recentes(['ohm:2026-12-31-0'], '2027-01-01')).toEqual(['ohm:2026-12-31-0'])
    expect(recentes(['ohm:2026-12-30-0'], '2027-01-01')).toEqual([])
  })

  it('CE QUE LE SERVEUR NE CONNAÎT PAS LUI REPART, ET RIEN D’AUTRE', () => {
    const local = ['ohm:2026-12-24-0', 'pile:2026-12-24-1', 'ph:2026-12-20-0']
    // Réussi hors réseau : le serveur ne l'a pas, il repart.
    expect(aEnvoyer(local, ['ohm:2026-12-24-0'], '2026-12-24')).toEqual(['pile:2026-12-24-1'])
    // Tout est déjà crédité : rien ne repart, donc aucun double crédit demandé.
    expect(aEnvoyer(local, ['ohm:2026-12-24-0', 'pile:2026-12-24-1'], '2026-12-24')).toEqual([])
    // Un défi trop ancien ne repart pas : le serveur le refuserait.
    expect(aEnvoyer(['ph:2026-12-20-0'], [], '2026-12-24')).toEqual([])
  })
})
