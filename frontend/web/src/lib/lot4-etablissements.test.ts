import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FORMULES_ECOLE } from './formules'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 4, les établissements et cabinets (29/12)', () => {
  it('TROIS ABONNEMENTS, LUS DANS LE FICHIER ; ULTIME PLAFONNÉ À 5 000 000 GNF', () => {
    expect(FORMULES_ECOLE.map((f) => [f.code, f.prixParEleveGnf])).toEqual([
      ['BASIC', 4000],
      ['PRO', 7000],
      ['ULTIME', 10000],
    ])
    expect(FORMULES_ECOLE[2].plafondGnf).toBe(5000000)
    const tarifs = lire('../site/Tarifs.tsx')
    expect(tarifs).not.toMatch(/\d[\d\s\u00a0\u202f]*000/)
  })

  it('LE SERVEUR FACTURE AU PRIX DE LA FORMULE ET BRIDE LES SERVICES', () => {
    const serveur = lire('../../../../backend/api/[[...route]].ts')
    expect(serveur).not.toContain('p_prix: TARIF_ECOLE_PAR_ELEVE')
    expect(serveur).toContain('const tropDeProfesseurs = await refusDeProfesseurs(institutionId)')
    expect(serveur).toContain('if ((dejaComprises ?? 0) >= formule.seancesParMois) couverte = null')
    expect(serveur).toContain('const parJour = await assistantDuJour(userId)')
    expect(serveur).toContain('const commun = await studioDeLEcole(userId, debutDuMois)')
  })

  it('L’ESPACE : PROFESSEURS, ÉLÈVES, VIDÉOS, PROFIL', () => {
    const app = lire('../App.tsx')
    for (const chemin of ['/etablissement/professeurs', '/etablissement/eleves', '/etablissement/videos']) {
      expect(app).toContain(`path="${chemin}"`)
    }
    expect(lire('../screens/Profile.tsx')).toContain('<Field label="Site web">')
    expect(lire('../lib/format.ts')).toContain("TRAINING_CENTER: 'Cabinet ou centre de formation'")
  })
})
