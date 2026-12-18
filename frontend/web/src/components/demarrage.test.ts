import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * « Pour bien commencer » (18/12) : du compte créé au premier résultat utile,
 * sur l'accueil des trois comptes. Ce qu'une revue a demandé, et ce qu'elle a
 * demandé d'éviter : récompenser l'avancement réel, pas le clic ; ni série,
 * ni classement, ni rappel culpabilisant.
 */
// Les commentaires retirés : ils expliquent justement ce qu'on s'interdit.
const lire = (chemin: string) =>
  readFileSync(`src/${chemin}`, 'utf-8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
const carte = lire('components/Demarrage.tsx')

describe('la carte de démarrage', () => {
  it('dit où l’on en est, et disparaît quand tout est fait', () => {
    expect(carte).toContain('Étape {courante + 1} sur {etapes.length}')
    expect(carte).toMatch(/if \(courante === -1\) return null/)
  })

  it('ne coche rien au clic : chaque étape vient d’une donnée', () => {
    expect(carte).not.toMatch(/onClick|useState|localStorage/)
  })

  it('ni série, ni classement, ni culpabilité', () => {
    // La carte seule : « classement » existe ailleurs, pour l'ordre de
    // pertinence des cours, qui ne compare pas des élèves.
    expect(carte).not.toMatch(/série|classement|vous allez perdre|dépêchez/i)
  })
})

describe('sur les trois accueils', () => {
  it('l’école : sa première classe, puis ses élèves', () => {
    const ecole = lire('screens/Ecole.tsx')
    expect(ecole).toContain('<Demarrage')
    expect(ecole).toContain('fait: tableau.ecole.classes > 0')
    expect(ecole).toContain('fait: tableau.ecole.elevesSaisis > 0')
    expect(ecole).toContain('Votre première classe est prête. Ajoutez maintenant vos élèves.')
  })

  it('le professeur : son dossier vérifié, puis son premier cours', () => {
    const prof = lire('screens/Dashboard.tsx')
    expect(prof).toContain('<Demarrage')
    expect(prof).toMatch(/identityStatus === 'VERIFIED'\s*&& fiche\.data\.diplomaStatus === 'VERIFIED'/)
    expect(prof).toContain("vers: '/direct/nouveau'")
  })

  it('l’élève : une place réservée et payée, puis une présence lue', () => {
    const eleve = lire('screens/Famille.tsx')
    expect(eleve).toContain("s.enrolmentStatus === 'CONFIRMED'")
    expect(eleve).toContain('(s.minutesAttended ?? 0) > 0')
    // Les deux formes de l'accueil la portent : sans séance, et avec.
    expect(eleve.match(/\{demarrage\}/g)).toHaveLength(2)
  })
})
