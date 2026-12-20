import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

describe('ce qui existe ailleurs, et les chiffres réels (20/12)', () => {
  it('UN CHIFFRE À ZÉRO NE S’AFFICHE PAS : un zéro ne rassure personne', () => {
    const activite = lire('../components/Activite.tsx')
    expect(activite).toContain('if (n <= 0) return null')
    // Une seule lecture par page ouverte.
    expect(activite).toContain('if (!enCours)')
  })

  it('UNE CLASSE SANS SÉANCE MONTRE CELLES DES AUTRES CLASSES', () => {
    const direct = lire('../screens/Live.tsx')
    expect(direct).toContain('Dans les autres classes')
    expect(direct).toContain('<ChiffreDActivite quoi="seancesCetteSemaine" />')
  })

  it('LA FICHE D’UN PROFESSEUR SANS COURS MONTRE LES COURS LES PLUS SUIVIS DE SA MATIÈRE', () => {
    const fiche = lire('../screens/Teachers.tsx')
    expect(fiche).toContain('n’a pas encore publié de cours vidéo.')
    expect(fiche).toContain('les plus suivis')
    // De vrais cours d'autres professeurs, jamais les siens ni un exemple.
    expect(fiche).toContain('c.teacherId !== profil.id')
  })

  it('les offres d’emploi gardent une action, matières déclarées ou non', () => {
    const offres = lire('../screens/Offers.tsx')
    expect(offres).not.toMatch(/\) : undefined\s*\n\s*\}/)
    expect(offres).toContain('Compléter mon dossier')
  })
})

describe('demander à son professeur (20/12)', () => {
  it('L’ÉLÈVE DEMANDE UN QUIZ, UN COURS VIDÉO OU UNE SÉANCE, DEPUIS LA FICHE', () => {
    const fiche = lire('../screens/Teachers.tsx')
    expect(fiche).toContain('<DemanderAuProfesseur teacherId={profile.id}')
    const demander = lire('../components/Demander.tsx')
    for (const libelle of ['Demander un quiz', 'Demander un cours vidéo', 'Demander une séance en direct']) {
      expect(demander).toContain(libelle)
    }
    // Rien n'est promis : la phrase affichée dit où va la demande, c'est tout.
    expect(demander).toContain('Demande envoyée : elle s’affiche sur le tableau de bord de {prenom}.')
  })

  it('LE TABLEAU DU PROFESSEUR COMPTE CE QUE SES ÉLÈVES ATTENDENT, AVEC LE GESTE', () => {
    const tableau = lire('../screens/Dashboard.tsx')
    expect(tableau).toContain('Vos élèves attendent')
    expect(tableau).toContain('demandes.miennes()')
    for (const action of ['Créer un quiz', 'Créer un cours', 'Programmer']) expect(tableau).toContain(action)
  })
})
