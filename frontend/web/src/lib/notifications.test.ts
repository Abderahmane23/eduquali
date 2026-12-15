import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { cheminDuSite, pastille } from './notifications'

const app = readFileSync('src/App.tsx', 'utf-8')
const serveur = readFileSync('../../backend/api/[[...route]].ts', 'utf-8')
const rappels = readFileSync('../../backend/api/_lib/rappels.ts', 'utf-8')

/** Les formes de chemin que l'application web sert. */
const routes = [...app.matchAll(/path="(\/[^"]*)"/g)].map(
  (m) => new RegExp(`^${m[1].replace(/:[a-zA-Z]+/g, '[^/]+')}$`),
)

describe('une notification mène quelque part', () => {
  it('TOUT CHEMIN ÉCRIT PAR LE SERVEUR S’OUVRE SUR LE SITE', () => {
    /*
     * Le serveur écrit le chemin de l'application mobile. Un lien qui ne mène
     * nulle part est pire qu'absent : on le touche, rien ne se passe, et le
     * cours commence sans l'élève.
     */
    const ecrits = [...(serveur + rappels).matchAll(/route:\s*`(\/[^`]+)`/g)].map((m) =>
      m[1].replace(/\$\{[^}]+\}/g, 'x1'),
    )
    expect(ecrits.length).toBeGreaterThanOrEqual(3)
    for (const chemin of ecrits) {
      const cible = cheminDuSite(chemin)
      expect(cible, chemin).not.toBeNull()
      expect(routes.some((r) => r.test(cible!)), `${chemin} → ${cible}`).toBe(true)
    }
  })

  it('les chemins traduits existent aussi', () => {
    for (const chemin of [
      '/teacher/identity',
      '/teacher/tests',
      '/teacher/applications',
      '/teacher/offers',
      '/institution/jobs',
      '/institution/promotions',
      '/discussions',
    ]) {
      const cible = cheminDuSite(chemin)
      expect(routes.some((r) => r.test(cible!)), chemin).toBe(true)
    }
  })

  it('un chemin inconnu ne devient pas un lien', () => {
    expect(cheminDuSite('/teacher/quelque-chose')).toBeNull()
    expect(cheminDuSite('https://ailleurs.test')).toBeNull()
    expect(cheminDuSite('//ailleurs.test/salle')).toBeNull()
    expect(cheminDuSite(null)).toBeNull()
  })

  it('le compte reste lisible', () => {
    expect(pastille(3)).toBe('3')
    expect(pastille(42)).toBe('9+')
  })

  it('la cloche est sur chaque écran connecté, et dit son compte', () => {
    expect(app).toContain('<Cloche />')
    const cloche = readFileSync('src/components/Cloche.tsx', 'utf-8')
    expect(cloche).toContain('className="sr-only"')
    // Un onglet oublié n'interroge pas le serveur toute la nuit.
    expect(cloche).toContain("document.visibilityState !== 'visible'")
  })
})
