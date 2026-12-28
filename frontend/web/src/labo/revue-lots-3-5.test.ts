import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * La revue du 24/12, lots 3 à 5 : le portable et la lisibilité des dessins,
 * les doublons sur un téléphone, l'accessibilité. Des épreuves de lecture :
 * elles gardent ce qui se défait sans bruit (un `disabled` remis, une
 * consigne recachée, un trait repassé au gris pâle).
 */
const lire = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')
const css = lire('styles/app.css')
const communs = lire('labo/communs.tsx')
const regle = (selecteur: string) => {
  const debut = css.indexOf(`\n${selecteur} {`)
  return debut < 0 ? '' : css.slice(debut, css.indexOf('\n}', debut))
}
const VUES = ['Droites', 'Tangente', 'Projectile', 'Ph', 'Pile', 'Optique', 'Triangle', 'Balance', 'Stats', 'Complexes', 'Genetique', 'Phrase']

describe('lot 3 : le portable, et des dessins qui se lisent', () => {
  it('SUR UN ORDINATEUR, LA CONSIGNE RESTE À L’ÉCRAN ET LE DESSIN TIENT DANS LA HAUTEUR', () => {
    // Cachée seulement avant le premier geste (28/12), jamais sur un écran.
    expect(css).not.toMatch(/^\.labo__consigne \{\s+display: none;/m)
    expect(css).toContain(".labo[data-debut='attendu'] .labo__consigne {")
    // Borné par la hauteur de l'écran, avec un plancher : jamais « none ».
    expect(css).toContain('max-height: max(260px, min(520px, calc(100dvh - 400px)));')
    expect(css).not.toMatch(/\.labo__scene > svg \{\s+max-height: none;/)
  })

  it('UN TRAIT QUI PASSE SUR UNE ÉTIQUETTE NE LA BARRE PLUS', () => {
    const liseré = css.slice(css.indexOf('.labo__legende,\n.labo__repere {'))
    expect(liseré.slice(0, 200)).toContain('stroke: var(--labo-fond);')
    expect(liseré.slice(0, 200)).toContain('paint-order: stroke fill;')
    // Le liseré prend la couleur du fond de la scène, y compris la Lune, sombre.
    expect(regle('.labo__scene')).toContain('--labo-fond: var(--feuille);')
    expect(regle('.labo__scene--lune')).toContain('--labo-fond: var(--ardoise);')
    // Sur une forme colorée, pas de halo clair autour du texte.
    expect(regle('.labo__legende--nue')).toContain('stroke: none;')
    expect(lire('labo/labos/Balance.tsx')).toContain('labo__legende--nue')
    // Le nom d'un point se pose du côté opposé à l'autre point.
    expect(lire('labo/labos/Droites.tsx')).toContain("textAnchor={aGauche ? 'end' : 'start'}")
  })

  it('LES TEXTES DES DESSINS FONT 13 PX AU MOINS', () => {
    // La règle qui porte la taille : `.labo__repere` paraît aussi dans celle du liseré.
    for (const selecteur of ['labo__legende', 'labo__legende--point', 'labo__repere']) {
      const taille = Number(new RegExp(`\\n\\.${selecteur} \\{[^}]*font-size: (\\d+)px`).exec(css)?.[1])
      expect(taille, selecteur).toBeGreaterThanOrEqual(13)
    }
  })

  it('PLUS AUCUN TRAIT UTILE EN GRIS PÂLE', () => {
    // `filet` fait 1,25 sur le blanc, pour un seuil de 3 ; `ligne` fait 3,34.
    for (const vue of VUES) {
      const source = lire(`labo/labos/${vue}.tsx`)
      // Reste permis : les repères en pointillé du projectile, qui redisent des graduations écrites.
      const pales = source.split('\n').filter((l) => l.includes('var(--filet)') && !l.includes('strokeDasharray="3 5"'))
      expect(pales, vue).toEqual([])
    }
    expect(lire('labo/labos/Pile.tsx')).not.toContain('opacity="0.35"')
    expect(lire('labo/labos/Projectile.tsx')).not.toContain('opacity="0.3"')
    expect(lire('labo/labos/Ph.tsx').match(/stroke="var\(--ligne\)"/g)?.length).toBe(2)
  })

  it('UN CURSEUR SE RÈGLE AUSSI D’UN CRAN, ET DIT SA VALEUR AVEC SON UNITÉ', () => {
    const curseur = communs.slice(communs.indexOf('export function Curseur('), communs.indexOf('export function Cran('))
    expect(curseur).toContain('aria-label={`${libelle} : un cran de moins`}')
    expect(curseur).toContain('aria-label={`${libelle} : un cran de plus`}')
    expect(curseur).toContain('aria-valuetext={ecrire(valeur)}')
    // Le nom du curseur ne change plus à chaque pas.
    expect(curseur).toContain('aria-label={libelle}')
    expect(curseur).not.toContain('<label')
    // Le labo des fonctions passe par la même pièce.
    // Chaque coefficient y porte désormais son nom en mots (25/12).
    expect(lire('labo/LaboTableau.tsx')).toContain('<Curseur {...reglages[cle]}')
    expect(lire('labo/LaboTableau.tsx')).not.toContain('type="range"')
  })

  it('LES CIBLES : UNE PASTILLE ET UNE POIGNÉE À LA TAILLE DU DOIGT', () => {
    expect(regle('.labo__pastille')).toContain('min-width: var(--cible);')
    for (const vue of ['Droites', 'Triangle', 'Complexes']) {
      const source = lire(`labo/labos/${vue}.tsx`)
      expect(source, vue).toContain('r="30"')
      expect(source, vue).not.toMatch(/labo__poignee[^>]*r="24"/)
    }
  })
})

describe('lot 4 : sur un téléphone, rien n’est dit deux fois', () => {
  it('CINQ RONDS À LA PLACE DE LA LISTE, QUI SE DÉPLIE D’UN TOUCHER', () => {
    const panneau = communs.slice(communs.indexOf('export function PanneauDefis<E>'), communs.indexOf('export function ConsigneDuDefi<E>'))
    expect(panneau).toContain('const [liste, setListe] = useState(false)')
    expect(panneau).toContain('<button type="button" className="labo__ronds" aria-expanded={liste} onClick={() => setListe(!liste)}>')
    // La liste n'est dessinée que dépliée.
    expect(panneau).toMatch(/\{liste \? \(\s+<ol className="labo__liste">/)
    // Le compte est écrit pour qui ne voit pas les ronds.
    expect(panneau).toContain('{reussis} sur {defis.length}')
    expect(regle('.labo__ronds')).toContain('min-height: var(--cible);')
  })

  it('LE GRAND CHIFFRE S’EFFACE QUAND LA SCÈNE PORTE DÉJÀ LA VALEUR', () => {
    for (const vue of ['Balance', 'Pile', 'Stats', 'Ph', 'Projectile']) {
      expect(lire(`labo/labos/${vue}.tsx`), vue).toMatch(/<Lecture\s+doublon/)
    }
    // Là où le chiffre n'est écrit nulle part ailleurs, il reste.
    for (const vue of ['Optique', 'Complexes', 'Genetique', 'Triangle', 'Droites', 'Tangente']) {
      expect(lire(`labo/labos/${vue}.tsx`), vue).not.toMatch(/<Lecture\s+doublon/)
    }
    expect(css).toMatch(/\n\.labo__lecture--doublon > \.labo__titre,\s+\.labo__lecture--doublon > \.labo__chiffre \{\s+display: none;/)
    // Sur un ordinateur, la scène et le panneau sont côte à côte : le chiffre revient.
    expect(css).toMatch(/@media \(min-width: 840px\) \{\s+\.labo__lecture--doublon > \.labo__titre,\s+\.labo__lecture--doublon > \.labo__chiffre \{\s+display: block;/)
    // La phrase n'a plus de grand titre : la consigne dit déjà la langue et le point.
    expect(lire('labo/labos/Phrase.tsx')).not.toContain('<Lecture')
  })

  it('APRÈS UNE RÉUSSITE, LA CHOUETTE NE CONTREDIT PLUS LE BOUTON', () => {
    // Depuis le 25/12, la chouette ne donne plus l'indice suivant : la consigne le porte.
    expect(communs).toContain('const suite = aFaire && !suivantAuBouton && horsDefi ?')
    for (const vue of ['Balance', 'Phrase']) {
      const source = lire(`labo/labos/${vue}.tsx`)
      expect(source, vue).toContain('suivantAuBouton={Boolean(suivant)}')
      expect(source, vue).toMatch(/data-suite onClick=\{\(\) => charger\(suivant\.cible\)\}/)
    }
  })
})

describe('lot 5 : l’accessibilité', () => {
  it('LE FOCUS NE RETOMBE PLUS EN HAUT DE LA PAGE QUAND UN BOUTON DISPARAÎT', () => {
    expect(communs).toContain('export function useFocusApres()')
    const phrase = lire('labo/labos/Phrase.tsx')
    // Poser : le voisin dans la réserve, sinon la suite ou le premier morceau posé.
    expect(phrase).toContain("focusApres(() => morceau('labo__morceaux', place) ??")
    // Reprendre : le voisin dans la phrase, sinon la réserve.
    expect(phrase).toContain("focusApres(() => morceau('labo__phrase', place) ?? morceau('labo__morceaux', 0))")
    const balance = lire('labo/labos/Balance.tsx')
    expect(balance).toContain("if (resolue(suite) && !finie) focusApres(() => dans('[data-suite]') ?? dans('[data-reprendre]'))")
    expect(balance).toContain("focusApres(() => dans('.labo__geste'))")
  })

  it('À LA BORNE, UN BOUTON RESTE EN PLACE : « aria-disabled », JAMAIS « disabled »', () => {
    const cran = communs.slice(communs.indexOf('export function Cran('), communs.indexOf('export function useFocusApres()'))
    expect(cran).not.toMatch(/\sdisabled=\{/)
    expect(cran.match(/aria-disabled=\{/g)?.length).toBe(2)
    // Un clic à la borne ne fait rien.
    expect(cran).toContain('onClick={() => (valeur > min ? onChange(valeur - 1) : undefined)}')
    expect(css).toContain(".labo__stepper button[aria-disabled='true'] {")
    // Le tir et la chute : le bouton occupé garde le focus pendant le mouvement.
    expect(lire('labo/labos/Projectile.tsx')).toContain('onClick={tirer} aria-disabled={enVol}')
    expect(lire('labo/labos/Projectile.tsx')).toContain('if (enVol) return')
    expect(lire('labo/LaboTableau.tsx')).toContain('onClick={lacher} aria-disabled={enChute}')
    expect(lire('labo/LaboTableau.tsx')).toContain('if (enChute) return')
    expect(css).toContain(".btn:disabled,\n.btn[aria-disabled='true'] {")
  })

  it('PENDANT UN VOL OU UNE CHUTE, LE CHIFFRE QUI DÉFILE N’EST PAS ANNONCÉ', () => {
    expect(communs).toContain("aria-live={muet ? 'off' : 'polite'}")
    expect(lire('labo/labos/Projectile.tsx')).toContain('muet={enVol}')
    expect(lire('labo/LaboTableau.tsx')).toContain('muet={enChute}')
  })

  it('LE DÉFI EN COURS SE DIT, ET L’ANGLAIS SE PRONONCE EN ANGLAIS', () => {
    expect(communs).toContain("aria-current={ici ? 'true' : undefined}")
    expect(communs).toContain("const dit = `${fait ? ' Réussi.' : ''}${ici ? ' En cours.' : ''}`")
    const phrase = lire('labo/labos/Phrase.tsx')
    // Les groupes ont un nom français : la langue n'est plus posée sur eux.
    expect(phrase).not.toMatch(/role="group"[^>]*lang=/)
    expect(phrase).toContain('<span lang="en">{bout.slice(2, -2)}</span>')
    // Le « x » d'une boîte verte : clair, 5,33 contre 3,12 à l'encre.
    expect(lire('labo/labos/Balance.tsx')).toContain("${seul ? ' labo__legende--claire' : ''}")
    expect(regle('.labo__legende--claire')).toContain('fill: var(--feuille);')
    // Une poignée à glisser n'est pas un bouton pour le lecteur d'écran : les crans le sont.
    for (const vue of ['Droites', 'Triangle', 'Complexes']) {
      expect(lire(`labo/labos/${vue}.tsx`), vue).toMatch(/className="labo__poignee"\s+aria-hidden="true"/)
    }
  })
})
