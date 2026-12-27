import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(`./${chemin}`, import.meta.url), 'utf-8')
const css = lire('styles/app.css')

/**
 * La revue du 27/12 : des écrans plus professionnels, inspirés des
 * références du propriétaire (Hostinger, DataCamp).
 */
describe('la revue du 27/12', () => {
  it('LA COLONNE DE GAUCHE À PARTIR DE 1 200 PX, LA RANGÉE DU HAUT EN DESSOUS', () => {
    const large = css.slice(css.indexOf('--- La colonne de gauche, sur grand écran (27/12)'))
    expect(large).toMatch(/@media \(min-width: 1200px\) \{[\s\S]*?\.topbar,\s+\.topbar\.topbar--repliee \{[^}]*position: fixed;[^}]*width: var\(--largeur-barre-laterale\)/)
    // En pied de colonne, le menu du compte s'ouvre vers le haut.
    expect(large).toMatch(/\.topbar \.menu-compte__volet \{[^}]*bottom: calc\(100% \+ var\(--espace-2\)\)/)
  })

  it('LE MENU DU COMPTE : LE RÔLE SOUS LE NOM, ET « SE DÉCONNECTER » TOUJOURS VISIBLE', () => {
    const menu = lire('components/MenuDuCompte.tsx')
    expect(menu).toContain('<p className="menu-compte__role">{ROLE_EN_MOTS[session.role]}</p>')
    expect(menu).toContain('className="menu-compte__liste menu-compte__liste--groupe"')
    // Seule la liste défile : le volet ne défile plus en entier.
    expect(css).toMatch(/\.menu-compte__nav \{[^}]*overflow-y: auto/)
    expect(css).toMatch(/\.menu-compte__volet \{[^}]*overflow: hidden;/)
  })

  it('LES MESSAGES : UN NOM SUR UNE LIGNE, DES BULLES PLUS SERRÉES', () => {
    expect(lire('screens/Messages.tsx')).toContain('className="rowitem rowitem--fil"')
    expect(css).toMatch(/\.rowitem--fil \.rowitem__title,\s+\.rowitem--fil \.rowitem__sub \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap/)
  })

  it('LE MENU DU SITE SUR UN TÉLÉPHONE : DES GROUPES, DES CHEVRONS, LA CONNEXION EN BAS', () => {
    expect(lire('site/LiensDuSite.tsx')).toContain('{aPlat ? <p className="etiquette site-pages__titre">Pour qui</p> : null}')
    expect(css).toMatch(/\.entete__volet-lien::after \{[^}]*transform: rotate\(45deg\)/)
    expect(css).toMatch(/\.entete__volet-connexion \{[^}]*position: sticky;[^}]*bottom: 0/)
  })
})

describe('le croquis du 27/12', () => {
  it('L’ACCUEIL DE L’ÉLÈVE : SA CARTE, LES COURS, « JE ME PRÉPARE » ; NI BONJOUR, NI POINTS, NI CLASSEMENT', () => {
    const accueil = lire('screens/Famille.tsx')
    expect(accueil).toContain('<CarteDeLEleve')
    expect(accueil).toContain('<Link className="btn btn--ghost" to="/quiz">Quiz</Link>')
    expect(accueil).toContain('<Link className="btn btn--ghost" to="/examens">Exos</Link>')
    expect(accueil).toContain('<Link className="btn btn--ghost" to="/labo">Labos</Link>')
    expect(accueil).toContain('<div className="scroller scroller--compact">')
    // « Bonjour » et les points restent pour les anciens comptes de parents seulement.
    expect(accueil).toContain('{eleve ? null : (\n        <PageHead')
    const carte = lire('components/CarteDeLEleve.tsx')
    expect(carte).toContain('<span className="carte-eleve__libelle">Mes badges</span>')
  })

  it('LA CHOUETTE PLUS PETITE, ET PLUS DE SOUS-TEXTE SOUS « AUCUN EXAMEN BLANC »', () => {
    expect(lire('components/ui.tsx')).toContain('<Chouette pose={chouette} taille={56} />')
    expect(lire('components/Chouette.tsx')).toContain('<Chouette pose={pose} taille={48} />')
    const examens = lire('screens/Examens.tsx')
    const vide = examens.slice(examens.indexOf('Aucun examen blanc du'), examens.indexOf('Aucun examen blanc du') + 200)
    expect(vide).not.toContain('description=')
  })
})

describe('le modèle du croquis, sur toutes les pages (27/12)', () => {
  it('UN EN-TÊTE D’UNE LIGNE : LE TITRE, UNE COMMANDE ; PLUS DE CHIFFRES EN TÊTE', () => {
    const kit = lire('components/kit.tsx')
    expect(kit).toContain("'pagehead--ligne',")
    expect(kit).toContain('{action ? <div className="pagehead__action">{action}</div> : null}')
    expect(kit).not.toContain('className="pagehead__faits"')
  })

  it('UN ÉTAT VIDE : LE TITRE ET UNE ACTION, SANS PHRASE D’EXPLICATION', () => {
    const ui = lire('components/ui.tsx')
    expect(ui).not.toContain('<p className="empty__texte">{description}</p>')
  })

  it('DES LISTES D’UNE LIGNE, DES VIGNETTES DE 36 PX, LE SECONDAIRE REPLIÉ', () => {
    expect(css).toMatch(/\.rowitem__sub \{\s+overflow: hidden;[^}]*white-space: nowrap/)
    expect(css).toMatch(/\.tile \{\s+width: 36px;\s+height: 36px;/)
    expect(lire('components/kit.tsx')).toContain('<details className="repli" open={ouvert}>')
    expect(lire('screens/Dossier.tsx')).toContain('<Repli titre="Expérience">')
    // La carte d'une séance en direct : une ligne de détails, le bouton à sa taille.
    expect(lire('screens/Live.tsx')).toContain('<Button onClick={() => setOuvert(true)}>Réserver</Button>')
  })
})

