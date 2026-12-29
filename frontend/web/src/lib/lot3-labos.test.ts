import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TARIFS } from './formules'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot 3, les labos à soi (28/12)', () => {
  it('UN LABO COMPRIS PAR MOIS, PUIS 50 000 GNF, LUS DANS LE FICHIER', () => {
    expect(TARIFS.studio.labosCompris).toBe(1)
    expect(TARIFS.studio.prixLaboGnf).toBe(50000)
    expect(lire('../screens/Studio.tsx')).toContain('prix={TARIFS.studio.prixLaboGnf}')
  })

  it('L’ANIMATION ÉCRITE PAR L’IA NE S’AFFICHE QUE DANS UN CADRE ISOLÉ', () => {
    for (const fichier of ['../components/LaboOuvert.tsx', '../screens/Studio.tsx', '../admin/Labos.tsx']) {
      const source = lire(fichier)
      expect(source).toContain('sandbox="allow-scripts"')
      expect(source).not.toMatch(/sandbox="[^"]*allow-same-origin/)
    }
    const serveur = lire('../../../../backend/api/[[...route]].ts')
    // Le serveur refuse le réseau et pose une règle de sécurité en tête.
    expect(serveur).toContain('function documentDuLabo(brut: string): string | null')
    expect(serveur).toContain("default-src \\'none\\'")
    expect(serveur).toContain('if (interdits.some((motif) => motif.test(html))) return null')
  })

  it('L’ÉQUIPE VALIDE AVANT LES ÉLÈVES', () => {
    const serveur = lire('../../../../backend/api/[[...route]].ts')
    expect(serveur).toContain("if (!data || (data.statut !== 'VALIDE' && data.owner_id !== userId))")
    expect(serveur).toContain("// Un visiteur : seulement un labo validé.")
    expect(lire('../admin/AdminApp.tsx')).toContain("{ to: '/labos', mot: 'Labos', fin: false }")
  })

  it('LE LABO SE JOINT AUX COURS EN DIRECT ET AUX COURS VIDÉO, ET S’OUVRE CHEZ L’ÉLÈVE', () => {
    expect(lire('../screens/CourseStudio.tsx')).toContain('<ChoixDuLabo valeur={labo} onChange={setLabo} />')
    expect(lire('../screens/CoursEnDirect.tsx')).toContain('to="/studio?outil=labo"')
    expect(lire('../screens/Courses.tsx')).toContain('to={cheminDuLabo(c.labo)}')
    expect(lire('../screens/Live.tsx')).toContain('to={cheminDuLabo(seance.labo)}')
    expect(lire('../App.tsx')).toContain('path="/labo/perso/:id"')
  })

  it('LES CLIPS COURTS : LA VIDÉO TRANSCRITE, TROIS EXTRAITS, LE MP4 À TÉLÉCHARGER', () => {
    const serveur = lire('../../../../backend/api/[[...route]].ts')
    expect(serveur).toContain("await video.generateCaptions(source.videoId, 'fr')")
    expect(serveur).toContain('p.fin - p.debut >= 15 && p.fin - p.debut <= 75')
    expect(serveur).toContain('const id = await video.createClip({')
    expect(serveur).toContain("'STUDIO_CLIPS'] as const")
    const ecran = lire('../screens/Studio.tsx')
    expect(ecran).toContain("{ cle: 'clips', titre: 'Clips courts'")
    expect(ecran).toContain('Télécharger le MP4')
  })
})
