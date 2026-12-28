import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(`./${chemin}`, import.meta.url), 'utf-8')
/** Le bloc d'une règle CSS, de son sélecteur à son accolade fermante. */
const regle = (css: string, selecteur: string) => {
  const debut = css.indexOf(`\n${selecteur} {`)
  expect(debut, `${selecteur} introuvable`).toBeGreaterThan(-1)
  return css.slice(debut, css.indexOf('\n}', debut))
}

/**
 * Les labos et les quiz sur un téléphone (22/12).
 *
 * La revue à 390 px a montré trois choses que les épreuves ne voyaient pas :
 * un quiz « à ranger » où chaque mot s'écrivait une lettre par ligne, un
 * chrono et un bouton « Valider » qui sortaient de l'écran, et des labos où
 * l'on réglait sans voir la scène ni la consigne. Ces épreuves gardent ce qui
 * a été corrigé ; l'écran lui-même se regarde au banc.
 */
describe('les quiz sur un téléphone', () => {
  const quiz = lire('screens/Quiz.tsx')
  const css = lire('styles/app.css')

  it('RANGER SE FAIT PAR DEUX FLÈCHES, QUI LAISSENT LA LARGEUR AU MOT', () => {
    // « Monter » et « Descendre » écrits prenaient 229 px sur 350.
    expect(quiz).not.toMatch(/>\s*Monter\s*<\/Button>/)
    expect(quiz).not.toMatch(/>\s*Descendre\s*<\/Button>/)
    expect(quiz).toContain('aria-label={`Monter « ${nomDe(id)} »`}')
    expect(quiz).toContain('aria-label={`Descendre « ${nomDe(id)} »`}')
    // La flèche a la taille du doigt.
    const geste = regle(css, '.quizrep__geste')
    expect(geste).toContain('width: var(--cible)')
    expect(geste).toContain('height: var(--cible)')
  })

  it('LE CHRONO RESTE EN HAUT, « VALIDER » RESTE EN BAS', () => {
    const horloge = regle(css, '.quizclock')
    expect(horloge).toContain('position: sticky')
    expect(horloge).toContain('top: var(--hauteur-barre)')
    // Opaque : les réponses défilent dessous.
    expect(horloge).toContain('background: var(--papier)')
    const actions = regle(css, '.quiz-actions')
    expect(actions).toContain('position: sticky')
    // Au-dessus de la barre de navigation du téléphone, là où elle existe :
    // un visiteur qui passe un quiz publié n'en a pas.
    expect(actions).toContain('bottom: env(safe-area-inset-bottom, 0px)')
    expect(regle(css, '.shell:has(.barre-basse) .quiz-actions')).toContain(
      'bottom: calc(57px + env(safe-area-inset-bottom, 0px))',
    )
    // Sur le site, la barre du haut est l'en-tête : le chrono colle dessous.
    expect(regle(css, '.shell--public .quizclock')).toContain('top: var(--hauteur-entete)')
    expect(quiz).toContain('className="row-actions quiz-actions"')
  })

  it('L’EN-TÊTE DIT « QUESTION 2 SUR 8 », ET LA PAGE GARDE UN TITRE', () => {
    expect(quiz).toContain('Question {index + 1} sur {total}')
    expect(quiz).toContain('<h1 className="sr-only">')
    // « 1/2 » en grand titre ne disait pas de quoi on parlait.
    expect(quiz).not.toContain('title={`${index + 1}/${total}`}')
  })

  it('LA CORRECTION VIENT À L’ÉCRAN, ET LE SCORE NE SE DIT QU’UNE FOIS', () => {
    expect(quiz).toContain('<div className="quiz-verdict" ref={verdict}>')
    expect(quiz).toContain('scrollIntoView')
    // Le mouvement réduit est respecté.
    expect(quiz).toMatch(/behavior: reduit \? 'auto' : 'smooth'/)
    // Le bloc « 6 sur 8 » le dit déjà : le second chiffre ne reste qu'à l'essai.
    expect(quiz).toMatch(/\{essai \? \(\s*<p className="quizscore">/)
  })

  it('RELIÉ, UN MOT NE GARDE QUE SON VIS-À-VIS', () => {
    expect(quiz).toContain('couples[reponse.id] ? couples[reponse.id] === mot : !prises.has(mot)')
  })

  it('LE BADGE SE NOMME : « POUR L’ARGENT » SE LISAIT « POUR DE L’ARGENT »', () => {
    expect(quiz).toContain("argent: 'le badge d’argent'")
    expect(quiz).not.toContain("argent: 'l’argent'")
  })
})

describe('les labos sur un téléphone', () => {
  const labo = lire('labo/LaboTableau.tsx')
  const css = lire('styles/app.css')

  it('LA CONSIGNE DU DÉFI EST EN TÊTE DE CHAQUE SCÈNE', () => {
    for (const id of ['ohm', 'fonctions', 'chimie', 'chute']) {
      expect(labo, id).toMatch(new RegExp(`<ConsigneDuDefi\\s+laboId="${id}"`))
    }
    // Sur un ordinateur aussi, depuis le 24/12 : à 1366 × 768 la liste des
    // défis était sous le bas de l'écran, et rien ne disait quoi faire.
    // Cachée seulement avant le premier geste sur le labo (28/12).
    expect(css).not.toMatch(/^\.labo__consigne \{\s+display: none;/m)
    // Le défi réussi est nommé : ce n'est pas forcément celui qu'on visait.
    // La consigne vit dans les pièces partagées depuis le 23/12.
    expect(lire('labo/communs.tsx')).toContain('`Défi ${reussi} réussi · à vous le défi ${defis.indexOf(courant) + 1}`')
  })

  it('LA SCÈNE RESTE EN HAUT PENDANT QU’ON RÈGLE, SAUF EN CHIMIE', () => {
    const scene = regle(css, '.labo__scene')
    expect(scene).toContain('position: sticky')
    expect(scene).toContain('top: var(--labo-collant, var(--hauteur-barre))')
    // Une colonne et non une grille : dans une grille, la scène ne sortirait pas de sa rangée.
    expect(regle(css, '.labo__banc')).toContain('flex-direction: column')
    // Les réglages de la chimie sont dans la scène : elle défile avec eux.
    expect(regle(css, '.labo__scene--chimie')).toContain('position: static')
    // Sur le site public, la scène colle sous l'en-tête du site.
    expect(regle(css, '.shell--public')).toContain('--labo-collant:')
  })

  it('LES MATIÈRES TIENNENT SUR UNE RANGÉE, QUEL QUE SOIT LEUR NOMBRE', () => {
    // Quatre colonnes fixes le 22/12 ; des colonnes égales depuis que le menu
    // a deux étages (23/12) : trois matières ouvertes, puis cinq.
    const choix = regle(css, '.labo__choix')
    expect(choix).toContain('grid-auto-flow: column')
    expect(choix).toContain('grid-auto-columns: minmax(0, 1fr)')
  })

  it('LA CHIMIE : LES RÉACTIFS, LA FLÈCHE, LES PRODUITS', () => {
    expect(labo).toContain('<div className="labo__cote">{r.reactifs.map((f, i) => plateau(f, i))}</div>')
    expect(labo).toContain('<div className="labo__cote">{r.produits.map((f, i) => plateau(f, r.reactifs.length + i))}</div>')
    // L'animation lit les plateaux dans l'ordre : les réactifs d'abord.
    expect(labo.indexOf('r.reactifs.map((f, i) => plateau')).toBeLessThan(labo.indexOf('r.produits.map((f, i) => plateau'))
    expect(regle(css, '.labo__equation')).toContain('flex-direction: column')
  })
})

describe('un visiteur sur un quiz', () => {
  it('IL EST INVITÉ À OUVRIR UN COMPTE, ET NE LIT PLUS UNE ERREUR', () => {
    const quiz = lire('screens/Quiz.tsx')
    // Le serveur ne rend un quiz qu'à un compte : sans session, pas d'appel
    // qui échoue ni de « Réessayer » qui échoue de nouveau.
    // Trois écrans depuis le 24/12 : passer un quiz, la liste, et le résultat d'un quiz déjà fait.
    expect(quiz.match(/if \(!session\) return <InvitationAuxQuiz \/>/g)?.length).toBe(3)
    expect(quiz).toContain('Les quiz se passent avec un compte. Il est gratuit, et il garde vos points.')
    expect(quiz).toContain('to="/inscription/eleve"')
    // Après la connexion, on revient au quiz.
    expect(quiz).toContain('to="/connexion" state={{ from: ici }}')
  })
})

describe('le retour après la connexion', () => {
  it('ON REVIENT À LA PAGE DEMANDÉE, ET SEULEMENT À UNE ADRESSE DU SITE', () => {
    const auth = lire('screens/Auth.tsx')
    // La garde des pages passait la page demandée ; la connexion ne la lisait pas.
    expect(lire('App.tsx')).toContain('<Navigate to="/connexion" replace state={{ from: location }} />')
    expect(auth).toContain('useLocation().state')
    expect(auth.match(/navigate\(retour, \{ replace: true \}\)/g)?.length).toBe(2)
    expect(auth).not.toContain("navigate('/', { replace: true })")
    // Une seule barre en tête : jamais « //autre-site ».
    expect(auth).toContain('/^\\/(?!\\/)/.test(demandee.pathname)')
  })
})

describe('les portes ouvertes le 22/12', () => {
  it('LE TEST DE COMPÉTENCE S’OUVRE DEPUIS LE DOSSIER', () => {
    const dossier = lire('screens/Dossier.tsx')
    expect(dossier).toContain('to="/tests"')
    expect(dossier).toContain('Passer un test de compétence')
  })

  it('LA SUPERVISION A SA PORTE : SUR LE PANNEAU DE L’ÉQUIPE DEPUIS LE 23/12', () => {
    // Elle a quitté le site principal avec l'exploitation ; le panneau la
    // range sous « Comptes ».
    expect(lire('admin/AdminApp.tsx')).toContain("{ to: '/comptes', mot: 'Comptes', fin: false }")
    expect(lire('App.tsx')).not.toContain("label: 'Supervision'")
  })

  it('UN SÉLECTEUR À SEGMENTS TROP LARGE DÉFILE, LA PAGE NE DÉBORDE PAS', () => {
    const segments = regle(lire('styles/app.css'), '.segmented')
    expect(segments).toContain('max-width: 100%')
    expect(segments).toContain('overflow-x: auto')
  })
})

describe('les captures du web sur le site', () => {
  it('CINQ ÉCRANS PRIS SUR LE WEB À LA TAILLE D’UN TÉLÉPHONE, ET PLUS DE « DEPOT »', () => {
    const visuels = lire('site/Visuels.tsx')
    const contenu = lire('site/contenu.ts')
    for (const nom of ['labo', 'quiz', 'catalogue', 'classement', 'groupe']) {
      expect(visuels, nom).toMatch(new RegExp(`\\n  ${nom}: \\{\\s*alt: '`))
      expect(contenu, nom).toContain(`visuel: '${nom}'`)
      expect(existsSync(new URL(`../public/ecrans/${nom}.webp`, import.meta.url)), nom).toBe(true)
    }
    expect(contenu).not.toContain("'depot'")
    expect(existsSync(new URL('../public/ecrans/depot.webp', import.meta.url))).toBe(false)
  })
})
