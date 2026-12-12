import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Les feuilles de style tiennent debout.
 *
 * --- Le défaut que ces tests empêchent de revenir ----------------------
 *
 * Le 15/11, en déplaçant une règle dans `tokens.css`, j'ai fermé `:root`
 * une ligne trop tôt. Six jetons — `--col`, `--col-narrow`, `--focus-ring`
 * et les trois `--motion-*` — se sont retrouvés **hors de toute règle**,
 * coincés entre la fin d'un `@media` et son accolade fermante.
 *
 * Rien ne l'a signalé. Les accolades s'équilibraient toujours, les six
 * gardes de style sont restées vertes — elles cherchent du texte, pas une
 * structure — et `vite build` compile sans se plaindre, parce qu'une
 * déclaration orpheline est simplement ignorée par le navigateur. Le site
 * aurait perdu sa largeur de colonne, son anneau de focus et ses durées
 * d'animation, en silence.
 *
 * Un test qui lit du texte ne voit pas une accolade de travers. Celui-ci
 * compte la profondeur.
 */
const FEUILLES = ['src/styles/tokens.css', 'src/styles/app.css']

/** La feuille sans ses commentaires : ils contiennent des accolades. */
const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

describe('la structure des feuilles de style', () => {
  for (const feuille of FEUILLES) {
    const css = sansCommentaires(readFileSync(feuille, 'utf-8'))

    it(`${feuille} : les accolades s’équilibrent`, () => {
      expect(
        (css.match(/\{/g) ?? []).length,
        'une accolade manque ou est en trop',
      ).toBe((css.match(/\}/g) ?? []).length)
    })

    it(`${feuille} : aucune déclaration hors d’une règle`, () => {
      /*
       * Une PILE, et non une profondeur.
       *
       * La première version comptait les accolades et acceptait toute
       * déclaration à une profondeur d'au moins un. Elle a laissé passer
       * le défaut même qui l’a fait écrire : les six jetons orphelins
       * étaient à la profondeur 1 — **dans** un `@media`, mais dans aucun
       * sélecteur. Une at-rule ouvre une accolade sans ouvrir une règle.
       *
       * On retient donc ce que chaque accolade a ouvert : `@` pour une
       * at-rule, `.` pour un sélecteur. Une déclaration n’est chez elle
       * que si le bloc le plus proche est un sélecteur.
       */
      const orphelines: string[] = []
      /*
       * Trois sortes de blocs, et seule la première est fautive.
       *
       * `@media`, `@supports`, `@layer`, `@container` contiennent des
       * RÈGLES : une déclaration posée directement dedans est orpheline.
       *
       * `@font-face`, `@property`, `@page` contiennent des DÉCLARATIONS :
       * `font-family: ...` y est parfaitement à sa place. La première
       * version les signalait toutes — 34 faux positifs rien que pour les
       * polices.
       */
      const CONDITIONNELLES = /^@(media|supports|layer|container)/
      const pile: ('cond' | 'decl')[] = []

      for (const [rang, brute] of css.split('\n').entries()) {
        const ligne = brute.trim()
        if (ligne === '') continue

        const dedans = pile[pile.length - 1]
        const estDeclaration = /^[-a-z][\w-]*\s*:[^:{}]*;$/i.test(ligne)
        if (estDeclaration && dedans !== 'decl') {
          orphelines.push(`${feuille}:${rang + 1} — ${ligne}`)
        }

        // Le prélude décide : ce qui commence par « @ » est une at-rule.
        for (const caractere of ligne) {
          if (caractere === '{') {
            pile.push(CONDITIONNELLES.test(ligne) ? 'cond' : 'decl')
          } else if (caractere === '}') {
            pile.pop()
          }
        }
      }

      expect(
        orphelines,
        'une déclaration vit hors de tout sélecteur : le navigateur '
          + 'l’ignore, et rien ne le dit',
      ).toEqual([])
    })
  }

  it('chaque var(--x) employé est défini quelque part', () => {
    /*
     * Un `var()` qui pointe vers rien ne lève aucune erreur : la
     * déclaration devient invalide, et le navigateur applique la valeur
     * héritée ou initiale. La page s’affiche, simplement de travers.
     *
     * Deux fois dans ce dépôt : `--rayon-2`, puis `--t-micro` le 15/11 —
     * celui-là écrit par moi, dans le correctif même qui rendait le
     * verdict d’un quiz lisible.
     */
    const definis = new Set<string>()
    const employes = new Map<string, string>()

    for (const feuille of FEUILLES) {
      const css = sansCommentaires(readFileSync(feuille, 'utf-8'))
      for (const m of css.matchAll(/^\s*(--[\w-]+)\s*:/gm)) {
        definis.add(m[1])
      }
      for (const m of css.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!employes.has(m[1])) employes.set(m[1], feuille)
      }
    }

    const manquants = [...employes.entries()]
      .filter(([jeton]) => !definis.has(jeton))
      .map(([jeton, feuille]) => `${jeton} (${feuille})`)

    expect(employes.size, 'la lecture n’a rien trouvé').toBeGreaterThan(40)
    expect(
      manquants,
      'un var() pointe vers un jeton qui n’existe pas : la règle est '
        + 'ignorée, en silence',
    ).toEqual([])
  })

  it('les jetons de la charte vivent tous dans une règle', () => {
    const css = sansCommentaires(readFileSync('src/styles/tokens.css', 'utf-8'))
    /*
     * La liste porte les jetons **ajoutés après** le gros bloc de la
     * charte : ce sont eux qu’une accolade fermée une ligne trop tôt
     * laisse tomber hors de `:root`, et un `var()` orphelin ne lève
     * aucune erreur — il ne peint rien, et personne ne le voit.
     *
     * Les sept noms du 11/11 étaient les alias de compatibilité
     * (`--col`, `--rail`, `--motion-*`…). Ils sont partis le 08/12, et la
     * liste prend les jetons de la v2 qui occupent la même place : les
     * largeurs de la charte, la gouttière, la hauteur de la barre et
     * l’anneau de focus.
     */
    const attendus = [
      '--largeur-contenu:',
      '--largeur-lecture:',
      '--largeur-rail:',
      '--largeur-barre-laterale:',
      '--gouttiere:',
      '--hauteur-barre:',
      '--focus-ring:',
    ]
    for (const jeton of attendus) {
      const place = css.indexOf(jeton)
      expect(place, `${jeton} a disparu`).toBeGreaterThan(-1)
      const avant = css.slice(0, place)
      const profondeur =
        (avant.match(/\{/g) ?? []).length - (avant.match(/\}/g) ?? []).length
      expect(
        profondeur,
        `${jeton} est à la profondeur ${profondeur} : il n’est dans aucun `
          + 'sélecteur, donc il ne s’applique nulle part',
      ).toBeGreaterThanOrEqual(1)
    }
  })
})
