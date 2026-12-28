import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8')

/**
 * Les laboratoires dans les pages (21/12) : un onglet pour l'élève et le
 * professeur, une carte pour l'école, une page publique sans compte.
 */
describe('les laboratoires dans le produit', () => {
  it('UN ONGLET « LABO » DANS LES COMPTES, ET UNE PAGE PUBLIQUE SANS COMPTE', () => {
    const app = lire('App.tsx')
    expect(app).toContain('<Route path="/labo" element={<Guard><Labo /></Guard>} />')
    expect(app).toContain('<Route path="/laboratoires" element={<PageLaboratoires />} />')
    // Le Labo reste dans la barre de l'élève et du professeur (21/12).
    expect(app.match(/\{ to: '\/labo', label: 'Labo', icon: 'flask' as const \}/g)?.length).toBe(2)
    expect(lire('screens/Ecole.tsx')).toContain('to="/labo"')
  })

  it('MESSAGES SE LIT DANS LE MENU DU COMPTE, AVEC SES NON-LUS (25/12)', () => {
    expect(lire('App.tsx')).toContain('<MenuDuCompte />')
    const menu = lire('components/MenuDuCompte.tsx')
    expect(menu).toContain('<Link to="/messages" className="menu-compte__lien">')
    expect(menu).toContain('n + (g.unread ?? 0)')
  })

  /*
   * Le 23/12 : douze labos de plus, par lots de trois. Le menu passe à deux
   * étages, chaque labo a son fichier, et les points gardent leur plafond.
   */
  it('LE CROQUIS DU 27/12 : « LAB », UNE PASTILLE « CHANGER D’EXERCICE », L’EXERCICE DANS SA CARTE', () => {
    const tableau = lire('labo/LaboTableau.tsx')
    expect(tableau).toContain('<h1 className="labo__titre-page">Labo</h1>')
    expect(tableau).toContain('<span className="sr-only">Changer d’exercice</span>')
    // Une seule liste, groupée par matière ; l'adresse garde l'exercice.
    expect(tableau).toContain('<optgroup key={m.id} label={m.nom}>')
    expect(tableau).toContain("suite.set('labo', id)")
    // Ni le sujet ni le programme avant l'exercice.
    expect(tableau).not.toContain('className="labo__programme"')
    // L'explication se replie ; les phrases d'aide des réglages y sont.
    expect(lire('labo/communs.tsx')).toContain('<summary className="labo__pli-titre">Explication</summary>')
    const css = lire('styles/app.css')
    expect(css).toMatch(/\.labo__panneau \.labo__sens \{\s+display: none;/)
    expect(css).toMatch(/\.labo__banc \{\s+padding: var\(--espace-3\);\s+border: var\(--trait-fin\) solid var\(--filet\);/)
  })

  it('« AUTRE » : SA PROPRE VALEUR, DANS DES BORNES, SUR LES RÉGLAGES CHIFFRÉS', () => {
    const communs = lire('labo/communs.tsx')
    expect(communs).toContain("{libre ? ecrire(valeur) : 'Autre'}")
    expect(communs).toContain('nombre >= autre.min && nombre <= autre.max')
    const tableau = lire('labo/LaboTableau.tsx')
    expect(tableau).toContain("autre={{ min: 1, max: 200, unite: 'm' }}")
    expect(tableau).toContain("autre={{ min: 1, max: 24, unite: 'V' }}")
    // La force de poussée (28/12) : 160 N donnent 32 m/s, la limite du dessin.
    expect(lire('labo/labos/Projectile.tsx')).toContain("autre={{ min: 5, max: 160, unite: 'N' }}")
    expect(lire('labo/labos/Optique.tsx')).toContain("autre={{ min: 2, max: 30, unite: 'cm' }}")
  })

  it('« AUTRE » SUR CHAQUE CURSEUR (LOT 3.8) : LA VALEUR EXACTE, ENTRE LES MÊMES BORNES', () => {
    const communs = lire('labo/communs.tsx')
    const curseur = communs.slice(communs.indexOf('export function Curseur('), communs.indexOf('export function Cran('))
    expect(curseur).toContain('aria-label={`${libelle} : écrire une valeur exacte`}')
    expect(curseur).toContain('autre={{ min, max, unite }}')
    // La saisie remplace la glissière le temps d'écrire.
    expect(curseur).toContain('{saisie !== null ? (')
    // Un coefficient négatif s'écrit aussi avec le « − » du clavier typographique.
    expect(communs).toContain(".replace('−', '-')")
    expect(lire('labo/labos/Projectile.tsx')).toContain('unite="°"')
    expect(lire('labo/labos/Optique.tsx')).toContain('unite="cm"')
    // La zone de toucher du lien fait 44 px sans grandir la ligne.
    expect(lire('styles/app.css')).toMatch(/\.labo__autre-lien \{[^}]*margin-block: -12px;[^}]*padding: 12px/)
  })

  it('LE DESSIN GLISSE VERS LES NOUVEAUX RÉGLAGES (LOT 3.8), LES PHRASES RESTENT EXACTES', async () => {
    const { melangerEtats } = await import('./communs')
    const de = { d: 10, f: 5, liste: [0, 4], nom: 'a' }
    const vers = { d: 20, f: 5, liste: [2, 0], nom: 'b' }
    expect(melangerEtats(de, vers, 0.5)).toEqual({ d: 15, f: 5, liste: [1, 2], nom: 'b' })
    expect(melangerEtats(de, vers, 1)).toBe(vers)
    const communs = lire('labo/communs.tsx')
    // Les gestes en rafale (un point glissé au doigt) sont suivis sans délai, et le mouvement réduit coupe tout.
    expect(communs).toContain('const rafale = maintenant - dernier.current < 150')
    expect(communs).toMatch(/if \(reduit \|\| rafale \|\| de === etat\)/)
    for (const labo of ['Optique', 'Complexes', 'Droites', 'Triangle', 'Tangente', 'Stats']) {
      expect(lire(`labo/labos/${labo}.tsx`), labo).toMatch(/= useEtatDoux\(/)
    }
    // Les statistiques passent un objet stable : un objet neuf à chaque rendu relancerait le glissement sans fin.
    expect(lire('labo/labos/Stats.tsx')).toContain('const reperes = useMemo(() => ({ m: m ?? 0, med: med ?? 0 }), [m, med])')
    // La lumière avance le long des rayons ; immobile, elle disparaît.
    expect(lire('labo/labos/Optique.tsx')).toContain('className="labo__courant labo__lumiere"')
    expect(lire('styles/app.css')).toMatch(/\.labo__lumiere \{\s+display: none;/)
  })

  it('LE BOUTON D’ACTION SOUS LE GRAND CHIFFRE, À SA TAILLE', () => {
    for (const [source, mot] of [['labo/LaboTableau.tsx', 'Lâcher la bille'], ['labo/labos/Projectile.tsx', 'Tirer le projectile']]) {
      const tout = lire(source)
      // Dans le tableau, quatre labos : on lit celui de la chute.
      const code = tout.includes('function LaboChute(') ? tout.slice(tout.indexOf('function LaboChute(')) : tout
      expect(code, source).toContain('className="btn btn--primary labo__action"')
      expect(code.indexOf(mot), source).toBeLessThan(code.indexOf('<Valeurs '))
    }
  })

  it('CHAQUE LABO A SA MATIÈRE, SA PASTILLE ET SA PLACE DANS LE PROGRAMME, ET LE SERVEUR LE CONNAÎT', async () => {
    const { LABOS, MATIERES_DU_LABO, matieresOuvertes } = await import('./defis')
    const serveur = lire('../../../backend/api/_lib/labo.ts')
    expect(new Set(LABOS.map((l) => l.id)).size).toBe(LABOS.length)
    for (const l of LABOS) {
      expect(MATIERES_DU_LABO.some((m) => m.id === l.matiere), l.id).toBe(true)
      // Une pastille tient à trois par rangée sur un téléphone.
      expect(l.court.length, l.id).toBeLessThanOrEqual(12)
      expect(l.programme, l.id).toMatch(/^(BEPC|BAC|Lycée|Collège)/)
      // Sans cette ligne, le serveur refuse les points du labo (« Défi inconnu »).
      expect(serveur, l.id).toMatch(new RegExp(`\\n  ${l.id}: \\[`))
    }
    // Les labos d'une matière se suivent : le menu les lit dans cet ordre.
    const ordre = LABOS.map((l) => l.matiere).filter((m, i, liste) => m !== liste[i - 1])
    expect(new Set(ordre).size).toBe(ordre.length)
    expect(matieresOuvertes().map((m) => m.id)).toEqual(ordre)
  })

  it('LES LABOS DU 23/12 NE SE CHARGENT QU’À L’OUVERTURE, ET PARTAGENT LES MÊMES PIÈCES', () => {
    const tableau = lire('labo/LaboTableau.tsx')
    for (const nom of ['Droites', 'Tangente', 'Projectile', 'Ph', 'Pile', 'Optique', 'Triangle', 'Stats', 'Complexes', 'Genetique']) {
      expect(tableau, nom).toContain(`lazy(() => import('./labos/${nom}')`)
      const labo = lire(`labo/labos/${nom}.tsx`)
      expect(labo, nom).toContain("from '../communs'")
      expect(labo, nom).toMatch(/<ConsigneDuDefi laboId="[a-z]+" defis=\{defis\} c=\{c\} \/>/)
      expect(labo, nom).toMatch(/<PanneauDefis laboId="[a-z]+" defis=\{defis\} c=\{c\} \/>/)
      expect(labo, nom).toContain('useVerifier(')
    }
  })

  it('LA BALANCE : UN DÉFI SE TOUCHE POUR CHARGER SON ÉQUATION, ET AUCUN GESTE N’EST GRISÉ', () => {
    expect(lire('labo/LaboTableau.tsx')).toContain("lazy(() => import('./labos/Balance')")
    const balance = lire('labo/labos/Balance.tsx')
    expect(balance).toContain("from '../communs'")
    expect(balance).toContain("useVerifier('balance', defis, etat, c)")
    // La consigne et la chouette parlent de l'équation posée, jamais d'une autre.
    expect(balance).toContain('<ConsigneDuDefi laboId="balance" defis={defis} c={c} enCours={enCours} horsDefi={HORS_DEFI} />')
    expect(balance).toContain('onChoisir={(d) => charger(d.cible)}')
    expect(balance.match(/className="labo__geste"/g)?.length).toBe(3)
    expect(balance).not.toMatch(/labo__geste"[^>]*disabled/)
    // Le geste refusé dit sa raison, et le lecteur d'écran l'annonce.
    expect(balance).toContain('setMot(refus(etat, g))')
    // Depuis le 25/12, il se dit comme une erreur : `Retour` porte `aria-live`.
    expect(balance).toContain("<Retour ton={mot ? 'ko' : 'neutre'}>")
  })

  it('LA PHRASE EN MORCEAUX : UN DÉFI CHARGE SA PHRASE, ET L’ANGLAIS S’ANNONCE EN ANGLAIS', () => {
    expect(lire('labo/LaboTableau.tsx')).toContain("lazy(() => import('./labos/Phrase')")
    const phrase = lire('labo/labos/Phrase.tsx')
    expect(phrase).toContain("from '../communs'")
    expect(phrase).toContain("useVerifier('phrase', defis, etat, c)")
    expect(phrase).toContain('<ConsigneDuDefi laboId="phrase" defis={defis} c={c} enCours={enCours} horsDefi={HORS_DEFI} />')
    expect(phrase).toContain('onChoisir={(d) => charger(d.cible)}')
    // Les morceaux sont de vrais boutons. La langue est posée sur chaque morceau
    // et sur la phrase finie, pas sur les groupes : leur nom est en français.
    expect(phrase.match(/lang=\{point\.langue\}/g)?.length).toBe(3)
    expect(phrase).toContain('<div className="labo__morceaux" role="group" aria-label="Morceaux à poser">')
    expect(phrase).toMatch(/<span className="sr-only">Retirer : <\/span>\s+<span lang=\{point\.langue\}>\{phrase\.morceaux\[rang\]\}<\/span>/)
    // Sur un téléphone, la scène ne colle pas : ses boutons doivent pouvoir défiler.
    expect(lire('styles/app.css')).toMatch(/\.labo__scene--phrase \{\s*position: static;/)
  })

  it('LES CROISEMENTS : L’ÉCHIQUIER RESTE VIDE TANT QUE LES DEUX PARENTS NE SONT PAS CHOISIS', () => {
    const genetique = lire('labo/labos/Genetique.tsx')
    expect(genetique).toContain('useState<EtatCroisement>(DEPART)')
    expect(lire('labo/labos/genetique.regles.ts')).toContain("export const DEPART: EtatCroisement = { caractere: 'pois', p1: null, p2: null }")
    // Changer de caractère repart de zéro : sinon le même croisement réussirait trois défis d'un coup.
    expect(genetique).toContain('onChange={(id) => setEtat({ caractere: id, p1: null, p2: null })}')
    // Une couleur n'est jamais seule : le génotype et le phénotype sont écrits dans la case.
    expect(genetique).toContain('{ecrireGenotype(k, g)}</text>')
    expect(genetique).toContain('{k.phenotypes[g].un}</text>')
  })

  it('UN POINT QUI SE GLISSE SE RÈGLE AUSSI AU CLAVIER', () => {
    const droites = lire('labo/labos/Droites.tsx')
    expect(droites).toContain('onPointerMove={glisser(cle)}')
    // Les noms des crans vivent dans les règles depuis le 25/12 (« Abscisse de A », et non « x de A »).
    expect(droites.match(/<Cran \{\.\.\.REGLAGES_DROITES\.[ab][xy]\}/g)?.length).toBe(4)
    const triangle = lire('labo/labos/Triangle.tsx')
    expect(triangle).toContain('onPointerMove={glisser}')
    expect(triangle.match(/<Cran \{\.\.\.REGLAGES_TRIANGLE\.(adjacent|oppose)\}/g)?.length).toBe(2)
    const complexes = lire('labo/labos/Complexes.tsx')
    expect(complexes).toContain('onPointerMove={glisser}')
    expect(complexes.match(/<Cran \{\.\.\.REGLAGES_COMPLEXES\.[ab]\}/g)?.length).toBe(2)
    // La page ne défile pas sous le doigt qui tient le point.
    expect(lire('styles/app.css')).toMatch(/\.labo__poignee \{\s*cursor: grab;\s*touch-action: none;/)
  })

  it('DEUX CENTS POINTS PAR JOUR : AU PLAFOND, LA CHOUETTE LE DIT ET LES « +10 » S’EFFACENT', () => {
    const communs = lire('labo/communs.tsx')
    expect(communs).toContain('export const POINTS_DU_JOUR = 200')
    // « Vous avez gagné vos 200 points » se lisait comme un gain qui vient d'arriver (revue du 24/12).
    expect(communs).toContain('Vous avez déjà vos ${POINTS_DU_JOUR} points de labo du jour : les défis suivants se jouent sans points.')
    expect(communs).toContain("c.mode === 'compte' && !fait && !c.plafond ?")
    // Le même plafond que le serveur.
    const serveur = lire('../../../backend/api/_lib/labo.ts')
    expect(serveur).toContain('export const PLAFOND_PAR_JOUR = 20')
    expect(serveur).toContain('export const POINTS_PAR_DEFI = 10')
  })

  it('LE SITE ANNONCE LE VRAI NOMBRE DE LABOS, ET LES VRAIS POINTS', async () => {
    const { LABOS } = await import('./defis')
    // Un lot de labos change ce nombre : le titre du site le suit, ou cette épreuve le dit.
    const EN_LETTRES: Record<number, string> = { 7: 'Sept', 10: 'Dix', 13: 'Treize', 16: 'Seize' }
    const contenu = lire('site/contenu.ts')
    expect(contenu).toContain(`avant: '${EN_LETTRES[LABOS.length]} laboratoires. '`)
    // Le site écrivait « 20 points » ; le serveur en a toujours crédité dix.
    expect(contenu).toContain('chaque défi réussi rapporte 10 points')
    expect(contenu).not.toContain('rapporte 20 points')
    expect(lire('site/PagePublique.tsx')).not.toContain('quatre laboratoires')
  })

  it('UN VISITEUR ESSAIE, PUIS LA CHOUETTE PROPOSE DE GARDER SES POINTS', () => {
    // Les pièces partagées par tous les labos (23/12).
    const communs = lire('labo/communs.tsx')
    expect(communs).toContain('Défi réussi. Créez votre compte pour garder vos points.')
    expect(communs).toContain("if (mode !== 'compte') return { points: 0, plafond: false }")
    expect(lire('site/PagePublique.tsx')).toContain('<LaboTableau mode="visiteur" />')
    expect(lire('site/Laboratoires.tsx')).toContain('<LaboTableau mode="visiteur" />')
  })
})
