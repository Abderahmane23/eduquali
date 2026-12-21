import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

/**
 * Les laboratoires dans les pages (21/12) : un onglet pour l'élève et le
 * professeur, une carte pour l'école, une page publique sans compte.
 */
describe('les laboratoires dans le produit', () => {
  it('UN ONGLET « LABO » DANS LES COMPTES, ET UNE PAGE PUBLIQUE SANS COMPTE', () => {
    const app = lire('App.tsx')
    expect(app).toContain('<Route path="/labo" element={<Guard><Labo /></Guard>} />')
    expect(app).toContain('<Route path="/laboratoires" element={<PageLaboratoires />} />')
    // Le Labo reste dans la barre de l'élève et du professeur (21/12).
    expect(app.match(/\{ to: '\/labo', label: 'Labo', icon: 'flask' as const \}/g)?.length).toBe(2)
    expect(lire('screens/Ecole.tsx')).toContain('to="/labo"')
  })

  it('MESSAGES DEVIENT UNE ICÔNE EN HAUT POUR L’ÉLÈVE', () => {
    expect(lire('App.tsx')).toContain("session.role === 'STUDENT' ? <IconeMessages /> : null")
    expect(lire('components/Cloche.tsx')).toContain('export function IconeMessages()')
  })

  it('UN VISITEUR ESSAIE, PUIS LA CHOUETTE PROPOSE DE GARDER SES POINTS', () => {
    const tableau = lire('labo/LaboTableau.tsx')
    expect(tableau).toContain('Défi réussi. Créez votre compte pour garder vos points.')
    expect(tableau).toContain("if (mode !== 'compte') return 0")
    expect(lire('site/PagePublique.tsx')).toContain('<LaboTableau mode="visiteur" />')
    expect(lire('site/Laboratoires.tsx')).toContain('<LaboTableau mode="visiteur" />')
  })
})
