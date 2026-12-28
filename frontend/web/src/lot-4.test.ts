import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(`./${chemin}`, import.meta.url), 'utf-8')

/**
 * Lot 4 (26/12) : « À corriger » et « Élèves à relancer » en tête de l'accueil
 * du professeur ; trois chiffres de santé cliquables en tête de celui de l'école.
 */
describe('ce qui attend le professeur', () => {
  const tableau = lire('screens/Dashboard.tsx')

  // 27/12, soir : les deux cartes et « Vos élèves attendent » ne font plus
  // qu'une liste, filtrée, en tête de la colonne d'action.
  it('« À FAIRE » EST UNE SEULE CARTE, EN TÊTE DE LA COLONNE D’ACTION', () => {
    const cote = tableau.indexOf('<aside className="tb-cote">')
    expect(cote).toBeGreaterThan(-1)
    expect(tableau.indexOf('<AFaire attentes={attentes.data} />')).toBeGreaterThan(cote)
    expect(tableau.indexOf('<AFaire attentes={attentes.data} />')).toBeLessThan(tableau.indexOf('<DOuVientVotreArgent'))
    for (const filtre of ["['corriger', 'Corriger', nCorriger]", "['relancer', 'Relancer', eleves.length]", "['demandes', 'Demandes', lignesDemandes.length]"]) {
      expect(tableau).toContain(filtre)
    }
    expect(lire('api/server.ts')).toContain("aFaire: () => appel<AFaireDuProf>('/prof/a-faire')")
  })

  it('CHAQUE LIGNE À CORRIGER MÈNE À L’ÉCRAN QUI RÉPARE', () => {
    expect(tableau).toContain('to={`/cours/${v.id}/contenu`}>Corriger</Link>')
    expect(tableau).toContain('to="/profil/dossier">Redéposer</Link>')
    expect(tableau).toContain('to={`/quiz/${q.quizId}/saisie`}>Revoir</Link>')
  })

  it('À ZÉRO, LES CARTES RÉPONDENT AU LIEU DE DISPARAÎTRE', () => {
    expect(tableau).toContain('Rien à reprendre : aucun refus de l’équipe, aucune question que vos élèves ratent.')
    expect(tableau).toContain('Aucune séance manquée ces quatorze derniers jours.')
  })

  it('LA RELANCE : UNE PAR JOUR, DITE SUR LE BOUTON, SANS SMS', () => {
    expect(tableau).toContain('const fait = e.relanceAujourdhui || faits.has(e.studentId)')
    expect(tableau).toContain("{fait ? 'Relance envoyée' : envoi === e.studentId ? 'Envoi…' : 'Relancer'}")
    expect(tableau).toContain('Une notification dans l’application, sans SMS.')
  })
})

describe('la santé de l’école', () => {
  const ecole = lire('screens/Ecole.tsx')

  it('SÉANCES TENUES ET QUIZ TERMINÉS MÈNENT À LEUR DÉTAIL', () => {
    // Des tuiles en tête depuis le 27/12 (components/Kpi.tsx).
    expect(ecole).toContain('vers="/presence?vue=seances"')
    expect(lire('components/Kpi.tsx')).toContain('<Link className="kpi kpi--lien" to={vers}>')
    // La présence s'ouvre sur la vue par séance quand on vient de « séances tenues ».
    expect(ecole).toContain("useState(parametres.get('vue') === 'seances' ? 1 : 0)")
  })

  // 27/12, soir : sans séance ou sans compte ouvert, la moyenne d'une classe s'écrit « — ».
  it('UNE MOYENNE SANS DONNÉE S’ÉCRIT « — », PAS ZÉRO', () => {
    expect(ecole).toContain("moyenne: actifs > 0 && dues > 0 ? suivies / actifs : null")
    expect(ecole).toContain("{c.moyenne === null ? '—' : dureeEnMots(c.moyenne)}")
    expect(ecole).toContain("{typeof eleve.quizTermines === 'number' ? eleve.quizTermines : '—'}")
  })
})
