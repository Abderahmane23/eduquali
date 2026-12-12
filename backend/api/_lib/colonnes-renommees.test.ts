import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Les colonnes renommees ne doivent pas revenir sous leur ancien nom.
 *
 * --- Le defaut que ce fichier empeche de revenir ----------------------
 *
 * Le jour ou `parents` est devenue `students`, six colonnes `parent_id` ont
 * ete renommees en `student_id`. La fonction `my_parent_id()`, elle, **a
 * survecu en alias** : une quarantaine de politiques l'appellent, et on ne
 * peut pas enumerer `pg_policies` depuis ce poste.
 *
 * C'est exactement ce qui rend le piege mechant. En ecrivant `0070` j'ai pose
 * un predicat `se.parent_id = my_parent_id()` : la FONCTION existe, donc le
 * predicat avait l'air juste. La COLONNE, non.
 *
 * Une migration qui tombe a la pose, sur une base de production, avec un
 * message parlant d'une colonne inconnue sans dire laquelle des deux
 * politiques l'emploie.
 *
 * --- Pourquoi ce test lit les migrations et non la base ---------------
 *
 * Parce qu'il n'y a pas d'acces SQL direct depuis ce poste, seulement
 * PostgREST. Ce qui se verifie est donc le TEXTE : une migration non encore
 * posee qui nomme une colonne disparue. C'est le seul moment ou l'erreur est
 * encore gratuite.
 */
const DOSSIER = new URL('../../supabase/migrations/', import.meta.url)

/**
 * Les colonnes renommees, et leur nom actuel.
 *
 * La liste vient de la migration du renommage. Elle ne grandit que quand une
 * autre colonne est renommee — et c'est le bon moment pour y penser.
 */
const RENOMMEES: ReadonlyArray<{
  readonly table: string
  readonly avant: string
  readonly apres: string
}> = [
  { table: 'tutoring_requests', avant: 'parent_id', apres: 'student_id' },
  { table: 'enrolment_requests', avant: 'parent_id', apres: 'student_id' },
  { table: 'work_contracts', avant: 'parent_id', apres: 'student_id' },
  { table: 'course_purchases', avant: 'parent_id', apres: 'student_id' },
  { table: 'conversations', avant: 'parent_id', apres: 'student_id' },
  { table: 'session_enrolments', avant: 'parent_id', apres: 'student_id' },
]

/** Le numero d'une migration, pour savoir qui vient apres le renommage. */
const numero = (nom: string): number => Number(nom.slice(0, 4))

const migrations = readdirSync(DOSSIER)
  .filter((f) => f.endsWith('.sql'))
  .sort()

/** La migration qui a renomme. Tout ce qui vient apres doit employer le nom neuf. */
const renommage = (() => {
  for (const nom of migrations) {
    const texte = readFileSync(new URL(nom, DOSSIER), 'utf-8')
    if (texte.includes('alter table parents rename to students')) {
      return numero(nom)
    }
  }
  return null
})()

describe('les colonnes renommees', () => {
  it('la migration du renommage est bien la', () => {
    // Sans elle, ce test ne verifierait rien : il passerait en ne trouvant
    // aucune migration a examiner.
    assert.notEqual(
      renommage,
      null,
      'la migration qui renomme `parents` en `students` a disparu : ce test '
        + 'ne verifie plus rien',
    )
  })

  it('AUCUNE MIGRATION POSTERIEURE NE NOMME L’ANCIENNE COLONNE', () => {
    const fautifs: string[] = []

    for (const nom of migrations) {
      if (renommage == null || numero(nom) <= renommage) continue

      /*
       * Les commentaires sont retires. Celui de `0070` explique justement ce
       * piege et nomme `parent_id` trois fois : sans ce nettoyage, le test
       * tomberait sur sa propre explication — sixieme fois dans ce depot
       * qu'un garde lit de la prose.
       */
      const texte = readFileSync(new URL(nom, DOSSIER), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*--.*$/gm, '')

      for (const colonne of RENOMMEES) {
        // On cherche la colonne employee, pas le mot : `se.parent_id`,
        // `.eq('parent_id'`, `parent_id =`. Un nom de contrainte qui la
        // contient ne compte pas.
        const motif = new RegExp(
          `(?:^|[^\\w])${colonne.avant}\\s*(?:=|,|\\)|$)`,
          'm',
        )
        if (motif.test(texte)) {
          fautifs.push(`${nom} nomme \`${colonne.avant}\``)
          break
        }
      }
    }

    assert.deepEqual(
      fautifs,
      [],
      'une migration emploie une colonne renommee. Elle tombera a la pose, '
        + 'sur la base de production, et le message ne dira pas laquelle :\n'
        + fautifs.join('\n'),
    )
  })

  it('et le code du serveur non plus', () => {
    /*
     * Le Worker lit par PostgREST : une colonne inconnue rend une erreur a
     * l'appel, pas au deploiement. Un `.eq('parent_id', …)` passe la
     * compilation, passe la revue, et echoue chez la premiere personne qui
     * ouvre l'ecran.
     */
    const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')

    const fautifs: string[] = []
    for (const colonne of RENOMMEES) {
      // La forme qui compte : la colonne citee comme chaine dans un filtre
      // ou une selection.
      if (new RegExp(`['"\`]${colonne.avant}['"\`]`).test(worker)) {
        fautifs.push(colonne.avant)
      }
    }

    assert.deepEqual(
      fautifs,
      [],
      'le Worker nomme une colonne renommee : PostgREST rendra une erreur a '
        + 'l’appel, pas au deploiement',
    )
  })
})
