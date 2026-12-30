import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { lienCourriel, lienWhatsApp } from './contact'
import { FORMULES_ECOLE, servicesDeLaFormule } from './formules'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 5, les services aux établissements (29/12)', () => {
  it('CHAQUE ABONNEMENT DIT LES SERVICES QU’IL OUVRE', () => {
    const [basic, pro, ultime] = FORMULES_ECOLE
    expect(servicesDeLaFormule(basic)).toEqual([])
    expect(servicesDeLaFormule(pro)).toEqual([
      'Attestations vérifiables en ligne',
      'Suivi des paiements des apprenants (cabinets)',
      '1 annonce par mois, vue par tous les élèves',
    ])
    expect(servicesDeLaFormule(ultime)).toEqual([
      'Attestations vérifiables en ligne',
      'Suivi des paiements des apprenants (cabinets)',
      'Abonnement annonces compris : 10 annonces par mois',
      '1 labo personnalisé par EduQuali',
    ])
    // Les tarifs publics et le choix de l'abonnement lisent la même fonction.
    expect(lire('../site/Tarifs.tsx')).toContain('...servicesDeLaFormule(f)')
    expect(lire('../screens/Configuration.tsx')).toContain('servicesDeLaFormule(f).map(')
  })

  it('CONTACTEZ-NOUS OUVRE WHATSAPP AVEC LE MESSAGE ÉCRIT, OU UN COURRIEL', () => {
    expect(lienWhatsApp('Bonjour')).toBe('https://wa.me/224611725121?text=Bonjour')
    expect(lienCourriel('Labo personnalisé')).toBe('mailto:contact@eduquali.com?subject=Labo%20personnalis%C3%A9')
  })

  it('LES PAGES ONT LEUR ADRESSE ; LES PAIEMENTS NE SE MONTRENT QU’AUX CABINETS', () => {
    const app = lire('../App.tsx')
    for (const chemin of [
      '/attestation',
      '/attestation/:numero',
      '/etablissement/attestations',
      '/etablissement/services',
      '/etablissement/paiements',
    ]) {
      expect(app, chemin).toContain(`path="${chemin}"`)
    }
    const services = lire('../screens/ServicesEtablissement.tsx')
    expect(services).toContain('{s.cabinet ? (')
    expect(services).toContain('EduQuali n’encaisse rien')
  })

  it('UNE ANNONCE COMPRISE PAR L’ABONNEMENT PRO SE COMPTE SANS ABONNEMENT ANNONCES', () => {
    const promotions = lire('../screens/Promotions.tsx')
    expect(promotions).toContain("const comprise = ou === 'PUBLIC' && (t?.abonnement.restantes ?? 0) > 0")
    expect(promotions).not.toContain('t?.abonnement.actif === true && t.abonnement.restantes > 0')
  })
})
