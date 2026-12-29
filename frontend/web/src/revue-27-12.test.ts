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
    // 27/12, soir : « Je me prépare » devient trois grandes tuiles, chacune
    // avec son état ; les cours ont leur image.
    for (const vers of ["vers: '/quiz'", "vers: '/examens'", "vers: '/labo'"]) expect(accueil).toContain(vers)
    expect(accueil).toContain('<PourVotreClasse')
    expect(accueil).not.toContain('<PageHead')
    expect(accueil).not.toContain('<Classement')
    // « Bonjour » et les points restent pour les anciens comptes de parents seulement.
    const carte = lire('components/CarteDeLEleve.tsx')
    expect(carte).toContain("'Mes badges'")
    expect(carte).toContain('<MaSemaine />')
    expect(carte).not.toMatch(/progression\??\.(points|rang)/)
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


describe('les tableaux de bord du 27/12 au soir', () => {
  const eleve = lire('screens/Famille.tsx')
  const prof = lire('screens/Dashboard.tsx')
  const ecole = lire('screens/Ecole.tsx')
  const carte = lire('components/CarteDeLEleve.tsx')

  it('LES TROIS TABLEAUX ONT LA MÊME GRILLE', () => {
    for (const source of [eleve, prof, ecole]) {
      // « screen tb » sans `className="` : chez l'élève, la classe porte aussi
      // la bande violette du lot 8 (29/12).
      for (const classe of ['screen tb', 'className="tb-grille"', 'className="tb-principale"', 'className="tb-cote"']) {
        expect(source).toContain(classe)
      }
    }
  })

  it('UNE SECTION VIDE A SA PHRASE ET SON BOUTON', () => {
    // Le propriétaire : « add a small text and an action button, don't leave empty ».
    expect((eleve.match(/className="vide-court"/g) ?? []).length).toBeGreaterThanOrEqual(4)
    expect((prof.match(/className="vide-court"/g) ?? []).length).toBeGreaterThanOrEqual(4)
    expect((ecole.match(/className="vide-court"/g) ?? []).length).toBeGreaterThanOrEqual(5)
    for (const source of [eleve, prof, ecole]) {
      const blocs = source.split('className="vide-court"').slice(1)
      for (const bloc of blocs) expect(bloc.slice(0, 600)).toMatch(/<AllerA /)
    }
  })

  it('« MON LIEN » EST EN HAUT, SOUS « PROGRAMMER UNE SÉANCE », ET RIEN D’AUTRE', () => {
    expect(prof.indexOf('<MonLien')).toBeGreaterThan(prof.indexOf('Programmer une séance'))
    expect(prof.indexOf('<MonLien')).toBeLessThan(prof.indexOf('<Kpis libelle="Vos chiffres">'))
    expect(prof).not.toContain('<Partager')
    expect(prof).not.toContain('Faites connaître vos cours')
  })

  it('LA CARTE DE L’ÉLÈVE : LA CLASSE PUIS L’ÉCOLE SUR UNE LIGNE, RIEN SOUS « SÉRIE »', () => {
    expect(carte).toContain("[classe, ecole].filter(Boolean).join(' · ')")
    const serie = carte.slice(carte.indexOf('<dt>Série</dt>'), carte.indexOf('<dt>Objectif</dt>'))
    expect(serie).not.toContain('trois-chiffres__sous')
    expect(lire('api/server.ts')).toContain("appel<{ levelId: string | null; ecole?: string | null }>('/eleve/classe')")
  })

  it('CE QUI EST VU D’UN COURS VIDÉO EST NOTÉ SUR LE SERVEUR', () => {
    expect(lire('screens/CoursePlayer.tsx')).toContain('coursVideo.vue(id, choisi.id)')
    expect(eleve).toContain('coursVideo.avancement()')
  })
})
