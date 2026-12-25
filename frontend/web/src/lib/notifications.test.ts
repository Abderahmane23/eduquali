import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { actionDe, cheminDuSite, pastille } from './notifications'

const app = readFileSync('src/App.tsx', 'utf-8')
const serveur = readFileSync('../../backend/api/[[...route]].ts', 'utf-8')
const rappels = readFileSync('../../backend/api/_lib/rappels.ts', 'utf-8')
const relances = readFileSync('../../backend/api/_lib/relances.ts', 'utf-8')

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

  it('LES CHEMINS ÉCRITS ENTRE APOSTROPHES AUSSI : RELANCES, RAPPORT, DOSSIER, ÉTABLISSEMENT', () => {
    /*
     * L'épreuve du dessus ne lit que les chemins entre accents graves. Les
     * relances (« faites un quiz », « passez l'examen blanc »), le rapport de
     * la semaine et « le cours commence » s'écrivent entre apostrophes : le
     * site ne les reconnaissait pas, et leurs cartes n'avaient aucun bouton
     * (trouvé le 23/12).
     */
    const ecrits = [...(serveur + rappels + relances).matchAll(/\broute:\s*'(\/[^']*)'/g)].map((m) => m[1])
    expect(ecrits.length).toBeGreaterThanOrEqual(8)
    for (const chemin of new Set(ecrits)) {
      const cible = cheminDuSite(chemin)
      expect(cible, chemin).not.toBeNull()
      expect(routes.some((r) => r.test(cible!)), `${chemin} → ${cible}`).toBe(true)
    }
  })

  it('LE BOUTON DIT CE QU’ON OBTIENT, JAMAIS « OUVRIR » TOUT COURT', () => {
    // Demande du propriétaire (23/12) : une action claire dans la carte.
    expect(actionDe('/direct/x1/salle')).toEqual({ vers: '/direct/x1/salle', mot: 'Entrer dans la salle' })
    expect(actionDe('/direct/x1/rediffusion')?.mot).toBe('Voir l’enregistrement')
    expect(actionDe('/quiz')?.mot).toBe('Faire un quiz')
    expect(actionDe('/examens')?.mot).toBe('Passer un examen blanc')
    expect(actionDe('/rapport')?.mot).toBe('Voir mon rapport')
    expect(actionDe('/teacher/identity')).toEqual({ vers: '/profil/dossier', mot: 'Ouvrir mon dossier' })
    expect(actionDe('/institution/profile')).toEqual({ vers: '/profil', mot: 'Voir mon établissement' })
    expect(actionDe('/rooms/r1')).toEqual({ vers: '/recrutement/r1', mot: 'Ouvrir le recrutement' })
    // Tout chemin que le serveur écrit a son propre mot.
    const ecrits = [
      ...[...(serveur + rappels + relances).matchAll(/\broute:\s*'(\/[^']*)'/g)].map((m) => m[1]),
      ...[...(serveur + rappels).matchAll(/route:\s*`(\/[^`]+)`/g)].map((m) => m[1].replace(/\$\{[^}]+\}/g, 'x1')),
      '/teacher/tests', '/teacher/applications', '/teacher/offers', '/institution/jobs', '/institution/promotions',
    ]
    for (const chemin of new Set(ecrits)) {
      expect(actionDe(chemin)?.mot, chemin).toBeTruthy()
      expect(actionDe(chemin)?.mot, chemin).not.toBe('Ouvrir')
    }
    // Celle qui ne mène nulle part n'a pas de bouton.
    expect(actionDe(null)).toBeNull()
    expect(actionDe('/teacher/quelque-chose')).toBeNull()
    const ecran = readFileSync('src/screens/Notifications.tsx', 'utf-8')
    expect(ecran).toContain('{action.mot}')
    expect(ecran).not.toContain("'Ouvrir'")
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

  it('les notifications sont dans le menu de chaque écran connecté, avec leur compte (25/12)', () => {
    expect(app).toContain('<MenuDuCompte />')
    const menu = readFileSync('src/components/MenuDuCompte.tsx', 'utf-8')
    expect(menu).toContain('<Link to="/notifications" className="menu-compte__lien">')
    expect(menu).toContain('<span className="sr-only"> non lues</span>')
    // Un onglet oublié n'interroge pas le serveur toute la nuit.
    expect(menu).toContain("document.visibilityState !== 'visible'")
  })
})
