import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { PAGES } from './contenu'

/*
 * La mise en page du site, demandée le 15/12 : « a 12 column grid layout with
 * auto margin left and right for the whole website », « not flat and
 * condensed », « enhance the contrast ».
 *
 * Rien de tout cela ne lève d'erreur quand on le perd. Ces épreuves lisent la
 * feuille de style et recalculent les contrastes.
 */
const css = readFileSync('src/styles/app.css', 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '')
const jetons = readFileSync('src/styles/tokens.css', 'utf-8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
)
const gabarit = readFileSync('src/site/PagePublique.tsx', 'utf-8')
const app = readFileSync('src/App.tsx', 'utf-8')

/** Le corps de la première règle qui porte ce sélecteur. */
function regle(selecteur: string): string {
  const i = css.indexOf(`${selecteur} {`)
  expect(i, `${selecteur} introuvable`).toBeGreaterThan(-1)
  return css.slice(i, css.indexOf('}', i))
}

describe('la grille', () => {
  it('QUATRE COLONNES, PUIS HUIT, PUIS DOUZE', () => {
    expect([...css.matchAll(/--site-colonnes: (\d+);/g)].map((m) => m[1])).toEqual([
      '4',
      '8',
      '12',
    ])
    expect(regle('.site-grille')).toContain(
      'repeat(var(--site-colonnes), minmax(0, 1fr))',
    )
  })

  it('des marges automatiques, et une largeur bornée par un jeton', () => {
    const grille = regle('.site-grille')
    expect(grille).toContain('margin-inline: auto')
    expect(grille).toContain('var(--site-largeur)')
    expect(css).toContain('--site-largeur: var(--largeur-contenu);')
  })

  it('L’EN-TÊTE ET LES LISTES PUBLIQUES SUIVENT LES MÊMES BORDS', () => {
    // Mesuré avant : le logo à 20 px, le texte à 32, 88 ou 248 selon l'écran.
    expect(regle('.entete')).toContain(
      'max(var(--site-marge), calc((100% - var(--site-largeur)) / 2))',
    )
    expect(
      regle('.shell--public .screen:not(.screen--narrow, .screen--bleed)'),
    ).toContain('var(--site-largeur)')
  })

  it('chaque section du gabarit passe par la grille', () => {
    // Une ancre est permise depuis le 19/12 (« Découvrir l'espace enseignant »).
    expect(gabarit).toMatch(/<section className=\{className\}(?: id=\{id\})?>\s*<div className="site-grille"/)
    // Aucune largeur écrite dans le gabarit.
    expect(gabarit).not.toMatch(/(width|maxWidth|padding|margin):/)
  })

  /*
   * 17/12 : un portable de 1 366 × 768 zoomé à 125 % n'affiche que 520 px.
   * Le téléphone en faisait 431, et le bouton d'essai tombait sous l'écran.
   */
  it('LE PREMIER ÉCRAN TIENT DANS 520 PX : un téléphone plus petit, un air qui suit la hauteur', () => {
    expect(regle('.telephone')).toContain('width: min(100%, 260px)')
    expect(regle('  .telephone')).toContain('width: min(100%, 220px)')
    // L'écran se montre entier : le propriétaire veut le lire (17/12).
    expect(regle('.telephone img')).not.toMatch(/object-fit|aspect-ratio/)
    expect(regle('  .site-hero')).toMatch(/padding-block: clamp\([^;]*vh/)
    const airs = [...css.matchAll(/--site-section: ([^;]+);/g)].map((m) => m[1])
    // Sur ordinateur, 32 à 64 px selon la hauteur depuis le 27/12 : « on défile trop ».
    for (const air of airs.slice(2)) expect(air).toMatch(/^clamp\(var\(--espace-7\), \d+vh, var\(--espace-9\)\)$/)
  })

  it('l’air ne dépasse jamais 64 px sur ordinateur, et en garde 64 sur téléphone', () => {
    const airs = [...css.matchAll(/--site-section: ([^;]+);/g)].map((m) => m[1])
    expect(airs).toHaveLength(4)
    expect(airs[0]).toBe('var(--espace-9)')
    for (const air of airs) expect(air).toContain('var(--espace-9)')
  })
})

describe('la démo par profil (18/12)', () => {
  const demo = readFileSync('src/site/DemoParProfil.tsx', 'utf-8')

  it('trois onglets qui se parcourent aux flèches, sur l’accueil seulement', () => {
    expect(demo).toContain('role="tablist"')
    expect(demo).toContain('role="tab"')
    expect(demo).toContain('role="tabpanel"')
    expect(demo).toContain("e.key === 'ArrowRight'")
    expect(gabarit).toContain("page.cle === 'ecoles' ? <DemoParProfil /> : null")
  })

  it('rien ne s’ouvre seul : ni fenêtre, ni minuterie', () => {
    expect(demo).not.toMatch(/role="dialog"|setTimeout|setInterval/)
  })
})

describe('le chemin', () => {
  it('les quatre lecteurs sont dans l’en-tête, et le pied sur toutes les pages publiques', () => {
    expect(app).toContain('className="entete__lecteurs"')
    expect(app).toContain('<PiedDuSite />')
    expect(gabarit).not.toContain('PiedDuSite')
  })

  /*
   * Cinq onglets au plus (23/12). Six liens débordaient de 86 px à 840 px ;
   * « Activités » en range deux sous une liste. Joué dans un navigateur à
   * 390 et 1 366 px : clic, Échap, clic ailleurs, Tab, liens.
   */
  it('UNE LISTE DE PAGES S’OUVRE PAR UN BOUTON, ET SE REFERME SEULE', () => {
    const menu = readFileSync('src/site/LiensDuSite.tsx', 'utf-8')
    // Un bouton qui dit son état et ce qu'il ouvre.
    expect(menu).toContain('type="button"')
    expect(menu).toContain('aria-expanded={ouvert}')
    expect(menu).toContain('aria-controls={id}')
    expect(menu).toContain('hidden={!ouvert}')
    // Échap referme et rend le focus au bouton.
    expect(menu).toMatch(/evenement\.key !== 'Escape'[\s\S]*?bouton\.current\?\.focus\(\)/)
    // Une page qui s'ouvre referme la liste.
    expect(menu).toContain('useEffect(() => fermer(), [pathname])')
    expect(menu).toContain('useSeRefermer(ouvert, () => setOuvert(false), racine, bouton, pathname)')
    // Fermer au départ du focus, mais jamais sans destination : le lien
    // disparaîtrait avant de recevoir le clic.
    expect(menu).toContain('if (vers && !evenement.currentTarget.contains(vers)) setOuvert(false)')
    // La page ouverte s'annonce sur le lien, et se voit sur le bouton.
    expect(menu).toContain("aria-current={ouverte(lien, pathname) ? 'page' : undefined}")
    expect(menu).toContain("site-groupe__bouton--ici")
  })

  it('LA LISTE NE SORT JAMAIS DE L’ÉCRAN, ET `hidden` LA CACHE VRAIMENT', () => {
    // `display: flex` l'emportait sur l'attribut.
    expect(regle('.site-groupe__liste[hidden]')).toContain('display: none')
    // Sur un téléphone, la largeur de la rangée ; dès 600 px, sous le bouton.
    expect(regle('.site-lecteurs .site-groupe__liste')).toMatch(/right: 0;\s*left: 0;/)
    expect(regle('  .site-lecteurs .site-groupe__liste')).toContain('left: auto')
    // Les liens de la liste gardent la hauteur d'une cible.
    expect(regle('.site-groupe__lien')).toContain('min-height: var(--cible)')
    // La règle générale des liens ne les repeint pas en violette.
    expect(css).toContain(':where(.site) a:not(.btn, .site-lecteurs__lien, .site-groupe__lien)')
  })

  it('À 840 PX LA BARRE TIENT : L’ÉCART SUIT LA LARGEUR ET LE LOGO NE CÈDE PAS', () => {
    const barre = regle('  .entete')
    expect(barre).toContain('--entete-ecart: clamp(var(--espace-3), 1.5vw, var(--espace-5))')
    expect(barre).toContain('gap: var(--entete-ecart)')
    expect(regle('  .entete__lecteurs')).toContain('gap: var(--entete-ecart)')
    // Le logo ne cède jamais. Le nom s'efface d'un bloc ; tronqué, il se
    // lisait « E… ».
    expect(css).toMatch(/\.entete__marque \{\s*flex: 1 1 0;\s*flex-wrap: wrap;[^}]*min-width: 28px;/)
    expect(css).toMatch(/\.entete__marque span \{\s*flex: none;/)
  })

  /*
   * « On small screen and mobile privilegiate a hamburger menu » (23/12).
   * Joué dans un navigateur à 390 et 700 px : ouvrir, fermer, Échap, clic
   * dans la page, Tab, liens, connexion.
   */
  it('SOUS 840 PX, UN BOUTON OUVRE LES PAGES DU SITE', () => {
    const menu = readFileSync('src/site/MenuDuSite.tsx', 'utf-8')
    expect(app).toContain('{surLaConnexion ? null : <MenuDuSite />}')
    expect(menu).toContain("aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}")
    expect(menu).toContain('aria-expanded={ouvert}')
    expect(menu).toContain('aria-controls={id}')
    expect(menu).toContain('hidden={!ouvert}')
    expect(menu).toContain('useSeRefermer(ouvert, () => setOuvert(false), racine, bouton, pathname)')
    // Les pages d'une liste s'y lisent sans second bouton.
    expect(menu).toContain('lienClassName="entete__volet-lien" aPlat')
    // Le bouton s'efface dès que la barre porte les entrées.
    expect(regle('  .entete__menu')).toContain('display: none')
    expect(regle('.entete__volet[hidden]')).toContain('display: none')
    expect(regle('.entete__hamburger')).toMatch(/width: var\(--cible\);\s*height: var\(--cible\);/)
    expect(regle('.entete__volet-lien')).toContain('min-height: var(--cible)')
    // Un menu plus haut que l'écran défile dans le sien.
    expect(regle('.entete__volet')).toContain('max-height: calc(100dvh - var(--hauteur-entete))')
  })

  it('UNE NAVIGATION NE SE DIT PAS À DEUX ENDROITS : le visiteur n’a plus la rangée dans la page', () => {
    expect(regle('.shell--public .site-lecteurs')).toContain('display: none')
    // Elle n'est plus réservée aux écrans larges.
    expect(css).not.toMatch(/\n  \.shell--public \.site-lecteurs \{/)
  })

  it('« SE CONNECTER » EST DANS LE MENU SOUS 600 PX, ET DANS L’EN-TÊTE AU-DELÀ', () => {
    expect(app).toContain('className="btn btn--ghost entete__connexion"')
    expect(regle('.entete__actions .entete__connexion')).toContain('display: none')
    expect(regle('  .entete__actions .entete__connexion')).toContain('display: inline-flex')
    expect(regle('  .entete__volet-connexion')).toContain('display: none')
  })

  it('ce qui colle passe sous l’en-tête, pas derrière', () => {
    // « Vos questions » était caché sous un en-tête de 81 px.
    expect(regle('  .site-tete-gauche--colle')).toContain('var(--hauteur-entete)')
    expect(regle('html:has(.shell--public)')).toContain('var(--hauteur-entete)')
  })
})

describe('les fonds', () => {
  it('UNE SEULE BANDE SOMBRE PAR PAGE, et elle porte un écran', () => {
    for (const page of PAGES) {
      const sombres = page.atouts.filter((a) => a.ardoise)
      expect(sombres, page.cle).toHaveLength(1)
      expect(sombres[0].visuel, page.cle).toBeTruthy()
    }
  })

  const jeton = (nom: string) => {
    const m = new RegExp(`--${nom}: (#[0-9a-f]{6});`).exec(jetons)
    expect(m, `--${nom}`).not.toBeNull()
    return m![1]
  }
  const clarte = (hex: string) => {
    const [r, v, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * v + 0.0722 * b
  }
  const contraste = (a: string, b: string) => {
    const [haut, bas] = [clarte(jeton(a)), clarte(jeton(b))].sort((x, y) => y - x)
    return (haut + 0.05) / (bas + 0.05)
  }

  it('LE TEXTE SE LIT SUR CHAQUE FOND DU SITE', () => {
    const couples: [string, string][] = [
      ['encre', 'papier'],
      ['encre', 'feuille'],
      ['encre', 'bande-pale'],
      ['encre', 'surligneur-pale'],
      ['violette', 'bande-pale'],
      ['violette', 'surligneur-pale'],
      ['crayon', 'papier'],
      ['marque-papier', 'ardoise'],
      ['craie-douce', 'ardoise'],
      ['craie-violette', 'ardoise'],
      ['marque-papier', 'carreau'],
      ['craie-douce', 'carreau'],
      ['marque-papier', 'marque-violette'],
      ['sur-surligneur', 'surligneur'],
    ]
    for (const [texte, fond] of couples) {
      expect(contraste(texte, fond), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('l’anneau de focus se voit sur les fonds sombres', () => {
    // Violet sur violet : 1,00. On ne savait plus où l'on était.
    expect(contraste('marque-papier', 'marque-violette')).toBeGreaterThanOrEqual(3)
    expect(css).toMatch(
      /\.site-final a:focus-visible,\s*\.site-pied a:focus-visible \{\s*outline-color: var\(--marque-papier\)/,
    )
  })
})

describe('le mouvement', () => {
  it('un écran ne s’anime que lorsqu’on le voit', () => {
    expect(gabarit).toMatch(/function Ecran[\s\S]*?useApparition<HTMLDivElement>\(0\.4\)/)
  })

  it('ce qui est déjà à l’écran ne sursaute pas', () => {
    expect(gabarit).toContain('getBoundingClientRect().top < window.innerHeight')
  })

  it('LES ANIMATIONS D’OUVERTURE SONT RÉSERVÉES À QUI LES ACCEPTE', () => {
    const debut = css.indexOf('@media (prefers-reduced-motion: no-preference)')
    expect(debut).toBeGreaterThan(-1)
    const fin = css.indexOf('@keyframes site-monter')
    const dedans = css.slice(debut, fin)
    const toutes = (css.match(/animation: site-/g) ?? []).length
    expect((dedans.match(/animation: site-/g) ?? []).length).toBe(toutes)
  })

  it('aucune image-clé du site ne rend un texte invisible', () => {
    for (const m of css.matchAll(/@keyframes site-[a-z]+ \{([\s\S]*?)\n\}/g)) {
      expect(m[1]).not.toMatch(/opacity|visibility|display/)
    }
  })
})
