import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { cheminDuSite } from '../lib/notifications'
import { marcheLaPlusProche } from './MaSemaine'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

/**
 * Les demandes du propriétaire du 20/12 au soir : le podium, les badges à
 * niveaux, la pastille des quiz, et rejoindre un groupe.
 */
describe('la série du 20/12 au soir', () => {
  it('LE PODIUM SUIT LA PLACE DANS LA LISTE, PAS LE NUMÉRO DU RANG', () => {
    // Avec des ex æquo, deux élèves portent le rang 2 : le premier passait
    // dans la colonne de droite, celle du 3e.
    const src = lire('components/Recompenses.tsx')
    expect(src).toContain('podium__place--${i + 1}')
    expect(src).not.toContain('podium__place--${place.rang}')
    expect(src).toContain("'--part': place.points / meilleur")
  })

  it('LA MARCHE LA PLUS PROCHE EST CELLE DONT ON A FAIT LA PLUS GRANDE PART', () => {
    const prochain = marcheLaPlusProche([
      { id: 'quiz', titre: 'Quiz', pourLObtenir: 'Terminez 3 quiz pour l’argent.', obtenu: true, niveau: 'bronze', valeur: 2, seuil: 3 },
      { id: 'questions', titre: 'Questions', pourLObtenir: 'Répondez à 180 questions du jour pour le platine.', obtenu: true, niveau: 'or', valeur: 60, seuil: 180 },
      { id: 'examens', titre: 'Examens', pourLObtenir: 'Platine atteint : le plus haut niveau.', obtenu: true, niveau: 'platine', valeur: 4, seuil: null },
    ])
    expect(prochain?.id).toBe('quiz')
    expect(marcheLaPlusProche([])).toBeUndefined()
  })

  it('« EXAMENS BLANCS » PORTE LA PASTILLE DES QUIZ À FAIRE', () => {
    expect(lire('App.tsx')).toContain("pastille: 'quiz-a-faire' as const")
    expect(lire('components/EnteteEleve.tsx')).toContain("{ to: '/quiz', mot: 'Quiz', compte: aFaire }")
  })

  it('UNE DEMANDE POUR REJOINDRE MÈNE AU PROFIL, ET SE DÉCIDE DANS LA CARTE', () => {
    expect(cheminDuSite('/demandes-groupe/abc')).toBe('/demandes-groupe/abc')
    const notifs = lire('screens/Notifications.tsx')
    expect(notifs).toContain('Voir le profil')
    expect(notifs).toContain('Accepter')
  })

  it('SANS GROUPE, LA PAGE GARDE LA FORME DE LA MESSAGERIE', () => {
    const src = lire('screens/Messages.tsx')
    expect(src).toContain('className="screen chat chat--vide"')
    expect(src).toContain('Aucun groupe pour l’instant')
    expect(src).toContain('<RejoindreUnGroupe')
    expect(src).toContain('<Assistant panneau />')
  })
})
