import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * L'ecole ajoute un professeur — et ne s'approprie personne.
 *
 * --- La decision du 29/10 ----------------------------------------------
 *
 * **L'ecole cree un compte neuf, ou elle ne fait rien.**
 *
 * Avant, un numero deja inscrit etait *rattache* a l'ecole. La raison
 * ecrite etait bonne — « un professeur peut enseigner dans deux ecoles » —
 * mais la consequence ne l'etait pas : une ecole pouvait ajouter a son
 * personnel quelqu'un qui n'avait rien demande, et ce professeur le
 * decouvrait en ouvrant son application.
 *
 * Rattacher un compte existant demande le consentement de son titulaire, et
 * ce consentement n'existe nulle part dans ce produit.
 */
const route = (() => {
  const brut = readFileSync(
    new URL('../[[...route]].ts', import.meta.url),
    'utf-8',
  )
  const debut = brut.indexOf("app.post('/institution/teachers'")
  assert.ok(debut > 0, 'la route a disparu')

  /*
   * Sans ses commentaires : celui qui precede la branche explique en toutes
   * lettres ce qu'elle NE fait plus — « il rattachait le compte existant ».
   * Un garde qui y chercherait `teacherIdOf` le trouverait dans sa propre
   * justification. Huitieme fois dans ce depot.
   */
  return brut
    .slice(debut, brut.indexOf('\napp.', debut + 1))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('un numero deja pris est signale, jamais attache', () => {
  it('L’ECOLE NE RECUPERE PAS UN COMPTE EXISTANT', () => {
    /*
     * **L'epreuve qui compte.** Si cette branche se remet a resoudre un
     * `teacherId` depuis le compte trouve, une ecole peut de nouveau
     * s'attribuer quelqu'un sans son accord — et rien a l'ecran du
     * professeur ne le lui dira.
     */
    const branche = route.slice(
      route.indexOf('if (existant)'),
      route.indexOf('motDePasseProvisoire'),
    )

    assert.ok(branche.length > 0, 'la branche du numero existant a disparu')
    assert.match(branche, /409/)
    assert.ok(
      !branche.includes('teacherIdOf'),
      'l’ecole recupere de nouveau un compte existant : elle s’approprie '
        + 'un professeur qui n’a rien demande',
    )
  })

  it('ET LA REPONSE N’APPREND RIEN SUR LA PERSONNE', () => {
    /*
     * La version d'avant distinguait « un compte qui n'est pas professeur »
     * du cas professeur. C'etait donner le **role** de n'importe qui a qui
     * tape des numeros — et une ecole en tape des dizaines par import.
     *
     * Il ne reste qu'un fait : le numero est pris.
     */
    assert.ok(
      !route.includes('n’est pas professeur'),
      'la reponse revele le role du compte trouve',
    )

    // Le `select` lui-meme ne doit pas ramener plus que l'existence.
    const lecture = route.slice(
      route.indexOf("from('profiles')"),
      route.indexOf('maybeSingle()'),
    )
    for (const colonne of ['role', 'first_name', 'last_name', 'email']) {
      assert.ok(
        !lecture.includes(colonne),
        `la route lit ${colonne} : une colonne de plus et la reponse en dit `
          + 'davantage qu’elle ne devrait',
      )
    }
  })

  it('et le message dit quoi faire', () => {
    /*
     * « Ce numero est pris » sans suite laisse le directeur devant un mur,
     * avec un professeur en face de lui. La seule action possible est que
     * la personne rejoigne l'ecole depuis son application.
     */
    assert.match(route, /vous rejoindre depuis son application/)
  })

  it('et le chemin de rattachement EXISTE maintenant', () => {
    /*
     * --- Ce qu'une epreuve disparue a servi a faire ---------------------
     *
     * Il y avait ici un fil tendu : « la route de rattachement n'existe pas
     * encore ». Elle gardait un trou ouvert par la decision du 29/10 — un
     * professeur deja inscrit devenait hors d'atteinte pour toute ecole,
     * puisqu'elle ne peut ni l'attacher ni creer un doublon.
     *
     * Le trou est bouche le meme jour : `POST /institution/teachers/inviter`
     * propose, `GET /teacher/invitations` liste, `POST /teacher/invitations/:id`
     * repond. Le fil est donc remplace par son inverse — la route doit
     * exister.
     *
     * Ce qu'il faut retenir de l'episode : le fil n'a PAS sonne tout seul.
     * Il cherchait `app.post('/teacher/ecoles`, un nom que je n'ai pas
     * retenu en ecrivant la route. Un garde qui vise un nom de chemin ne
     * garde pas une capacite, il garde une orthographe.
     */
    const brut = readFileSync(
      new URL('../[[...route]].ts', import.meta.url),
      'utf-8',
    )

    assert.match(brut, /app\.post\('\/institution\/teachers\/inviter'/)
    assert.match(brut, /app\.get\('\/teacher\/invitations'/)
    assert.match(brut, /app\.post\('\/teacher\/invitations\/:id'/)
  })
})
