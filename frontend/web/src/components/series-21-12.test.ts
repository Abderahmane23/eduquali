import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { cibleSuivante, phraseDeLaCible } from './ChouetteDeLAccueil'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

/**
 * Les demandes du 21/12 : la fenêtre des badges, la fermeture du résultat,
 * la chouette et les micro-actions 6 à 10. Deux règles : des chiffres réels
 * sans « % », et une comparaison seulement pour féliciter.
 */
describe('la série du 21/12', () => {
  it('LA CHOUETTE DORT CHEZ L’ÉLÈVE, PAS CHEZ LE PROFESSEUR NI LE VISITEUR', () => {
    // La règle écrite dans `EmptyState` : un écran partagé regarde le rôle.
    expect(lire('screens/Notifications.tsx')).toContain("chouette={session?.role === 'STUDENT' ? 'dort' : undefined}")
    // Sur /direct, elle se tait quand la chouette de la prochaine séance écoute déjà.
    expect(lire('screens/Live.tsx')).toContain("chouette={session?.role === 'STUDENT' && !salleOuverte ? 'dort' : undefined}")
    expect(lire('screens/Courses.tsx')).toContain("chouette={eleve ? 'dort' : undefined}")
    const messages = lire('screens/Messages.tsx')
    expect(messages.slice(messages.indexOf('<EmptyState'), messages.indexOf('RemplirSelonLeRole />'))).not.toContain('chouette=')
  })

  it('LA CHOUETTE NE DIT RIEN DE FAUX, ET UNE ERREUR A UNE SORTIE', () => {
    const quiz = lire('screens/Quiz.tsx')
    // « Plus que 6 quiz » à qui a tout fait serait faux.
    expect(quiz).toContain('quizzes.every((q) => q.passe)')
    expect(quiz).toContain('Vous avez fait les ${quizzes.length} quiz de la liste.')
    // Un quiz qui ne se charge pas : réessayer, ou revenir à la liste.
    expect(quiz).toContain('<Button onClick={quiz.reload}>Réessayer</Button>')
    // Après le paiement d'un cours : le bouton pour le lire, enfin.
    const cours = lire('screens/Courses.tsx')
    expect(cours.slice(cours.indexOf("if (statut === 'PAID')"))).toContain('Lire le cours')
    // L'examen en cours passe devant la règle du chronomètre.
    expect(lire('screens/Examens.tsx')).toContain('Un examen blanc est en cours : il vous reste')
  })

  it('LA CIBLE SUIVANTE EST L’ÉLÈVE LE PLUS PROCHE AU-DESSUS', () => {
    const classement = {
      top: [
        { rang: 1, nom: 'Awa C.', points: 400, moi: false },
        { rang: 2, nom: 'Mariama B.', points: 200, moi: false },
        { rang: 3, nom: 'Vous', points: 180, moi: true },
      ],
      moi: { rang: 3, points: 180 },
      bareme: { inscription: 100, quiz: 80, seance: 100, achat: 200 },
    }
    const cible = cibleSuivante(classement)
    expect(cible).toEqual({ nom: 'Mariama B.', ecart: 21 })
    expect(phraseDeLaCible(cible!, 80)).toBe('Encore 21 points pour passer devant Mariama B. Un quiz terminé suffit.')
    // Un nom sans point final reçoit le sien.
    expect(phraseDeLaCible({ nom: 'Awa', ecart: 300 }, 80)).toBe('Encore 300 points pour passer devant Awa.')
    // En tête : pas de cible, et rien à dire.
    expect(cibleSuivante({ ...classement, moi: { rang: 1, points: 500 } })).toBeNull()
  })

  it('UN BADGE S’OUVRE SUR SES QUATRE PALIERS', () => {
    const src = lire('components/MaSemaine.tsx')
    expect(src).toContain('<FenetreDuBadge')
    expect(src).toContain('<Dialogue titre={famille}')
    expect(src).toContain('className="badge__bouton"')
  })

  it('LE RÉSULTAT D’UN QUIZ SE FERME, ET LES BONNES RÉPONSES D’AFFILÉE SE DISENT', () => {
    const src = lire('screens/Quiz.tsx')
    expect(src).toContain('aria-label="Fermer le résultat"')
    expect(src).toContain('bonnes réponses d’affilée')
    expect(src).toContain('<MarcheDuBadgeQuiz quizzes={quizzes} />')
  })

  it('LA CHOUETTE EST DANS LES PAGES, ET LE RANG NE SE DIT QU’EN MONTANT', () => {
    // La fête pour une grande réussite, le bravo, ou le clin d'œil sous la moyenne.
    expect(lire('components/Reussite.tsx')).toContain("<Chouette pose={grand ? 'fete' : fete ? 'bravo' : 'courage'}")
    expect(lire('components/QuestionDuJour.tsx')).toContain('<Chouette pose=')
    expect(lire('screens/Assistant.tsx')).toContain('<Chouette pose="reflechit"')
    expect(lire('screens/Messages.tsx')).toContain('<Chouette pose="dort"')
    const accueil = lire('components/ChouetteDeLAccueil.tsx')
    expect(accueil).toContain('rang < rangVu')
    // Aucune phrase de la chouette ne porte de « % ».
    expect(accueil).not.toMatch(/\d\s?%/)
  })
})
