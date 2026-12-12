import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Le barrage de l'essentiel, et ses portes.
 *
 * Demande du propriétaire du 08/12 : que l'écran essentiel soit un vrai
 * barrage et non seulement un passage. Quelqu'un qui fermait l'onglet dessus
 * revenait sur un produit vide — liste d'offres vide pour un professeur,
 * catalogue non filtré pour un élève — sans rien qui lui dise pourquoi.
 *
 * --- Les deux façons de se tromper ici ---------------------------------
 *
 * Elles sont symétriques, et la seconde est la pire.
 *
 *   * **Pas assez de barrage** : l'écran se saute, et on retombe sur le
 *     produit vide. C'est l'état qu'on quitte.
 *   * **Trop de barrage** : quelqu'un se retrouve enfermé dehors de son
 *     propre compte. Il ne peut plus se déconnecter ni lire son numéro. Il
 *     ferme l'onglet et ne revient pas.
 *
 * Ce fichier tient les deux bords.
 */
const sansCommentaires = (chemin: string) =>
  readFileSync(chemin, 'utf-8')
    /*
     * Sinon deux de ces épreuves seraient vertes en lisant leur propre
     * justification : les commentaires du barrage nomment `essentielRepondu`,
     * `/profil/essentiel` et les portes.
     */
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '')

const app = sansCommentaires('src/App.tsx')

describe('LE BARRAGE EXISTE', () => {
  it('Guard renvoie à l’écran essentiel', () => {
    expect(
      app,
      'l’écran essentiel n’est plus qu’un passage : quelqu’un qui ferme '
        + 'l’onglet revient sur un produit vide',
    ).toContain('session.essentielRepondu === false')
    expect(app).toContain('<Navigate to="/profil/essentiel" replace />')
  })

  it('et il laisse passer quand l’information manque', () => {
    /*
     * `=== false`, et non `!session.essentielRepondu`.
     *
     * Le champ est facultatif : une session construite sans lui vaut
     * `undefined`, et `!undefined` est vrai. Avec la négation simple, tout
     * compte dont la session ne porte pas ce champ serait barré — y compris
     * celui d'un administrateur, qui n'a pas de parcours et ne pourrait donc
     * jamais sortir du barrage.
     *
     * Un barrage posé par erreur enferme quelqu'un dehors de son propre
     * compte. Un barrage manquant le laisse passer, et le pop-up le
     * rattrape. L'asymétrie est volontaire.
     */
    expect(
      app.includes('!session.essentielRepondu'),
      'la négation simple barre tout compte dont la session ne porte pas le '
        + 'champ — un administrateur ne sortirait jamais du barrage',
    ).toBe(false)
  })

  it('ET IL SE JUGE SUR UN FAIT, PAS SUR UN DRAPEAU', () => {
    /*
     * Une colonne `essentials_done` aurait suffi, et aurait pu mentir :
     * posée à vrai le jour de l'inscription, elle resterait vraie après
     * qu'un professeur a supprimé sa dernière matière — et elle l'enverrait
     * sur un écran vide en lui disant que tout va bien.
     */
    const supabase = sansCommentaires('src/api/supabase.ts')
    expect(supabase).toContain("from('teacher_subjects')")
    expect(supabase).toContain("select('level_id')")
    expect(
      supabase.includes('essentials_done'),
      'un drapeau stocké est revenu : il mentira',
    ).toBe(false)
  })
})

describe('MAIS IL A DES PORTES', () => {
  /*
   * L'épreuve qui protège contre moi-même. Un barrage sans porte enferme
   * quelqu'un dehors de son propre compte, et c'est une panne dont il ne sort
   * pas : il ne peut ni se déconnecter, ni vérifier qui il est.
   */
  const liste = (() => {
    const debut = app.indexOf('const PASSE_LE_BARRAGE = [')
    return debut < 0 ? '' : app.slice(debut, app.indexOf(']', debut))
  })()

  it('l’écran essentiel lui-même, sinon la redirection boucle', () => {
    // Sans cette porte, `Guard` renvoie à l'écran essentiel depuis l'écran
    // essentiel : la navigation tourne en rond.
    expect(liste, 'la liste des portes a disparu').toContain(
      "'/profil/essentiel'",
    )
  })

  it('la suite du même parcours', () => {
    expect(liste).toContain("'/profil/compte-pret'")
    expect(liste).toContain("'/profil/completer'")
  })

  it('ET LE PROFIL, OÙ L’ON SE DÉCONNECTE', () => {
    expect(
      liste,
      'un compte dont on ne veut plus ne peut plus se quitter',
    ).toContain("'/profil'")
  })

  it('la liste reste courte', () => {
    /*
     * Chaque entrée est une porte dans un barrage, et une porte de trop le
     * vide de son sens. Quatre aujourd'hui ; au-delà de huit, c'est que le
     * barrage n'en est plus un et qu'il faut rouvrir la question plutôt
     * qu'ajouter une ligne.
     */
    const portes = (liste.match(/'/g) ?? []).length / 2
    expect(
      portes,
      `le barrage a ${portes} portes : ce n’est plus un barrage`,
    ).toBeLessThanOrEqual(8)
  })
})
