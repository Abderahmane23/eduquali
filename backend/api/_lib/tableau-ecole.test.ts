import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { FENETRES, FENETRE_PAR_DEFAUT, fenetreDe } from './tableau-ecole.ts'

/**
 * Le tableau de bord d'une école, et ce qu'elle a le droit d'y lire.
 *
 * Une école saisissait ses classes et ne voyait plus rien : la présence était
 * comptée, et montrée à deux personnes seulement — le professeur et la
 * famille. Ces épreuves tiennent ce qui ne se voit pas à l'écran : de quelle
 * école on parle, et de quels élèves.
 */
const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/[^\n]*/g, '')

const migration = readFileSync(
  new URL('../../supabase/migrations/0080_le_tableau_de_lecole.sql', import.meta.url),
  'utf-8',
)
  // Sans les commentaires : ils citent les mots que les épreuves cherchent.
  .replace(/--[^\n]*/g, '')

function route(debut: string): string {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `route introuvable : ${debut}`)
  return routes.slice(i, routes.indexOf('\napp.', i + 1))
}

function fonction(nom: string): string {
  const i = migration.indexOf(`create or replace function ${nom}(`)
  assert.ok(i >= 0, `fonction introuvable : ${nom}`)
  return migration.slice(i, migration.indexOf('$$;', i))
}

describe('la fenêtre que regarde une école', () => {
  it('trois périodes, et trente jours par défaut', () => {
    assert.deepEqual([...FENETRES], [7, 30, 90])
    assert.equal(FENETRE_PAR_DEFAUT, 30)
    assert.equal(fenetreDe('7'), 7)
    assert.equal(fenetreDe('90'), 90)
  })

  it('TOUT LE RESTE RETOMBE SUR TRENTE', () => {
    /*
     * Un paramètre libre finirait en `?jours=3650` : la réponse grossirait
     * avec l'histoire de l'école, et plus avec ce qu'elle regarde.
     */
    for (const valeur of ['3650', '0', '-7', '31', 'abc', '', undefined, null]) {
      assert.equal(fenetreDe(valeur), 30, `valeur : ${valeur}`)
    }
  })

  it('la base borne aussi, de son côté', () => {
    for (const nom of ['tableau_de_lecole', 'presence_de_lecole']) {
      assert.match(
        fonction(nom),
        /greatest\(1, least\(coalesce\(p_jours, 30\), 90\)\)/,
      )
    }
  })
})

describe('de quelle école on parle', () => {
  for (const chemin of ['/institution/tableau', '/institution/presence']) {
    const corps = route(`app.get('${chemin}'`)

    it(`${chemin} : L’ÉCOLE VIENT DU JETON, JAMAIS DE L’ADRESSE`, () => {
      /*
       * La fonction SQL prend l'identifiant en paramètre et ne vérifie rien.
       * Un `:id` dans le chemin, ou un identifiant lu dans la requête, serait
       * la présence des élèves de n'importe quelle école.
       */
      assert.doesNotMatch(chemin, /:/)
      assert.match(corps, /institutionIdOf\(userId\)/)
      assert.match(corps, /p_institution: institutionId/)
      assert.doesNotMatch(corps, /req\.param\(/)
      assert.doesNotMatch(corps, /req\.query\('(id|institution|ecole)'/)
    })

    it(`${chemin} : fermée à qui n’est pas une école`, () => {
      assert.match(corps, /if \(!userId\)[\s\S]*?401/)
      assert.match(corps, /if \(!institutionId\)[\s\S]*?403/)
    })

    it(`${chemin} : la fenêtre passe par les trois périodes`, () => {
      assert.match(corps, /p_jours: fenetreDe\(c\.req\.query\('jours'\)\)/)
    })
  }
})

describe('de quels élèves, et dans quelles séances', () => {
  for (const nom of ['tableau_de_lecole', 'presence_de_lecole']) {
    const corps = fonction(nom)

    it(`${nom} : LES ÉLÈVES QUI ONT ACCEPTÉ LEUR CLASSE`, () => {
      /*
       * Un élève seulement invité n'a rien consenti (0073). Sa présence ne
       * doit remonter chez personne — et il n'en a de toute façon aucune.
       */
      assert.match(corps, /el\.status = 'ACTIVE'/)
    })

    it(`${nom} : LES SÉANCES DES PROFESSEURS DE L’ÉCOLE, ET ELLES SEULES`, () => {
      /*
       * Un élève qui prend par ailleurs un cours chez un professeur extérieur
       * ne doit pas le voir remonter chez son directeur.
       */
      assert.match(corps, /it\.status = 'ACTIVE'/)
      assert.match(corps, /lc\.teacher_id in \(select teacher_id from profs\)/)
    })

    it(`${nom} : seulement les places confirmées, hors séances annulées`, () => {
      assert.match(corps, /e\.status = 'CONFIRMED'/)
      assert.match(corps, /s\.status <> 'CANCELLED'/)
    })
  }

  it('la présence ne rend ni numéro ni identifiant de compte', () => {
    const corps = fonction('presence_de_lecole')
    const rendu = corps.slice(corps.indexOf('select jsonb_build_object('))
    assert.doesNotMatch(rendu, /student_phone/)
    assert.doesNotMatch(rendu, /student_user_id/)
    assert.doesNotMatch(rendu, /\bphone\b/)
  })
})
