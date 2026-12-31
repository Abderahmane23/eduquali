import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { POURCENT_COMMISSION, POURCENT_PROFESSEUR } from '../lib/formules'
import { PAGES, pageDe, typographie } from './contenu'
import { LIENS_DU_SITE, MENU_DU_SITE, ONGLETS_AU_PLUS } from './LiensDuSite'
import { resumeDesTarifs } from './Tarifs'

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
      .filter(([cle]) => !['cle', 'chemin', 'inscription', 'visuel', 'icone'].includes(cle))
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
  it('L’ACCUEIL POUR LES CABINETS ET LES ÉCOLES (31/12), chacun avec sa page', () => {
    // 31/12 : le site sert d'abord les cabinets de formation et les écoles ;
    // les cabinets ont leur page, à /cabinets.
    expect(PAGES.map((p) => p.cle)).toEqual([
      'ecoles',
      'cabinets',
      'eleves',
      'parents',
      'professeurs',
    ])
    expect(pageDe('cabinets').chemin).toBe('/cabinets')
    // La première page est l'accueil (`AccueilDuSite`, 28/12) ; la page des
    // professeurs passe à /enseignants, les écoles gardent la leur.
    expect(pageDe('professeurs').chemin).toBe('/enseignants')
    expect(pageDe('ecoles').chemin).toBe('/ecoles')
    expect(pageDe('ecoles').hero.surTitre).toBe('Pour les écoles')
    expect(pageDe('cabinets').hero.surTitre).toMatch(/cabinets et centres de formation/)
  })

  it('chaque page mène à l’inscription de son lecteur', () => {
    expect(pageDe('ecoles').inscription).toBe('/inscription/etablissement')
    expect(pageDe('eleves').inscription).toBe('/inscription/eleve')
    // Le parcours parent : le même compte élève, expliqué au parent (19/12).
    expect(pageDe('parents').inscription).toBe('/inscription/parent')
    expect(pageDe('professeurs').inscription).toBe('/inscription/enseignant')
  })

  it('trois portes et les tarifs, chacune à une adresse qui existe (18/12)', () => {
    const app = readFileSync('src/App.tsx', 'utf-8')
    // Les professeurs d'abord, sur la première page (19/12).
    // Cinq onglets au plus (23/12) : six débordaient à 840 px. Les
    // laboratoires et les Olympiades se rangent sous « Activités ».
    // 28/12 : « Professeurs » devient « Accueil », « Élèves et parents » sort.
    // 28/12 au soir : « Fonctionnalités » remplace « Activités », et les
    // cabinets de formation rejoignent les établissements.
    // 29/12 : « Entreprises et services » ajouté au lot 5, retiré le soir même.
    // 31/12 : les cabinets et les écoles d'abord ; les élèves et les
    // professeurs sous une liste. L'enseigne mène à l'accueil.
    expect(MENU_DU_SITE.map((e) => e.libelle)).toEqual([
      'Cabinets',
      'Écoles',
      'Fonctionnalités',
      'Tarifs',
      'Professeurs et élèves',
    ])
    expect(MENU_DU_SITE.length).toBeLessThanOrEqual(ONGLETS_AU_PLUS)
    expect(ONGLETS_AU_PLUS).toBe(5)
    expect(LIENS_DU_SITE.map((l) => l.libelle)).toEqual([
      'Cabinets',
      'Écoles',
      'Fonctionnalités',
      'Tarifs',
      'Professeurs',
      'Élèves',
      'Parents',
      'Laboratoires',
      'Olympiades',
    ])
    // L'accueil n'a plus d'onglet : l'enseigne y mène.
    expect(app).toContain('<Link to="/" className="entete__marque">')
    for (const lien of LIENS_DU_SITE) {
      expect(app, lien.chemin).toContain(`path="${lien.chemin}"`)
    }
  })

  it('LES TARIFS NE TAPENT AUCUN MONTANT : ils lisent le fichier que le serveur facture', () => {
    const tarifs = readFileSync('src/site/Tarifs.tsx', 'utf-8')
    expect(tarifs).toContain("from '../lib/formules'")
    expect(tarifs).not.toMatch(/\d[\d\s\u00a0\u202f]*000/)
    expect(tarifs).not.toMatch(/\d+\s*%/)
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
  it('UN APPEL PAR PAGE, qui nomme le compte créé', () => {
    /*
     * Un appel par page depuis le 18/12 : il nomme le compte qu'on crée
     * (revue de navigation). Un verbe d'abord, et le même trois fois sur
     * la page — c'est le gabarit qui le pose.
     */
    // 31/12 : les écoles et les cabinets ont le même appel que l'accueil et
    // l'en-tête, l'essai de soixante jours d'un établissement.
    expect(PAGES.map((p) => p.appel)).toEqual([
      'Essayer gratuitement',
      'Essayer gratuitement',
      'Trouver un cours',
      'Créer le compte de mon enfant',
      'Publier mon cours',
    ])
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
        // Un seul pourcentage a le droit d'être écrit : la commission et la
        // part du professeur, lues dans le fichier que le serveur facture.
        for (const pourcent of phrase.match(/\d+\s*%/g) ?? []) {
          expect([POURCENT_COMMISSION, POURCENT_PROFESSEUR], phrase).toContain(pourcent)
        }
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
      if (page.constat) expect(page.constat.scenes).toHaveLength(3)
      expect(page.etapes.liste).toHaveLength(3)
      // Deux pour les parents depuis le 19/12 : la présence et le professeur,
      // dans l'ordre de la revue ; le reste est dans les étapes et la FAQ.
      expect(page.atouts.length).toBeGreaterThanOrEqual(page.cle === 'parents' ? 2 : 3)
      // De trois à cinq (19/12) : « les pages ont trop de texte ».
      expect(page.questions.length).toBeGreaterThanOrEqual(3)
      expect(page.questions.length).toBeLessThanOrEqual(5)
    })

    it(`${page.cle} : AUCUN PARAGRAPHE DE PLUS DE DEUX PHRASES (19/12)`, () => {
      // Demande du propriétaire : « un paragraphe ne doit pas dépasser deux
      // phrases ». Une phrase se termine par . ? ! ou …, suivie d'une espace
      // ou de la fin du texte.
      const textes: string[] = []
      const visiter = (v: unknown) => {
        if (typeof v === 'string') textes.push(v)
        else if (Array.isArray(v)) v.forEach(visiter)
        else if (v && typeof v === 'object') Object.values(v).forEach(visiter)
      }
      visiter(page)
      for (const texte of textes) {
        const n = (texte.match(/[^.!?…]+[.!?…]+(?=\s|$)/g) ?? []).length
        expect(n, texte).toBeLessThanOrEqual(2)
      }
    })

    it(`${page.cle} : ce qui est gratuit est dit en toutes lettres`, () => {
      if (page.cle === 'professeurs') {
        // Pas d'essai à promettre à qui ne paie rien : l'inscription et la
        // publication sont gratuites, et la commission est dite (19/12).
        expect(page.hero.rassure).toMatch(/publication de cours sont gratuites/)
        expect(page.hero.rassure).toMatch(/prélève/)
        expect(page.final.texte).toMatch(/gratuitement/)
        return
      }
      expect(page.final.texte).toMatch(/Soixante jours/)
      expect(page.hero.rassure).toMatch(/sans carte bancaire/i)
    })
  }

  it('les établissements lisent d’abord leur première objection : le courant', () => {
    // C'est la première chose relevée dans la presse guinéenne.
    expect(pageDe('ecoles').questions[0].question).toMatch(/connexion/)
    expect(pageDe('ecoles').questions[0].reponse).toMatch(/courant/)
  })
})

describe('les visuels', () => {
  const ecrans = [...visuels.matchAll(/^  ([a-z]+): \{\s*alt: '([^']+)'/gm)].map(
    (m) => ({ nom: m[1], alt: m[2] }),
  )

  it('PLUS DE MENTION « EXEMPLE » SUR LES ÉCRANS (19/12)', () => {
    /*
     * Retirée à la demande du propriétaire. Les écrans restent ceux d'un
     * établissement fictif, nommé « Groupe scolaire Exemple » dans la
     * capture : aucun nom de client n'y figure.
     */
    expect(visuels).not.toMatch(/visuel__exemple|Exemple :/)
    expect((visuels.match(/<img/g) ?? []).length).toBe(1)
  })

  it('DE VRAIS ÉCRANS, qui existent et qui se décrivent', () => {
    // Demande du propriétaire, 15/12 : des captures de l'application, à la
    // place des cartes dessinées.
    expect(ecrans.length).toBeGreaterThanOrEqual(12)
    for (const { nom, alt } of ecrans) {
      expect(existsSync(`public/ecrans/${nom}.webp`), nom).toBe(true)
      expect(existsSync(`public/ecrans/${nom}-280.webp`), nom).toBe(true)
      // Le texte de remplacement dit ce qu'on y voit, pas « capture d'écran ».
      expect(alt.length, nom).toBeGreaterThan(30)
      expect(alt, nom).not.toMatch(/capture/i)
    }
    // La place est réservée : rien ne saute au chargement.
    expect(visuels).toContain('width={560}')
    expect(visuels).toContain('height={867}')
  })

  it('une page reste légère : 30 Ko au plus par écran, 15 Ko en petite taille', () => {
    // 16/12 : 22 à 35 Ko chacun, en 600 px, pour 272 px affichés. Le
    // navigateur choisit la taille par `srcset` et n'en charge qu'une.
    expect(visuels).toContain('-280.webp 280w')
    expect(visuels).toContain('sizes="272px"')
    for (const { nom } of ecrans) {
      expect(statSync(`public/ecrans/${nom}.webp`).size, nom).toBeLessThan(30_000)
      expect(statSync(`public/ecrans/${nom}-280.webp`).size, nom).toBeLessThan(15_000)
    }
  })

  it('LES DONNÉES DES ÉCRANS NE PORTENT NI PRIX, NI NUMÉRO, NI ÉTABLISSEMENT RÉEL', () => {
    /*
     * Une image ne se relit pas en épreuve : on relit ce qui l'a produite.
     * Les captures d'avant montraient « 25 000 GNF », « Tu lèves la main » et
     * des numéros d'exemple qui ressemblaient à des vrais.
     *
     * Une exception, demandée le 22/12 : la bibliothèque (`catalogue`), prise
     * sur l'application web, montre des cours à vendre et donc leur prix. Le
     * texte de remplacement, lui, ne porte toujours aucun montant.
     */
    const source = readFileSync(
      '../mobile/tool/captures/site_test.dart',
      'utf-8',
    ).replace(/\/\/[^\n]*/g, '')
    expect(source).not.toMatch(/GNF|price: [1-9]|prix: [1-9]/)
    expect(source).not.toMatch(/\b6\d{8}\b/)
    expect(source).not.toMatch(/Gamal|Kofi|Nongo|Sonfonia/i)
    expect(source).not.toMatch(/(^|[^A-Za-zÀ-ÿ’'])(tu|ton|ta|tes|toi)([^A-Za-zÀ-ÿ]|$)/i)
    expect(visuels).not.toMatch(/GNF|\d\s?000/)
  })

  it('chaque visuel demandé par une page est dessiné', () => {
    const demandes = new Set(
      PAGES.flatMap((p) => [
        p.hero.visuel,
        ...[...p.atouts, ...(p.aussi?.atouts ?? [])].flatMap((a) =>
          a.visuel ? [a.visuel] : [],
        ),
      ]),
    )
    for (const nom of demandes) {
      expect(ecrans.map((e) => e.nom), nom).toContain(nom)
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

  /*
   * 17/12 : « les textes sont trop grands, je ne vois qu’une partie ». Le
   * titre et la phrase dessous se lisent d’un coup d’œil, ou pas du tout.
   */
  /*
   * Le panel de directeurs simulés (18/12) : un fondateur découvrait à la
   * septième question que les familles paient chaque place, et se demandait
   * qui était derrière le site avant de cliquer.
   */
  it('QUI PAIE UNE SÉANCE se dit dans « Les cours », pas seulement dans la FAQ', () => {
    const cours = pageDe('ecoles').atouts.find((a) => a.rubrique === 'Les cours')
    // Décision du 19/12 : les séances des professeurs de l'école sont
    // comprises dans son abonnement.
    expect(cours?.texte).toMatch(/comprises dans\s+l’abonnement/)
    // Les revues du 18/12 : dire ce que le lecteur peut faire. Un cours
    // interrompu se rattrape ; il ne « continue » pas pendant une coupure.
    // Revue du 19/12 : l'offre complète de l'école en tête.
    expect(pageDe('ecoles').hero.texte).toMatch(/comptes dédiés/)
    expect(pageDe('ecoles').hero.texte).not.toMatch(/coupure/)
  })

  it('CE QUI EST GRATUIT ET CE QUI SE PAIE se lit à côté du premier bouton', () => {
    // « 60 jours d’essai gratuit » se lisait comme des cours gratuits.
    // L'accueil n'y est plus depuis le 19/12, à la demande du propriétaire :
    // qui paie une séance s'y lit dans « Les cours », juste en dessous.
    for (const cle of ['eleves', 'parents'] as const) {
      expect(pageDe(cle).hero.rassure, cle).toMatch(/à la réservation/)
    }
  })

  it('la promesse la plus forte est expliquée : comment la présence est comptée', () => {
    const q = pageDe('ecoles').questions.find((x) => /présence est-elle comptée/.test(x.question))
    expect(q?.reponse).toMatch(/entre/)
    expect(q?.reponse).toMatch(/enregistrement regardé plus tard ne s’ajoute pas/)
  })

  it('le numéro, dans « Vos questions » et en bas de page, plus sous l’appel du haut (30/12)', () => {
    // Sous le premier bouton, la rassurance seule (décision du 20/12).
    const gabarit = readFileSync('src/site/PagePublique.tsx', 'utf-8')
    const haut = gabarit.slice(gabarit.indexOf('<header className="site-hero">'), gabarit.indexOf('</header>'))
    expect(haut).not.toMatch(/lienTelephone\(NUMEROS/)
    const bas = gabarit.slice(gabarit.indexOf('</header>'))
    expect(bas.match(/lienTelephone\(/g)?.length).toBeGreaterThanOrEqual(2)
  })

  it('LE HAUT DE PAGE TIENT EN 30 MOTS, et un bloc en deux phrases', () => {
    const mots = (t: string) => t.split(/\s+/).filter((m) => /\p{L}|\d/u.test(m)).length
    const phrases = (t: string) => (t.match(/[.?!](\s|$)/g) ?? []).length
    for (const page of PAGES) {
      const { avant, surligne, apres } = page.hero.titre
      // 30 et non plus 25 : les phrases des revues du 18/12 disent ce que l'on
      // peut faire, et un verbe de plus vaut mieux qu'un slogan de moins.
      // 50 depuis le 19/12 : le texte des revues dit l'offre complète en
      // deux phrases, et le propriétaire l'a demandé tel quel.
      expect(mots(`${avant}${surligne}${apres} ${page.hero.texte}`), page.cle).toBeLessThanOrEqual(50)
      for (const atout of page.atouts) {
        expect(phrases(atout.texte), `${page.cle} : ${atout.titre}`).toBeLessThanOrEqual(2)
      }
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

describe('la revue du 15/12', () => {
  it('« SANS RIEN PAYER » NE SE DIT QU’À QUI NE PAIE RIEN', () => {
    /*
     * Une séance en direct se règle à la réservation, essai compris : le
     * serveur refuse un prix nul. Les pages des élèves et des parents
     * promettaient soixante jours « sans rien payer ».
     */
    for (const cle of ['eleves', 'parents'] as const) {
      const page = pageDe(cle)
      expect(page.final.texte, cle).toMatch(/à la réservation/)
      for (const phrase of phrases(page)) {
        expect(phrase, phrase).not.toMatch(/sans rien payer|tout ouvert/i)
      }
    }
  })

  it('l’accueil porte les sections de la revue du 19/12', () => {
    const accueil = pageDe('ecoles')
    // Trois bénéfices : organiser, suivre, garder les cours accessibles.
    expect(accueil.constat?.scenes.map((s) => s.question)).toEqual([
      'Organiser vos classes',
      'Suivre les présences',
      'Garder les cours accessibles',
    ])
    expect(accueil.roles?.vues).toHaveLength(4)
    expect(accueil.donnees?.points).toHaveLength(3)
    // Trois piliers, et le reste en plus discret.
    // La suite complète (19/12) : les cours, les quiz, les groupes,
    // l'assistant, la présence, le classement. Les laboratoires, ouverts le
    // 21/12, y entrent le 22/12 avec leur capture.
    expect(accueil.atouts.map((a) => a.rubrique)).toEqual([
      'Les cours',
      'Les quiz',
      'Les laboratoires',
      'Les groupes',
      'L’assistant IA',
      'La présence',
      'Le classement',
    ])
    // La marque blanche s'y ajoute le 31/12.
    expect(accueil.aussi?.atouts).toHaveLength(3)
  })

  it('CHAQUE SECTION ÉCRITE EST AFFICHÉE', () => {
    // Elles sont facultatives : le gabarit peut en oublier une sans rien dire.
    for (const section of ['constat', 'aussi', 'roles', 'donnees']) {
      expect(gabarit, section).toContain(`page.${section} ?`)
    }
  })

  it('les espaces insécables sont posées partout', () => {
    expect(typographie('Le cours a-t-il eu lieu ?')).toBe('Le cours a-t-il eu lieu\u202f?')
    expect(typographie('« Vérifié »')).toBe('«\u00a0Vérifié\u00a0»')
    for (const phrase of PAGES.flatMap(phrases)) {
      expect(phrase, phrase).not.toMatch(/ [?!;:»]|« /)
    }
  })

  it('« Essayer gratuitement », dans l’en-tête, mène à l’inscription d’un établissement', () => {
    // 31/12 : le site sert d'abord les cabinets et les écoles. Les élèves et
    // les professeurs s'inscrivent depuis leur page (revue du 19/12 : le
    // bouton générique menait au choix du profil).
    const app = readFileSync('src/App.tsx', 'utf-8')
    expect(app).toContain('<Link className="btn btn--primary" to="/inscription/etablissement">')
  })

  it('LE LIEN PARTAGÉ DIT CE QUE DIT LA PAGE', () => {
    const tete = readFileSync('index.html', 'utf-8').replace(/<!--[\s\S]*?-->/g, '')
    // Faux : un professeur s'inscrit sans dossier vérifié.
    expect(tete).not.toMatch(/trois contrôles/)
    // L'aperçu suit la première page (30/12) : celle des cabinets et des écoles depuis le 31/12.
    expect(tete).toMatch(/Mettez vos formations en ligne/)
    // Une adresse relative ne s'affiche ni dans WhatsApp ni dans Facebook.
    expect(tete).toContain('content="https://eduquali.com/og.png"')
    expect(existsSync('public/og.png')).toBe(true)
  })
})

describe('la revue par page du 19/12', () => {
  it('LES PARENTS NE LISENT PLUS « RIEN À RÉGLER »', () => {
    const faq = pageDe('ecoles').questions
    for (const page of PAGES) {
      for (const phrase of phrases(page)) expect(phrase, phrase).not.toMatch(/rien à régler/i)
    }
    // La question du compte des parents est partie avec l'allègement du
    // 19/12 : le rôle du parent le dit, et « Les cours » dit les séances
    // comprises.
    expect(faq.length).toBeLessThanOrEqual(5)
    expect(pageDe('ecoles').roles?.vues[3].texte).toMatch(/dans son compte/)
  })

  it('« VÉRIFIÉ » NE SE PROMET QUE LÀ OÙ LE CONTRÔLE A EU LIEU', () => {
    for (const page of PAGES) {
      for (const phrase of phrases(page)) {
        expect(phrase, phrase).not.toMatch(/«\s?Vérifié\s?»/)
      }
    }
    const recrutement = pageDe('ecoles').aussi?.atouts[0]
    expect(recrutement?.texte).toMatch(/quand ces contrôles ont eu lieu/)
  })

  it('l’élève trouve un cours d’abord, et crée son compte par le lien', () => {
    // Revue du 19/12 : « Trouver un cours » est l'appel ; le compte, gratuit
    // et sans école, passe dans le lien.
    expect(pageDe('eleves').appelVers).toBe('/direct')
    expect(pageDe('eleves').hero.lien).toEqual({
      texte: 'Créer un compte',
      vers: '/inscription/eleve',
    })
    expect(pageDe('eleves').hero.rassure).toMatch(/même sans école/)
    // Une coupure se dit avec ce que l'élève peut faire.
    const enregistrements = pageDe('eleves').atouts.find((a) => a.rubrique === 'Les enregistrements')
    expect(enregistrements?.titre).toMatch(/vous pouvez reprendre le cours/)
    for (const phrase of phrases(pageDe('eleves'))) {
      expect(phrase, phrase).not.toMatch(/ne revient pas|recopier/)
    }
  })

  it('les parents savent tôt à qui est le compte, et qui voit quoi', () => {
    const parents = pageDe('parents')
    expect(parents.hero.rassure).toMatch(/sans compte parent/)
    expect(parents.constat?.titre).toBe('Les questions que les familles se posent')
    expect(parents.donnees?.points).toHaveLength(3)
  })

  it('les professeurs lisent la commission à côté du premier bouton', () => {
    const profs = pageDe('professeurs')
    expect(profs.hero.rassure).toContain(`prélève ${POURCENT_COMMISSION}`)
    expect(profs.constat?.titre).toBe('Ce que l’espace enseignant vous permet')
    expect(profs.atouts.map((a) => a.rubrique)).toEqual([
      'Le direct',
      'Vos cours vidéo',
      'Les offres d’emploi',
      'La vérification',
    ])
  })

  it('LES TARIFS EN BREF, avant les questions, et un lien vers la page', () => {
    const ordre = [
      'page.constat ?',
      'page.atouts.map',
      'page.aussi ?',
      'page.roles ?',
      'page.etapes.titre',
      'page.donnees ?',
      'tarifs ?',
      'Vos questions',
      'page.final.titre',
    ].map((repere) => gabarit.indexOf(repere))
    expect(ordre.every((i) => i > -1), String(ordre)).toBe(true)
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre)
    expect(gabarit).toContain('Voir tous les tarifs')

    expect(resumeDesTarifs('ecoles')).toMatch(/GNF/)
    expect(resumeDesTarifs('ecoles')).toMatch(/Rien n’est prélevé automatiquement/)
    expect(resumeDesTarifs('eleves')).toMatch(/au prix fixé par le professeur/)
    expect(resumeDesTarifs('professeurs')).toBeNull()
  })

  it('LA PAGE TARIFS : le tableau seul, l’élève d’abord, l’établissement à droite (19/12)', () => {
    const tarifs = readFileSync('src/site/Tarifs.tsx', 'utf-8')
    const cartes = tarifs.slice(tarifs.indexOf('function cartesDePrix'), tarifs.indexOf('export function Tarifs'))
    const ordre = ["cle: 'eleves'", "cle: 'professeurs'", "cle: 'ecoles'"].map((c) => cartes.indexOf(c))
    expect(ordre.every((i) => i > -1), String(ordre)).toBe(true)
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre)
    // « Gratuit » en grand pour l'élève et le professeur, et plus de parents.
    expect(cartes.match(/montant: gratuit/g)?.length).toBe(2)
    expect(cartes).not.toMatch(/parents/i)
    // La bascule Mois / Année, et plus de « et par mois ».
    expect(tarifs).toContain('<SegmentedToggle')
    expect(cartes).not.toContain('et par mois')
    // Le tableau des lecteurs, puis, depuis le 29/12, celui des trois
    // abonnements des établissements : deux tableaux, aucun paragraphe.
    expect(tarifs.match(/<section/g)?.length).toBe(2)
    expect(tarifs).toContain('FORMULES_ECOLE.map((f) => (')
    expect(tarifs).toMatch(/Rien n’est prélevé automatiquement/)
    expect(tarifs).toMatch(/EduQuali prélève \$?\{POURCENT_COMMISSION\}/)
  })
})
