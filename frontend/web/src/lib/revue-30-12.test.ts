import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) =>
  readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const css = lire('styles/app.css')
const jetons = lire('styles/tokens.css')

/** Revue du 30/12, lot 1 : les défauts nets, sans décision à prendre. */
describe('la revue du 30/12, lot 1', () => {
  it('1. « ABONNEMENT ET FACTURES » MÈNE UNE ÉCOLE À SA CONFIGURATION', () => {
    const menu = lire('components/MenuDuCompte.tsx')
    expect(menu).toContain("{ vers: '/configuration', etat: { ouvrir: 'abonnement' }, mot: 'Abonnement et factures'")
    expect(menu).toContain('state={e.etat}')
  })

  it('2. LE CHOIX DU PROFIL A UN RETOUR, « SE CONNECTER », ET PAS DE « 1/1 »', () => {
    const signup = lire('onboarding/Signup.tsx')
    const flux = lire('onboarding/OnboardingFlow.tsx')
    expect(signup).toMatch(/flow="intro"[\s\S]*onBackOut=[\s\S]*connexion/)
    expect(flux).toContain('<Link className="flow__connexion" to="/connexion">')
    expect(flux).toMatch(/\{steps\.length > 1 \? \(\s*<span className="flow__counter">/)
  })

  it('3. LA BARRE DE TITRE EST LE TITRE DE LA PAGE, SAUF SI LA PAGE A LE SIEN', () => {
    expect(lire('components/ui.tsx')).toContain("const Titre = titreDansLaPage ? 'span' : 'h1'")
    for (const f of ['screens/Courses.tsx', 'screens/Offers.tsx', 'screens/Tests.tsx', 'screens/Competences.tsx']) {
      expect(lire(f), f).toContain('onBack titreDansLaPage />')
    }
  })

  it('4. CRÉER UN QUIZ : UN TITRE, ET UNE CASE « BONNE RÉPONSE » QUI NE CHANGE PAS DE NOM', () => {
    const quiz = lire('screens/Quiz.tsx')
    expect(quiz).toContain("title={quizId ? 'Modifier le quiz' : 'Créer un quiz'}")
    expect(quiz).not.toContain("'Vraie' : 'Fausse'")
    expect(quiz).toContain('aria-label={`Réponse ${i + 1} : bonne réponse`}')
    expect(css).toMatch(/\.quizrep__marque input\[type='checkbox'\] \{\s*width: 22px;/)
  })

  it('5. UN CHAMP DE FICHIER CACHÉ NE SE PREND PAS AU CLAVIER', () => {
    for (const f of ['screens/MesFiches.tsx', 'screens/Dossier.tsx']) {
      expect(lire(f), f).toMatch(/type="file"[\s\S]{0,200}tabIndex=\{-1\}\s*aria-hidden="true"/)
    }
  })

  it('6. LE MENU DÉFILE DANS LE SIEN, SANS EMPORTER LA PAGE', () => {
    expect(css).toMatch(/\.entete__volet \{[^}]*overscroll-behavior: contain;/)
  })

  it('7-8. LE LIEN ENSEIGNANTS ET « ENREGISTREMENTS »', () => {
    const contenu = lire('site/contenu.ts')
    expect(contenu).not.toMatch(/rediffusion[s]?'/)
  })

  it('9. AUCUN SURVOL HORS DE @media (hover: hover), AUCUNE CARTE QUI SE SOULÈVE', () => {
    // Le même découpage que l'outil de la revue : une règle :hover doit avoir
    // un @media (hover…) parmi ses parents.
    const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const pile: string[] = []
    let tampon = ''
    const fautifs: string[] = []
    for (const c of sansCommentaires) {
      if (c === '{') {
        const sel = tampon.trim()
        if (sel.includes(':hover') && !sel.startsWith('@') && !pile.some((s) => s.startsWith('@media') && s.includes('hover'))) fautifs.push(sel)
        pile.push(sel)
        tampon = ''
      } else if (c === '}') {
        pile.pop()
        tampon = ''
      } else if (c === ';') tampon = ''
      else tampon += c
    }
    expect(fautifs).toEqual([])
    expect(css).not.toMatch(/\.card--tap:hover \{[^}]*translateY/)
  })

  it('10. L’APPUI S’ADOUCIT AUSSI SUR LES RANGÉES ET LES ONGLETS', () => {
    expect(css).toMatch(/\.segmented__item \{[^}]*transform var\(--duree-instant\)/)
    expect(css).toMatch(/transition: border-color var\(--duree-courte\) var\(--courbe-sortie\),\s*transform var\(--duree-instant\)/)
  })

  it('11. LE CHARGEMENT ENTRE DEUX ÉCRANS ATTEND UN INSTANT ; LES JETONS MORTS SONT PARTIS', () => {
    expect(lire('App.tsx')).toContain('className="chargement chargement--differe"')
    expect(css).toContain('var(--delai-indicateur) both')
    for (const mort of ['--courbe-lineaire', '--duree-minimale-indicateur', '--delai-expiration', '--duree-message', '--delai-infobulle']) {
      expect(jetons, mort).not.toContain(mort)
    }
  })

  it('12. LES BOUTONS DE PAIEMENT TIENNENT LEUR LARGEUR ET GARDENT LEUR SENS', () => {
    for (const f of ['components/PaiementDeFacture.tsx', 'screens/Formules.tsx', 'screens/Studio.tsx']) {
      const src = lire(f)
      expect(src, f).toContain('libelleOccupe="Envoi de la demande…"')
      expect(src, f).not.toMatch(/libelleOccupe="Envoi…" onClick=\{\(\) => void payer/)
    }
    expect(lire('components/PaiementDeFacture.tsx')).toContain('{`Payer ${gnf(montantGnf)} par MTN MoMo`}')
  })

  it('13. LE CONTOUR D’UN CHAMP PASSE 3:1 SUR LE PAPIER', () => {
    expect(jetons).toContain('--ligne: #857f9c;')
  })

  it('14. UNE ERREUR A SON ICÔNE ET « RÉESSAYER »', () => {
    const ui = lire('components/ui.tsx')
    expect(ui).toContain("{tone === 'ko' ? <Icon name=\"alert\" size={20} /> : null}")
    expect(ui).toContain('className="banner__reessayer" onClick={onReessayer}')
    expect(lire('screens/Ecole.tsx')).toContain('onReessayer={lecture.reload}')
  })

  it('15. UN ÉCRAN VIDE N’A NI TIRET NI FILIGRANE', () => {
    expect(lire('components/ui.tsx')).not.toContain("<Icon name={icon} size={28} /> : '—'")
    expect(css).not.toContain('--filigrane-q')
  })

  it('16. LA PRÉSENCE SE DIT EN CHIFFRES RÉELS, PAS EN POURCENTAGE', () => {
    for (const f of ['screens/Ecole.tsx', 'screens/ClasseEcole.tsx', 'screens/FicheEleve.tsx']) {
      expect(lire(f), f).not.toMatch(/\* 100\)\} %`/)
    }
  })

  it('17. LES TUILES DES CHIFFRES NE SONT PLUS VERTES NI JAUNES', () => {
    for (const f of ['screens/Ecole.tsx', 'screens/Dashboard.tsx']) {
      // Les tuiles des chiffres seulement : une cloche jaune sur « À faire »
      // dit ce qui compte, et reste.
      expect(lire(f), f).not.toMatch(/<Kpi\b(?:(?!\/>)[\s\S])*?ton="(jaune|vert)"/)
    }
  })
})

/** Revue du 30/12, lot copie : chaque promesse est vraie aujourd'hui. */
describe('la revue du 30/12, lot copie', () => {
  const contenu = lire('site/contenu.ts')

  it('LES ATTESTATIONS ET LES PAIEMENTS SONT DITS « DÈS L’ABONNEMENT PRO »', () => {
    expect(contenu).not.toContain('Des attestations que chacun vérifie en ligne.')
    // Une seule mention depuis le 31/12 : la page des cabinets. L'ancien
    // accueil, qui portait la seconde, a été remplacé.
    expect(contenu.match(/Dès l’abonnement Pro/g)?.length).toBe(1)
  })

  it('UNE SÉANCE SE PAIE À LA RÉSERVATION, SAUF SI L’ÉCOLE L’INCLUT', () => {
    expect(contenu.match(/sauf si (votre|son) école l’inclut/g)?.length).toBeGreaterThanOrEqual(4)
    expect(contenu).toContain('De 4 à 10 séances par apprenant et par')
  })

  it('PLUS DE « TOUT EST COMPRIS » NI DE « TOUT EST LÀ »', () => {
    expect(contenu).not.toMatch(/tout est compris|tout est là|Essayez tout\. /)
    expect(lire('screens/Promotions.tsx')).not.toContain('familles atteintes')
  })

  it('L’APERÇU DE PARTAGE SUIT L’ACCUEIL', () => {
    const tete = readFileSync(new URL('../../index.html', import.meta.url), 'utf-8')
    // L'accueil des cabinets et des écoles depuis le 31/12.
    expect(tete).toContain('<title>EduQuali — Mettez vos formations en ligne, touchez toute la Guinée</title>')
    expect(tete).toContain('content="Mettez vos formations en ligne. Touchez toute la Guinée."')
    expect(tete).not.toContain('Enseignez à votre façon')
  })
})

/** Revue du 30/12, lots 3 à 5 : lisibilité, hiérarchie, mouvement. */
describe('la revue du 30/12, lots 3 à 5', () => {
  it('3. LE TEXTE SECONDAIRE NE DESCEND PLUS SOUS 14 PX SUR PORTABLE ; LE LABO A UN PLANCHER', () => {
    expect(css).toMatch(/--t-donnee: 1rem;\s*--t-secondaire: 1rem;/)
    expect(css).toContain('--t-corps: max(13px, 0.8125rem);')
    expect(css).toContain('--t-etiquette: max(12px, 0.6875rem);')
  })

  it('3. LES CIBLES AU DOIGT ; UN SEUL TÉLÉPHONE SUR LA PAGE DES ÉTABLISSEMENTS', () => {
    expect(css).toMatch(/\.topbar__brand \{[^}]*min-width: var\(--cible\);/)
    expect(css).toMatch(/a\.agenda-ligne__lien \{[^}]*min-height: var\(--cible\);/)
    expect(lire('site/contenu.ts')).not.toContain("eventail: ['tableau', 'classe', 'assistant']")
  })

  it('4. UN SEUL APLAT : LES ÉTATS CHOISIS EN PÂLE, UN SEUL BOUTON PLEIN AUX TARIFS', () => {
    expect(css).toMatch(/\.tag\[aria-pressed='true'\] \{[^}]*background: var\(--violette-pale\)/)
    expect(css).toMatch(/\.steps__item\[data-state='current'\] \{[^}]*background: var\(--violette-pale\)/)
    expect(lire('site/Tarifs.tsx')).toContain("carte.cle === 'ecoles' ? 'btn--primary' : 'btn--ghost'")
    expect(css).toMatch(/\.btn--ghost \{[^}]*border-width: var\(--trait-fin\);/)
  })

  it('4. LE DOSSIER PASSE AVANT L’AGENDA ; L’ÉCOLE A « CRÉER UNE CLASSE » EN HAUT', () => {
    expect(lire('screens/Dashboard.tsx')).toContain('{dossierVerifie ? null : demarrage}')
    expect(lire('screens/Ecole.tsx')).toContain("to=\"/configuration\" state={{ ouvrir: 'classe' }}")
    expect(lire('screens/Configuration.tsx')).toContain("demande === 'classe'")
  })

  it('4. SOUS LE PREMIER BOUTON, LA RASSURANCE SEULE ; DES NOMS QUI SE SUIVENT', () => {
    const page = lire('site/PagePublique.tsx')
    expect(page).not.toContain('Vous avez une question&nbsp;? Appelez-nous au')
    expect(lire('screens/Live.tsx')).toContain('<AppBar title="Programmer une séance" onBack />')
    expect(lire('components/BandeauDossier.tsx')).toContain('En attendant, créer un quiz')
    expect(lire('components/Invitations.tsx')).toContain('vous invite en')
  })

  it('5. L’ANIMATION DE L’ACCUEIL JOUE UN TOUR, PUIS « REVOIR LA DÉMONSTRATION »', () => {
    const anim = lire('site/AnimationDuHero.tsx')
    expect(anim).not.toContain('% SCENES.length')
    expect(anim).toContain('Revoir la démonstration')
    expect(anim).toContain('new IntersectionObserver')
  })

  it('5. LA QUESTION DU JOUR NE SE FERME PLUS SEULE, NI NE COUVRE UNE INVITATION', () => {
    const q = lire('components/QuestionDuJour.tsx')
    expect(q).not.toContain('LECTURE_AVANT_DE_FERMER')
    expect(q).toContain('>Terminer</Button>')
    expect(lire('screens/Famille.tsx')).toContain('<QuestionDuJour ouvrirSeule={invitationsEnAttente === 0} />')
  })

  it('5. LA CHOUETTE SE POSE, LA SOIE NE GLISSE PLUS, LE TITRE NE MONTE PLUS', () => {
    const debut = css.indexOf('.chouette {')
    const bloc = css.slice(debut, css.indexOf('@keyframes chouette-pointe', debut))
    expect(bloc.match(/infinite;/g)?.length).toBe(1)
    expect(css).not.toContain('animation: site-soie')
    expect(css).toContain('.site-hero__texte > :not(h1) {')
  })

  it('5. DES ICÔNES QUI NE TROMPENT PLUS ; UNE PASTILLE AU LIEU DU BORD DANS L’AGENDA', () => {
    const app = lire('App.tsx')
    expect(app).toContain("label: 'Mes cours vidéo',\n      icon: 'video' as const")
    expect(app).toContain("{ to: '/configuration', label: 'Classes', icon: 'chalkboard' as const }")
    expect(app).not.toMatch(/label: 'Direct', icon: '(play|clock)'/)
    expect(css).not.toContain('border-inline-start: 4px solid var(--couleur-matiere);')
  })
})

describe('la revue du 30/12, suites', () => {
  it('LA BOUTIQUE RESTE MASQUÉE DU MENU (DÉCISION DU 20/12)', () => {
    expect(lire('components/MenuDuCompte.tsx')).not.toContain("vers: '/boutique'")
  })

  it('LES EXAMENS BLANCS SONT DITS « PRÉPARÉS PAR LES PROFESSEURS » TANT QUE CEUX D’EDUQUALI SONT MASQUÉS', () => {
    const contenu = lire('site/contenu.ts')
    expect(contenu).not.toContain('Des examens blancs pour le BEPC et le BAC.')
    expect(contenu).toMatch(/préparés par (vos|les) professeurs/)
  })
})
