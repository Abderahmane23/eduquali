import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { resumeDesTarifs } from '../site/Tarifs'
import { FORMULES_EN_VENTE, TARIFS, lignesDe } from './formules'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 9 (29/12)', () => {
  it('AUCUN ABONNEMENT D’ÉLÈVE EN VENTE ; LES TARIFS N’EN ANNONCENT PAS', () => {
    expect(FORMULES_EN_VENTE).toEqual([])
    const resume = resumeDesTarifs('eleves') ?? ''
    expect(resume).not.toMatch(/abonnement dès/)
    expect(resume).toMatch(/sans limite/)
  })

  it('LE COMPTE GRATUIT : UN COURS GRATUIT PAR MOIS, DES SÉANCES SANS LIMITE', () => {
    const gratuit = TARIFS.formules.find((f) => f.code === 'FREE')!
    expect(lignesDe(gratuit).slice(0, 2)).toEqual(['1 cours gratuit du catalogue par mois', 'Réservations de cours en direct sans limite'])
  })

  it('UN NOUVEL ABONNEMENT S’AJOUTE PAR LE FICHIER : LES PAGES LISENT FORMULES_EN_VENTE', () => {
    expect(lire('../screens/Formules.tsx')).toContain('const VENDUES = FORMULES_EN_VENTE.filter(')
    expect(lire('../site/Tarifs.tsx')).toContain('FORMULES_EN_VENTE.map((f) => f.nom)')
    expect(lire('../components/RelanceEssai.tsx')).toContain("session?.role === 'INSTITUTION' || FORMULES_EN_VENTE.length > 0")
  })

  it('LA PHOTO NE SE MONTRE QUE SI LE PROFESSEUR L’A CHOISI', () => {
    const lignes = lire('../api/supabase-rows.ts')
    expect(lignes).toContain("photoUrl: row.photo_publique === true ? photoDuProfesseur(text(row, 'id')) : undefined")
    expect(lignes).not.toContain("photoUrl: maybeText(profile, 'photo_path')")
    expect(lire('../screens/Profile.tsx')).toContain('<PhotoDuProfil />')
  })
})
