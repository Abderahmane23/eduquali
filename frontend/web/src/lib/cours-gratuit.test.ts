import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { prixDuCours } from './format'

const lire = (chemin: string) =>
  readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

/**
 * « Gratuit », jamais « 0 GNF » (30/12) : le prix d'un cours vidéo passe par
 * une seule fonction, sur tous les écrans.
 */
describe('le prix d’un cours vidéo', () => {
  it('DIT « GRATUIT » À ZÉRO, LE MONTANT SINON', () => {
    expect(prixDuCours(0)).toBe('Gratuit')
    expect(prixDuCours(45000)).toMatch(/^45\s000 GNF$/u)
  })

  it('PASSE PAR LA MÊME FONCTION SUR TOUS LES ÉCRANS', () => {
    for (const ecran of ['Courses', 'Teachers', 'Dashboard', 'CourseStudio', 'EspaceEtablissement', 'Famille']) {
      const src = lire(`screens/${ecran}.tsx`)
      expect(src, ecran).toContain('prixDuCours(')
      // La ligne de paiement garde le montant : un cours gratuit ne l'atteint plus.
      expect(src, ecran).not.toContain('money(course.price),')
      expect(src, ecran).not.toContain('{money(c.price)}</Chip>')
      expect(src, ecran).not.toContain('[money(c.price)')
      expect(src, ecran).not.toMatch(/=== 0 \? '[Oo]ffert'/)
      expect(src, ecran).not.toMatch(/gnf\(c\.price\)/)
    }
  })

  it('UN COURS GRATUIT NE PROPOSE PAS DE PAYER', () => {
    const src = lire('screens/Courses.tsx')
    const achat = src.slice(src.indexOf('function BuyCourse'))
    const gratuit = achat.indexOf('if (course.price <= 0)')
    expect(gratuit).toBeGreaterThan(0)
    expect(gratuit).toBeLessThan(achat.indexOf('if (!peutAcheter)'))
    expect(achat).toContain('<AppGate action="ouvrir ce cours gratuit" />')
  })
})
