import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { TableauEcole } from '../api/server'
import { semainesAffichees } from './ecole'

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

const vide = (jours: number, parSemaine: TableauEcole['parSemaine'] = []): TableauEcole =>
  ({ jours, parSemaine } as unknown as TableauEcole)

describe('le tableau de bord de l’école, même sans donnée (20/12)', () => {
  it('LE GRAPHIQUE GARDE SES SEMAINES, VIDES, QUAND LE SERVEUR N’EN REND PAS', () => {
    const quatre = semainesAffichees(vide(30), new Date(2026, 11, 20))
    expect(quatre).toHaveLength(4)
    expect(quatre.every((s) => s.places === 0 && s.presences === 0)).toBe(true)
    // Des lundis, du plus ancien au plus récent ; le dernier est cette semaine.
    expect(quatre[3].semaine).toBe('2026-12-14')
    expect(quatre[0].semaine).toBe('2026-11-23')
    expect(semainesAffichees(vide(90), new Date(2026, 11, 20))).toHaveLength(13)
  })

  it('les semaines du serveur passent telles quelles', () => {
    const reelles = [
      { semaine: '2026-12-07', places: 30, presences: 22 },
      { semaine: '2026-12-14', places: 40, presences: 31 },
    ]
    expect(semainesAffichees(vide(30, reelles))).toBe(reelles)
  })

  it('TOUTES LES CARTES S’AFFICHENT, ET LE NOM EST CELUI DE L’ÉTABLISSEMENT', () => {
    const ecran = lire('../screens/Ecole.tsx')
    const tableau = ecran.slice(ecran.indexOf('export function TableauEcole'), ecran.indexOf('function EtatDesClasses'))
    expect(tableau).not.toContain('estVide(')
    // Le nom de l'établissement au-dessus du titre, dans l'en-tête fin (27/12).
    expect(tableau).toContain('{tableau?.ecole.nom ? <p className="tdb-tete__sur">{tableau.ecole.nom}</p> : null}')
    expect(tableau).not.toContain('session?.displayName')
    // Aucune carte ne se retire quand sa liste est vide.
    expect(ecran).not.toMatch(/if \((liste|prochaines)\.length === 0\) return null/)
    expect(ecran).not.toContain('if (semaines.length < 2) return null')
  })
})

describe('créer une classe avec ses professeurs et ses élèves (20/12)', () => {
  it('LES ÉLÈVES SE COLLENT ET UN PROFESSEUR S’INSCRIT DANS LE MÊME FORMULAIRE', () => {
    const ecran = lire('../screens/Configuration.tsx')
    const debut = ecran.indexOf('function NouvelleClasse')
    const formulaire = ecran.slice(debut, ecran.indexOf('function ClasseCard', debut))
    expect(formulaire).toContain('ecole.ajouterEleves(classeId, eleves)')
    expect(formulaire).toContain('<AjouterProfesseur')
    // Depuis le 28/12 : en quatre étapes, et les élèves sans formulaire avant le clic.
    expect(formulaire).toContain('<AjoutDesEleves eleves={saisis} onChange={setSaisis} />')
    expect(formulaire).toContain('Nom de la classe ou de la salle')
    expect(formulaire).toContain('Étape {etape} sur 4')
    expect(formulaire).toContain('Créer sans élèves')
  })
})

describe('le professeur et l’élève, même sans donnée (20/12)', () => {
  it('LE TABLEAU DU PROFESSEUR PORTE LES VISUELS DU GUIDE : REVENUS ET INSCRITS', () => {
    const tableau = lire('../screens/Dashboard.tsx')
    expect(tableau).toContain('D’où vient votre argent')
    // 27/12, soir : ce qu'il peut retirer est dans les chiffres du haut ;
    // depuis le 28/12, sous son vrai nom, et masqué tant qu'il ne l'affiche pas.
    expect(tableau).toContain('libelle="Disponible au retrait"')
    expect(tableau).toContain('montantVisible ? gnfCourt(argent.data.available) : MONTANT_MASQUE')
    expect(tableau).toContain('<BasculeMontant')
    // Plus de limite de places (28/12) : chaque séance de l'agenda dit ses inscrits.
    expect(tableau).not.toContain('<Quinze')
    expect(tableau).toContain('inscrit${s.seatsTaken > 1 ? \'s\' : \'\'}')
    expect(tableau).toContain('Programmer une séance')
    expect(tableau).not.toContain('<EmptyState')
    // Le nom du professeur au-dessus du titre, sans « Bonjour », et sans la carte bleue (27/12).
    expect(tableau).toContain('{session?.displayName ? <p className="tdb-tete__sur">{session.displayName}</p> : null}')
  })

  it('L’ACCUEIL DE L’ÉLÈVE N’A PLUS DE RENDU À PART QUAND IL N’A AUCUNE SÉANCE', () => {
    const accueil = lire('../screens/Famille.tsx')
    expect(accueil).not.toContain('if (seances.length === 0)')
    // 27/12, soir : chaque carte reste, vide, avec ce qui la remplira.
    expect(accueil).toContain('Aucune séance réservée')
    expect(accueil).toContain('Rien à reprendre pour l’instant.')
    expect(accueil).toContain("'Bientôt en ligne'")
    expect(accueil).toContain('Aucun cours en ligne pour l’instant.')
    // Le podium dessiné à vide.
    expect(lire('../components/Recompenses.tsx')).toContain('Podium, encore vide')
  })
})
