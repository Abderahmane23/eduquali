import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { NUMEROS } from './lib/contact'

/*
 * L'adresse de secours, à l'écran.
 *
 * Aucun des 85 comptes n'en avait : aucun écran ne la demandait, et « Mot de
 * passe oublié » ne pouvait servir à personne. Ces épreuves tiennent les
 * trois portes, et ce qui ne doit enfermer personne.
 */
const lire = (p: string) =>
  readFileSync(`src/${p}`, 'utf-8')
    .replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '')
    .replace(/(?<!:)\/\/[^\n]*/g, '')
const app = lire('App.tsx')
const ecran = lire('screens/Secours.tsx')
const composant = lire('components/AdresseDeSecours.tsx')

describe('les trois portes', () => {
  it('JUSTE APRÈS L’INSCRIPTION, et non dans les questions de la fin', () => {
    const inscription = app.slice(app.indexOf('function SignupRoute('))
    expect(inscription.slice(0, inscription.indexOf('\n}\n'))).toContain(
      "navigate('/profil/secours', { replace: true })",
    )
    // Et la suite de l'inscription n'est pas perdue.
    const suite = app.slice(app.indexOf('function SecoursRoute('))
    expect(suite).toMatch(/essentiels > 0 \? '\/profil\/essentiel' : '\/profil\/compte-pret'/)
  })

  // 27/12, soir : l'élève et le professeur la trouvent dans leur Profil (la
  // garde suivante) ; l'école la garde sur son tableau, où elle est obligatoire.
  it('sur le tableau de l’école, et plus sur ceux de l’élève et du professeur', () => {
    expect(lire('screens/Ecole.tsx')).toContain('<CarteSecours />')
    expect(lire('screens/Dashboard.tsx')).not.toContain('<CarteSecours')
    expect(lire('screens/Famille.tsx')).not.toContain('<CarteSecours')
  })

  it('dans chaque profil, à côté du mot de passe', () => {
    const profil = lire('screens/Profile.tsx')
    const motDePasse = profil.match(/<ChangerMotDePasse \/>/g) ?? []
    expect(motDePasse.length).toBeGreaterThan(0)
    expect(profil.match(/<SecoursDuCompte \/>/g)).toHaveLength(motDePasse.length)
  })
})

describe('personne n’est enfermé', () => {
  it('UNE ÉCOLE N’A PAS « PLUS TARD », LES AUTRES OUI', () => {
    expect(ecran).toMatch(/etat\.obligatoire\s*\?\s*undefined/)
    expect(composant).toMatch(/etat\.obligatoire \? null/)
  })

  it('SI LE CODE NE PEUT PAS PARTIR, MÊME UNE ÉCOLE CONTINUE', () => {
    // C'est notre panne. Une école bloquée devant elle perdrait son compte le
    // jour où elle le crée.
    expect(composant).toContain('setImpossible(true)')
    expect(composant).toMatch(/onClick=\{\(\) => onFait\(''\)\}>Continuer/)
    expect(ecran).toMatch(/!etat \|\| !etat\.possible \|\| etat\.adresse !== null/)
  })

  it('la connexion ne demande toujours que le numéro', () => {
    const connexion = lire('screens/Auth.tsx')
    expect(connexion).not.toMatch(/type="email"/)
    expect(ecran).toContain('Vous continuerez d’entrer avec votre numéro.')
  })
})

describe('sans adresse de secours', () => {
  it('« MOT DE PASSE OUBLIÉ » DONNE LES NUMÉROS À APPELER', () => {
    const connexion = lire('screens/Auth.tsx')
    expect(connexion).toContain("setAppeler(etat !== 'envoye')")
    expect(connexion).toContain('NUMEROS.map')
    expect(NUMEROS.length).toBe(3)
  })

  it('l’exploitation remet un mot de passe, et dit ce qu’elle a vérifié', () => {
    const supervision = lire('screens/Supervision.tsx')
    expect(supervision).toContain('Comment avez-vous vérifié son identité ?')
    expect(supervision).toContain('motif.trim().length < 10')
    // Jamais proposé sur un compte suspendu : le serveur refuse aussi.
    expect(supervision).toMatch(/vue\.suspendu \? null : <MotDePasseProvisoire/)
  })
})
