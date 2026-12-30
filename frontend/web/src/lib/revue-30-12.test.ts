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
    expect(contenu).toContain("lien: { texte: 'Voir la page enseignants', vers: '/enseignants' }")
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
    expect(contenu.match(/Dès l’abonnement Pro/g)?.length).toBe(2)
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
    expect(tete).toContain('<title>EduQuali — Le savoir, par des Guinéens, pour les Guinéens</title>')
    expect(tete).not.toContain('Enseignez à votre façon')
  })
})
