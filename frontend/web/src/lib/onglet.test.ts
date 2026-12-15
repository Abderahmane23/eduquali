import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

import { AdresseRefusee, ouvrirDansUnOnglet } from './onglet'

/** Un onglet, juste assez pour voir ce qu'on lui fait. */
function faux() {
  const onglet = {
    opener: {} as unknown,
    ferme: false,
    adresse: '',
    location: { replace: (url: string) => void (onglet.adresse = url) },
    close: () => void (onglet.ferme = true),
  }
  return onglet
}

describe('ouvrir un document acheté', () => {
  it('L’ONGLET S’OUVRE DANS LE GESTE, avant la réponse du serveur', async () => {
    // Après l'attente, le navigateur le prend pour une fenêtre surgissante et
    // ne l'ouvre pas, sans rien dire.
    const ordre: string[] = []
    const onglet = faux()
    const r = await ouvrirDansUnOnglet(
      async () => {
        ordre.push('demande')
        return 'https://fichiers.test/fiche.pdf'
      },
      () => {
        ordre.push('onglet')
        return onglet as unknown as Window
      },
    )
    expect(ordre).toEqual(['onglet', 'demande'])
    expect(r).toEqual({ ouvert: true })
    expect(onglet.adresse).toBe('https://fichiers.test/fiche.pdf')
    expect(onglet.opener).toBeNull()
  })

  it('un onglet refusé rend l’adresse, pour un second geste', async () => {
    const r = await ouvrirDansUnOnglet(async () => 'https://x.test/a', () => null)
    expect(r).toEqual({ ouvert: false, url: 'https://x.test/a' })
  })

  it('UN LIEN QUI EXÉCUTERAIT DU CODE NE S’OUVRE PAS', async () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', ' vbscript:x']) {
      const onglet = faux()
      await expect(
        ouvrirDansUnOnglet(async () => url, () => onglet as unknown as Window),
      ).rejects.toBeInstanceOf(AdresseRefusee)
      expect(onglet.adresse).toBe('')
      expect(onglet.ferme).toBe(true)
    }
  })

  it('un refus du serveur ferme l’onglet vide, et se dit', async () => {
    const onglet = faux()
    const demander = vi.fn().mockRejectedValue(new Error('Ce document fait partie du cours.'))
    await expect(
      ouvrirDansUnOnglet(demander, () => onglet as unknown as Window),
    ).rejects.toThrow('fait partie du cours')
    expect(onglet.ferme).toBe(true)
  })
})

describe('le document est payé avant d’être ouvert', () => {
  it('LE SERVEUR EXIGE UN ACHAT PAYÉ, pas seulement demandé', () => {
    const serveur = readFileSync('../../backend/api/[[...route]].ts', 'utf-8')
    const debut = serveur.indexOf("app.get('/courses/items/:id/resource'")
    const route = serveur.slice(debut, serveur.indexOf('app.', debut + 10))
    expect(route).toMatch(/from\('course_purchases'\)[\s\S]*?\.eq\('status', 'PAID'\)/)
  })

  it('le lecteur n’éteint plus les documents', () => {
    const ecran = readFileSync('src/screens/CoursePlayer.tsx', 'utf-8')
    expect(ecran).not.toContain('disabled={!lisible}')
    expect(ecran).toContain('ouvrirDansUnOnglet(')
  })
})
