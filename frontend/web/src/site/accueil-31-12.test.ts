import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ACCUEIL, FONCTIONNALITES, TEMOIGNAGES, pageDe } from './contenu'
import { MENU_DU_SITE, ONGLETS_AU_PLUS } from './LiensDuSite'
import { dureeCourte, rangeeDeCours } from './vitrine'
import { INTERVALLE_DU_CARROUSEL, suivant } from './CarrouselDuHero'

/**
 * L'accueil du site (31/12) : les cabinets de formation et les écoles
 * d'abord. Les élèves et les professeurs gardent leur page, sous une liste.
 */
const accueil = readFileSync('src/site/AccueilDuSite.tsx', 'utf-8')
const app = readFileSync('src/App.tsx', 'utf-8')
const pied = readFileSync('src/site/PiedDuSite.tsx', 'utf-8')

describe('l’accueil des cabinets et des écoles', () => {
  it('LES SECTIONS DANS L’ORDRE DEMANDÉ', () => {
    const reperes = [
      '<CarrouselDuHero ecrans={page.hero.carrousel} />',
      'id="vitrine-tous"',
      'id="vitrine-pro"',
      'page.benefices.liste',
      'id="fonctions"',
      'TEMOIGNAGES.liste',
      'page.etapes.liste',
      'page.questions.map',
    ]
    const places = reperes.map((r) => accueil.indexOf(r))
    for (const p of places) expect(p).toBeGreaterThan(-1)
    expect([...places].sort((a, b) => a - b)).toEqual(places)
  })

  it('LE HAUT DE PAGE : À QUI ELLE PARLE, UN TITRE EN DEUX TEMPS, UN SEUL APPEL', () => {
    expect(ACCUEIL.hero.surTitre).toBe('Pour les établissements scolaires, les centres de formation et les cabinets')
    expect(ACCUEIL.hero.titre.avant).toBe('Mettez vos formations en ligne. ')
    expect(ACCUEIL.hero.titre.surligne).toBe('Touchez toute la Guinée.')
    expect(ACCUEIL.appel).toBe('Essayer gratuitement')
    expect(ACCUEIL.inscription).toBe('/inscription/etablissement')
    // Le même appel dans l'en-tête, vers le même parcours.
    expect(app).toMatch(/to="\/inscription\/etablissement">\s+<span className="entete__long">Essayer gratuitement<\/span>/)
    expect(ACCUEIL.hero.rassure).toBe('60 jours gratuits, sans carte bancaire.')
  })

  it('LES COURS : DE VRAIS COURS D’ABORD, DES EXEMPLES SEULEMENT POUR COMPLÉTER UNE RANGÉE', () => {
    const exemples = ACCUEIL.cours.exemples.professionnels
    const vrai = (n: number) => ({ id: `c${n}`, titre: `Cours ${n}`, minutes: 60, etablissement: null, formateur: 'X', matiere: null })
    expect(rangeeDeCours([vrai(1), vrai(2), vrai(3), vrai(4)], exemples).every((c) => c.id)).toBe(true)
    const complete = rangeeDeCours([vrai(1)], exemples)
    expect(complete).toHaveLength(3)
    expect(complete.filter((c) => !c.id)).toHaveLength(2)
    // Un exemple ne se lit jamais comme un client : son établissement le dit.
    for (const c of [...ACCUEIL.cours.exemples.tous, ...exemples]) {
      expect(c.etablissement).toMatch(/Exemple/)
    }
    // Il ne mène nulle part : seul un vrai cours ouvre sa fiche.
    expect(accueil).toMatch(/\{carte\.id \? \(\s+<Link to=\{`\/cours\//)
  })

  it('LA DURÉE EN BAS À DROITE DE LA VIGNETTE', () => {
    expect(dureeCourte(145)).toBe('2 h 25')
    expect(dureeCourte(120)).toBe('2 h')
    expect(dureeCourte(45)).toBe('45 min')
    expect(dureeCourte(0)).toBeNull()
    expect(accueil).toMatch(/vitrine__duree/)
    expect(readFileSync('src/styles/app.css', 'utf-8')).toMatch(/\.vitrine__duree \{[^}]*inset-block-end: 10px;[^}]*inset-inline-end: 10px;/)
  })

  it('TROIS BÉNÉFICES, ET LES EXEMPLES DU STUDIO IA AU TROISIÈME', () => {
    expect(ACCUEIL.benefices.liste.map((b) => b.titre)).toEqual([
      'Touchez toute la Guinée',
      'Gardez tout à votre nom',
      'Créez plus vite avec l’IA',
    ])
    const studio = ACCUEIL.benefices.liste[2].exemples ?? []
    expect(studio.some((e) => /laboratoires interactifs/.test(e))).toBe(true)
  })

  it('LES FONCTIONS DEMANDÉES, UNE CARTE CHACUNE', () => {
    const titres = ACCUEIL.fonctions.cartes.map((c) => c.titre)
    expect(titres).toEqual([
      'Des groupes d’échange',
      'Enregistrez une fois, vendez sans limite',
      'Des laboratoires interactifs',
      'La gestion de vos apprenants',
      'Un tableau de bord',
      'Un seul lien',
      'L’invitation par SMS',
      'Un réseau d’apprenants élargi',
      'Le Studio IA',
    ])
  })

  it('RIEN D’INVENTÉ : NI CHIFFRE DE CLIENTS, NI PROMESSE DE CE QUI N’EXISTE PAS', () => {
    const tout = JSON.stringify(ACCUEIL) + JSON.stringify(pageDe('ecoles'))
    expect(tout).not.toMatch(/\d+\s*\+|\d+\s+(écoles|cabinets|clients|établissements)\b/)
    // Le PDF devient des fiches chez l'apprenant ; pas un cours écrit pour l'établissement.
    expect(tout).not.toMatch(/PDF[^"]*cours écrit/)
    expect(TEMOIGNAGES.liste.map((t) => t.nom)).toEqual(['Ibrahim Sylla', 'Mariam Condé', 'Mamadou Sako'])
  })

  it('LE MENU : QUATRE ONGLETS, DANS L’ORDRE DONNÉ (31/12)', () => {
    expect(MENU_DU_SITE.map((e) => e.libelle)).toEqual([
      'Écoles et cabinets',
      'Labos',
      'Professeurs',
      'Tarifs',
    ])
    expect(MENU_DU_SITE.length).toBeLessThanOrEqual(ONGLETS_AU_PLUS)
    // Les élèves, les parents, les fonctionnalités et les Olympiades gardent
    // leur porte au pied de page.
    for (const chemin of ['/eleves', '/parents', '/fonctionnalites', '/olympiades']) {
      expect(pied, chemin).toContain(`to="${chemin}"`)
    }
  })

  it('UNE SEULE PAGE POUR LES ÉCOLES ET LES CABINETS ; /cabinets Y MÈNE', () => {
    expect(pageDe('ecoles').onglet).toBe('Écoles et cabinets')
    expect(app).toContain('<Route path="/cabinets" element={<Navigate to="/ecoles" replace />} />')
    expect(pied).toContain('Bientôt au Sénégal, au Mali, au Burkina Faso et en Côte d’Ivoire.')
  })

  it('LE CARROUSEL : CINQ ÉCRANS, TROIS SECONDES, ARRÊTÉ AU SURVOL ET SANS ANIMATION SI DEMANDÉ', () => {
    expect(ACCUEIL.hero.carrousel.map((e) => e.visuel)).toEqual([
      'tableau-marque',
      'labo',
      'direct',
      'studio',
      'catalogue',
    ])
    expect(INTERVALLE_DU_CARROUSEL).toBe(3000)
    expect(suivant(4, 5)).toBe(0)
    const carrousel = readFileSync('src/site/CarrouselDuHero.tsx', 'utf-8')
    expect(carrousel).toContain('onMouseEnter={() => setArret(true)}')
    expect(carrousel).toContain("(prefers-reduced-motion: reduce)")
    // Seul le premier écran se charge tout de suite.
    expect(carrousel).toContain('prioritaire={index === 0}')
  })

  it('LA PAGE DES FONCTIONNALITÉS : HUIT BLOCS FERMÉS', () => {
    expect(FONCTIONNALITES.liste.map((f) => f.titre)).toEqual([
      'Assistant IA',
      'Studio IA',
      'Labos',
      'Olympiades',
      'Cours en direct',
      'Cours vidéo',
      'Examens et quiz',
      'Classes virtuelles',
    ])
  })
})

describe('la promesse « vos contenus restent à vous »', () => {
  it('EST TENUE PAR LES CONDITIONS D’UTILISATION', () => {
    const legal = readFileSync('src/screens/Legal.tsx', 'utf-8')
    expect(legal).toMatch(/restent à vous : le professeur, le formateur\s+ou l’établissement qui les publie en garde la propriété/)
  })
})
