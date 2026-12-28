import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TARIFS } from './formules'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 2, le Studio IA du professeur (28/12)', () => {
  it('LE PRIX ET LES PLAFONDS VIENNENT DU FICHIER QUE LE SERVEUR LIT', () => {
    // 300 000 puis 90 000 GNF (28/12 au soir), et 15 créations par mois pour tenir la marge.
    expect(TARIFS.studio.prixGnf).toBe(90000)
    expect(TARIFS.studio.creationsDEssai).toBe(1)
    expect(TARIFS.studio.creationsParMois).toBe(15)
    const ecran = lire('../screens/Studio.tsx')
    expect(ecran).not.toMatch(/90[\s\u00a0\u202f]?000/)
    expect(ecran).toContain('TARIFS.studio.prixGnf')
  })

  it('TROIS OUTILS, CHACUN AVEC SES MODÈLES', () => {
    const ecran = lire('../screens/Studio.tsx')
    expect(ecran).toContain("titre: 'Écrire un cours'")
    expect(ecran).toContain("titre: 'Script de cours vidéo'")
    expect(ecran).toContain("titre: 'Quiz avec l’IA'")
    expect(ecran).toContain('MODELES_COURS')
    expect(ecran).toContain('MODELES_SCRIPT')
    expect(ecran).toContain('MODELES_QUIZ')
  })

  it('LE PLAN EST GRATUIT ; CRÉER OUVRE L’ABONNEMENT QUAND LE SERVEUR LE DEMANDE', () => {
    const ecran = lire('../screens/Studio.tsx')
    expect(ecran).toContain("cause.status === 402 && cause.details?.abonnement === true")
    expect(ecran).toContain("plan: 'STUDIO'")
    const serveur = lire('../../../../backend/api/[[...route]].ts')
    expect(serveur).toContain("app.post('/studio/cours'")
    expect(serveur).toContain("app.post('/studio/script'")
    expect(serveur).toContain("app.post('/studio/quiz'")
    expect(serveur).toContain('const refus = await refusDuStudio(userId)')
  })

  it('L’ONGLET DU PROFESSEUR, ET LA LIGNE DES TARIFS', () => {
    expect(lire('../App.tsx')).toContain("{ to: '/studio', label: 'Studio IA', icon: 'sparkle' as const }")
    expect(lire('../site/Tarifs.tsx')).toContain('`Studio IA en option : ${gnf(TARIFS.studio.prixGnf)} / mois`')
  })
})
