import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf-8')

/** Le corps d'un composant, de sa déclaration à la suivante. */
function corps(source: string, debut: string): string {
  const i = source.indexOf(debut)
  expect(i, `${debut} a disparu`).toBeGreaterThan(-1)
  const suite = source.indexOf('\nexport function ', i + debut.length)
  return source.slice(i, suite === -1 ? undefined : suite)
}

describe('le paiement se suit et se reprend (19/12)', () => {
  it('UNE PLACE EN DIRECT SUIT SON PAIEMENT ET DIT QUAND IL ÉCHOUE', () => {
    const enrol = corps(lire('../screens/Live.tsx'), 'export function EnrolForm')
    expect(enrol).toContain('useAttente(')
    expect(enrol).toContain('api.purchaseState(')
    expect(enrol).toContain('Le paiement n’a pas abouti')
    expect(enrol).toContain('Réessayer')
    expect(enrol).toContain('<AideAuPaiement />')
  })

  it('PAS DE « CHOISIR AUTREMENT » PENDANT QU’UN PAIEMENT SONNE', () => {
    const formules = lire('../screens/Formules.tsx')
    expect(formules).not.toContain("'Choisir autrement'")
    expect(formules).toContain('useAttente')
    expect(formules).toContain('<AideAuPaiement />')
  })

  it('les trois attentes partagent le même rythme', () => {
    for (const ecran of ['../screens/Live.tsx', '../screens/Formules.tsx', '../screens/Courses.tsx']) {
      expect(lire(ecran), ecran).toContain("from '../lib/attente'")
    }
  })

  it('l’école sait comment régler sa facture', () => {
    const conf = lire('../screens/Configuration.tsx')
    expect(conf).toMatch(/Orange Money ou MTN\s+MoMo, appelez le/)
  })
})

describe('le parcours du professeur arrive au bout (19/12)', () => {
  it('« COMPLÉTER MON PROFIL » ENVOIE SES RÉPONSES ET DÉPOSE SES DOCUMENTS', () => {
    const profil = lire('../onboarding/profil.ts')
    expect(profil).toContain('dossierComplet.preferences(')
    expect(profil).toContain("dossier.deposer(type, fichier)")
    for (const cle of ['service_types', 'mobility', 'home_availability', 'availability', 'cv_path', 'diploma_path']) {
      expect(profil, cle).toContain(cle)
    }
  })

  it('un dépôt qui échoue mène au dossier, qui le dit', () => {
    expect(lire('../onboarding/Completer.tsx')).toContain("navigate('/profil/dossier'")
    expect(lire('../screens/Dossier.tsx')).toContain('depotEchoue')
  })

  it('UNE ENTRÉE DIRECTE DE L’INSCRIPTION REVIENT AU CHOIX DU PROFIL', () => {
    // Remplacée et non empilée (30/12) : le retour du choix du profil ne
    // renvoie plus vers le profil qu'on vient de quitter.
    expect(lire('../onboarding/Signup.tsx')).toContain("navigate('/inscription', { replace: true })")
  })

  it('« Mettre en vente » attend l’identité vérifiée', () => {
    const studio = lire('../screens/CourseStudio.tsx')
    expect(studio).toContain("identityStatus === 'VERIFIED'")
    expect(studio).toContain('Déposer ma pièce d’identité')
  })
})

describe('le compte se corrige et se supprime (19/12)', () => {
  it('LES TROIS PROFILS ONT « MON NOM » ET « SUPPRIMER MON COMPTE »', () => {
    const profil = lire('../screens/Profile.tsx')
    expect(profil.match(/<MonCompte \/>/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
    const carte = lire('../components/MonCompte.tsx')
    expect(carte).toContain('compte.renommer(')
    expect(carte).toContain('compte.supprimer(')
    expect(carte).toContain('SUPPRIMER')
  })
})

describe('les listes vides proposent une suite (19/12)', () => {
  it('cours, direct et professeurs ont un bouton dans leur état vide', () => {
    for (const [ecran, titre] of [
      ['../screens/Courses.tsx', 'Aucun cours ici'],
      ['../screens/Live.tsx', 'Aucune séance programmée'],
      ['../screens/Teachers.tsx', 'Aucun professeur disponible'],
    ]) {
      const source = lire(ecran)
      const i = source.indexOf(`title="${titre}"`)
      expect(i, ecran).toBeGreaterThan(-1)
      expect(source.slice(i, i + 900), ecran).toContain('action={')
    }
  })

  it('la carte d’un professeur montre son tarif', () => {
    expect(lire('../screens/Teachers.tsx')).toContain('hourlyRange(tarif.min, tarif.max)')
  })
})
