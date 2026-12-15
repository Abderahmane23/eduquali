import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { APPEL, PAGES, pageDe } from './contenu'

/*
 * Ce que le propriétaire a décidé pour le site, le 14/12, tenu phrase par
 * phrase.
 *
 * Un texte de page se réécrit souvent, et chaque réécriture peut y remettre
 * ce qui en a été retiré : un prix, un « tu », un second bouton, un chiffre
 * qui sonne bien. Rien de tout cela ne lève d'erreur. Ces épreuves lisent
 * TOUT le texte des quatre pages.
 */

/** Toutes les chaînes d'une page, à plat. */
function phrases(valeur: unknown): string[] {
  if (typeof valeur === 'string') return [valeur]
  if (Array.isArray(valeur)) return valeur.flatMap(phrases)
  if (valeur && typeof valeur === 'object') {
    return Object.entries(valeur)
      // Les chemins et les clés ne sont pas du texte lu.
      .filter(([cle]) => !['cle', 'chemin', 'inscription', 'visuel'].includes(cle))
      .flatMap(([, v]) => phrases(v))
  }
  return []
}

const gabarit = readFileSync('src/site/PagePublique.tsx', 'utf-8')
  .replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '')
  .replace(/\/\/[^\n]*/g, '')
const visuels = readFileSync('src/site/Visuels.tsx', 'utf-8')
  .replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '')
  .replace(/\/\/[^\n]*/g, '')

describe('les lecteurs, dans l’ordre décidé', () => {
  it('LES ÉTABLISSEMENTS D’ABORD, puis les élèves, puis les parents', () => {
    expect(PAGES.map((p) => p.cle)).toEqual([
      'ecoles',
      'eleves',
      'parents',
      'professeurs',
    ])
    // L'accueil est la page des écoles, centres et cabinets de formation.
    expect(pageDe('ecoles').chemin).toBe('/')
    expect(pageDe('ecoles').hero.surTitre).toMatch(/cabinets de formation/)
  })

  it('chaque page mène à l’inscription de son lecteur', () => {
    expect(pageDe('ecoles').inscription).toBe('/inscription/etablissement')
    expect(pageDe('eleves').inscription).toBe('/inscription/eleve')
    expect(pageDe('parents').inscription).toBe('/inscription/eleve')
    expect(pageDe('professeurs').inscription).toBe('/inscription/enseignant')
  })

  it('les routes existent', () => {
    const app = readFileSync('src/App.tsx', 'utf-8')
    for (const page of PAGES) {
      expect(app, page.chemin).toContain(`path="${page.chemin}"`)
      expect(app, page.inscription).toContain(`path="${page.inscription}"`)
    }
  })
})

describe('un seul appel à l’action', () => {
  it('LE MÊME, MOT POUR MOT', () => {
    expect(APPEL).toBe('Obtenez vos 60 jours d’essai gratuit')
  })

  it('le gabarit ne porte aucun autre bouton', () => {
    // Trois fois l'appel — en haut, après les étapes, en bas — et rien d'autre.
    expect((gabarit.match(/<Appel /g) ?? []).length).toBe(3)
    const boutons = [...gabarit.matchAll(/className=\{?[`"'][^`"']*\bbtn\b/g)]
    expect(boutons).toHaveLength(1)
  })
})

describe('ce que le site ne dit pas', () => {
  for (const page of PAGES) {
    const texte = phrases(page)

    it(`${page.cle} : AUCUN PRIX`, () => {
      for (const phrase of texte) {
        expect(phrase, phrase).not.toMatch(/GNF|FG\b|francs?\b|\d[\d\s\u00a0\u202f]*000/i)
      }
    })

    it(`${page.cle} : AUCUNE PREUVE INVENTÉE`, () => {
      /*
       * Ni nombre d'élèves, ni taux, ni superlatif. Les seuls nombres admis
       * sont ceux du produit : quinze places, soixante jours, trois étapes.
       */
      for (const phrase of texte) {
        expect(phrase, phrase).not.toMatch(/\d+\s*%/)
        expect(phrase, phrase).not.toMatch(
          /\b\d{3,}\b|milliers|leader|n°\s*1|numéro un|meilleur|révolutionn/i,
        )
        expect(phrase, phrase).not.toMatch(/témoign|ils nous font confiance/i)
      }
    })

    it(`${page.cle} : LE VOUVOIEMENT`, () => {
      for (const phrase of texte) {
        expect(phrase, phrase).not.toMatch(
          /(^|[^A-Za-zÀ-ÿ’'])(tu|ton|ta|tes|toi)([^A-Za-zÀ-ÿ]|$)|-toi\b|\bt’/i,
        )
      }
    })

    it(`${page.cle} : l’apostrophe typographique, partout`, () => {
      for (const phrase of texte) expect(phrase, phrase).not.toContain("'")
    })
  }
})

describe('ce que chaque page contient', () => {
  for (const page of PAGES) {
    it(`${page.cle} : un seul segment surligné, trois questions, trois étapes`, () => {
      expect(page.hero.titre.surligne.length).toBeGreaterThan(0)
      expect(page.constat.scenes).toHaveLength(3)
      expect(page.etapes.liste).toHaveLength(3)
      expect(page.atouts.length).toBeGreaterThanOrEqual(3)
      expect(page.questions.length).toBeGreaterThanOrEqual(4)
    })

    it(`${page.cle} : l’essai est dit en toutes lettres, et sans carte`, () => {
      expect(page.final.texte).toMatch(/Soixante jours/)
      expect(page.hero.rassure).toMatch(/Sans carte bancaire/)
    })
  }

  it('les établissements lisent d’abord leur première objection : le courant', () => {
    // C'est la première chose relevée dans la presse guinéenne.
    expect(pageDe('ecoles').questions[0].question).toMatch(/connexion/)
    expect(pageDe('ecoles').questions[0].reponse).toMatch(/courant/)
  })
})

describe('les visuels', () => {
  it('UN EXEMPLE SE DIT', () => {
    /*
     * Les cartes dessinées portent des noms et des nombres inventés pour
     * l'illustration. Sans le mot « Exemple », « 18 présences sur 22 » se
     * lirait comme un résultat mesuré chez un client.
     */
    for (const carte of [
      'function Tableau()',
      'function Classe()',
      'function Direct()',
      'function Cours()',
      'function Candidature()',
      'function Annonce()',
    ]) {
      const debut = visuels.indexOf(carte)
      expect(debut, carte).toBeGreaterThan(0)
      const corps = visuels.slice(debut, visuels.indexOf('\n}\n', debut))
      expect(corps, carte).toContain('<Exemple />')
    }
  })

  it('chaque capture citée existe, avec sa taille et son texte de remplacement', () => {
    const captures = [...visuels.matchAll(/src: '(\/apercus\/[^']+)'/g)].map((m) => m[1])
    expect(captures.length).toBeGreaterThanOrEqual(1)
    for (const chemin of captures) {
      expect(existsSync(`public${chemin}`), chemin).toBe(true)
    }
    expect((visuels.match(/alt: '/g) ?? []).length).toBe(captures.length)
    expect((visuels.match(/largeur: \d+/g) ?? []).length).toBe(captures.length)
  })

  it('LES VISUELS NE MONTRENT NI PRIX, NI NUMÉRO, NI TUTOIEMENT', () => {
    /*
     * Les captures de l'application reprises d'abord montraient « 25 000 GNF »
     * et « Tu lèves la main ». Un texte de page peut être irréprochable et
     * l'image à côté dire le contraire : ce sont les images qu'on regarde.
     */
    expect(visuels).not.toMatch(/GNF|\d\s?000/)
    expect(visuels).not.toMatch(/\b6\d{8}\b/)
    expect(visuels).not.toMatch(/(^|[^A-Za-zÀ-ÿ’'])(tu|ton|ta|tes|toi)([^A-Za-zÀ-ÿ]|$)/i)
    // La seule capture gardée est la preuve de présence.
    const captures = [...visuels.matchAll(/src: '(\/apercus\/[^']+)'/g)].map((m) => m[1])
    expect(captures).toEqual(['/apercus/bande-preuve.png'])
  })

  it('chaque visuel demandé par une page est dessiné', () => {
    const demandes = new Set(
      PAGES.flatMap((p) => [
        p.hero.visuel,
        ...p.atouts.flatMap((a) => (a.visuel ? [a.visuel] : [])),
      ]),
    )
    for (const nom of demandes) {
      const dessine =
        visuels.includes(`nom === '${nom}'`) || visuels.includes(`  ${nom}: {`)
      expect(dessine, nom).toBe(true)
    }
  })
})

describe('un seul mot par chose', () => {
  it('ON CRÉE DES CLASSES VIRTUELLES, ON NE LES « OUVRE » PAS', () => {
    // Décision du propriétaire, 15/12 : « ouvrir vos classes » se lisait comme
    // ouvrir une salle de plus dans l'école.
    const ecole = readFileSync('src/screens/Ecole.tsx', 'utf-8')
    for (const texte of [...PAGES.flatMap(phrases), ecole]) {
      expect(texte).not.toMatch(/ouvr(ir|ez|e) (vos|votre|une|des|sa) classes?/i)
    }
    expect(pageDe('ecoles').etapes.titre).toContain('créer vos classes virtuelles')
  })
})

describe('ce que la passe critique a relevé', () => {
  it('AUCUN VISUEL NE SE MONTRE DEUX FOIS DE SUITE', () => {
    /*
     * Sur trois pages, la carte du haut revenait dans la première rangée :
     * la même image deux fois se lit comme un gabarit qu'on a oublié de
     * remplir.
     */
    for (const page of PAGES) {
      const suite = [page.hero.visuel, ...page.atouts.map((a) => a.visuel)]
      for (let i = 1; i < suite.length; i += 1) {
        if (suite[i]) expect(suite[i], `${page.cle}, rangée ${i}`).not.toBe(suite[i - 1])
      }
      expect(page.atouts[0].visuel, page.cle).not.toBe(page.hero.visuel)
    }
  })

  it('le texte sous le titre commence par le lecteur, pas par le produit', () => {
    for (const page of PAGES) {
      expect(page.hero.texte, page.cle).not.toMatch(/^EduQuali/)
    }
  })

  it('un titre de section n’est pas un décompte', () => {
    for (const page of PAGES) {
      expect(page.etapes.titre, page.cle).not.toMatch(/^(Deux|Trois|Quatre|Cinq|\d)/)
    }
  })
})

describe('le mouvement ne cache rien', () => {
  it('le contenu est visible sans script, et pour qui demande moins de mouvement', () => {
    // C'est le script qui masque puis révèle : sans lui, rien n'est caché.
    expect(gabarit).toContain("noeud.dataset.apparition = 'attend'")
    expect(gabarit).toContain("'(prefers-reduced-motion: reduce)'")
    expect(gabarit).toContain("typeof IntersectionObserver === 'undefined'")
    const css = readFileSync('src/styles/app.css', 'utf-8')
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\[data-apparition='attend'\]/,
    )
  })

  it('UNE SECTION QUI ATTEND N’EST JAMAIS INVISIBLE', () => {
    /*
     * La première version posait `opacity: 0`. Mesurée dans un navigateur
     * dont les images n'avancent pas, toute la page restait invisible : le
     * texte attendait une animation. Elle glisse, elle ne se masque pas.
     */
    const css = readFileSync('src/styles/app.css', 'utf-8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    )
    const regles = [...css.matchAll(/\[data-apparition[^{]*\{([^}]*)\}/g)].map(
      (m) => m[1],
    )
    expect(regles.length).toBeGreaterThan(2)
    for (const regle of regles) {
      expect(regle).not.toMatch(/opacity|visibility|display/)
    }
  })
})
