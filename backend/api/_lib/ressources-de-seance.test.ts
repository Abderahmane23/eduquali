import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * A4 : les ressources d'une seance.
 *
 * « Rattacher plusieurs ressources a une seance, avec ordre. »
 *
 * --- La faille que ce fichier garde ------------------------------------
 *
 * Elle n'est pas evidente, et c'est pour cela qu'elle est dangereuse.
 *
 * La politique RLS de `0070` autorise un inscrit a lire une ressource
 * **parce qu'elle est posee sur une seance ou il est inscrit**. C'est ce qui
 * fait marcher A4 : sans ce chemin, rattacher une ressource ne la montrerait
 * a personne.
 *
 * Mais elle autorise aussi, mecaniquement, ceci : si je pose la ressource
 * d'un AUTRE professeur sur ma seance, mes inscrits la lisent — sans l'avoir
 * payee, et sans que son auteur le sache.
 *
 * La barriere est donc dans la route, pas dans la politique. Ce fichier
 * verifie qu'elle y est.
 */
const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/**
 * Le corps d'un gestionnaire, et LUI SEUL.
 *
 * --- Pourquoi pas jusqu'a la prochaine route -------------------------
 *
 * `indexOf('\napp.')` cherche la prochaine ROUTE, et entre deux routes il
 * y a tout ce qui est declare entre elles. Ici : un en-tete de section et
 * l'aide `ressourceDe`, qui emploie justement `owner_teacher_id`.
 *
 * La garde du controle d'appartenance passait donc en lisant le code d'une
 * AUTRE route. Trouve en lui retirant le controle qu’elle devait tenir :
 * elle n'a pas bronche.
 *
 * On coupe a la fermeture du gestionnaire — un `})` en debut de ligne,
 * qui est la forme de ce fichier.
 */
const gestionnaire = (depart: string) => {
  const debut = brut.indexOf(depart)
  assert.ok(debut > 0, `${depart} a disparu`)
  const fin = brut.indexOf('\n})', debut)
  assert.ok(fin > debut, `${depart} ne se ferme pas`)
  return brut
    .slice(debut, fin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

const pose = gestionnaire("app.put('/live/sessions/:id/ressources'")
const lecture = gestionnaire("app.get('/live/sessions/:id/ressources'")

describe('POSER DES RESSOURCES SUR UNE SEANCE', () => {
  it('LA SEANCE DOIT ETRE LA MIENNE', () => {
    /*
     * Sans ce controle, un identifiant devine poserait des ressources sur le
     * cours d'un autre — et elles seraient lues par ses eleves.
     */
    assert.match(pose, /seanceDe\(sessionId, teacherId\)/)
    assert.match(pose, /Seance introuvable/)
  })

  it('ET LES RESSOURCES AUSSI', () => {
    /*
     * Le controle qui compte, et le moins evident.
     *
     * La politique RLS laisse un inscrit lire ce qui est pose sur sa seance.
     * Poser la ressource d'un autre professeur la rendrait donc lisible a mes
     * inscrits, qui ne l'ont pas payee — et son auteur ne le saurait pas.
     *
     * Rien ne leverait : la pose reussit, la lecture reussit, le contenu
     * d'un autre circule.
     */
    assert.match(
      pose,
      /owner_teacher_id['"]?,\s*teacherId/,
      'la route ne verifie pas a qui sont les ressources posees : celles '
        + 'd’un autre professeur deviendraient lisibles a mes inscrits',
    )
    assert.match(pose, /etrangeres/)
    assert.match(pose, /403/)
  })

  it('un doublon est refuse, pas deduplique en silence', () => {
    /*
     * La contrainte `unique (session_id, item_id)` les refuserait de toute
     * facon, mais avec un message de base de donnees. Et les dedupliquer
     * silencieusement rendrait une liste plus courte que celle envoyee : le
     * client afficherait la sienne, le serveur garderait l'autre.
     */
    assert.match(pose, /new Set\(ids\)\.size !== ids\.length/)
  })

  it('L’ORDRE EST CELUI DU TABLEAU, PAS UN COMPTEUR', () => {
    /*
     * `position: rang` — le rang du tableau envoye. Un compteur separe
     * laisserait des trous, qui se mettent a compter le jour ou quelqu'un
     * trie dessus.
     */
    assert.match(pose, /position: rang/)
  })

  it('et une liste vide detache tout', () => {
    // C'est le seul geste pour cela : il n'y a pas de route « detacher ».
    assert.match(pose, /ids\.length > 0/)
    assert.match(pose, /\.delete\(\)\.eq\('session_id', sessionId\)/)
  })
})

describe('LIRE LES RESSOURCES D’UNE SEANCE', () => {
  it('le professeur, et les inscrits confirmes', () => {
    /*
     * Le meme controle que la rediffusion, et pour la meme raison : ce qui
     * est pose sur une seance appartient a ceux qui l'ont payee.
     *
     * `CONFIRMED` et non n'importe quel statut : une place `PENDING` est une
     * place tenue dix minutes, pas une place payee.
     */
    assert.match(lecture, /teacherIdOf\(userId\)/)
    assert.match(lecture, /session_enrolments/)
    assert.match(lecture, /'CONFIRMED'/)
    assert.match(lecture, /403/)
  })

  it('ET LA COLONNE EST `student_id`, PAS `parent_id`', () => {
    /*
     * Le piege du renommage. `parents` est devenue `students`, et
     * `session_enrolments.parent_id` est devenue `student_id` — mais
     * `my_parent_id()` survit en alias, ce qui rend un predicat fautif
     * d'apparence juste.
     *
     * Ici l'erreur serait rendue par PostgREST a l'appel, pas au
     * deploiement : l'ecran afficherait « cette seance n'est pas
     * accessible » a un eleve qui a paye.
     */
    assert.match(lecture, /student_id/)
    assert.ok(
      !/parent_id/.test(lecture),
      'la route nomme `parent_id` : la colonne a ete renommee en `student_id`',
    )
  })

  it('les ressources arrivent triees', () => {
    // L'ordre est ce qu'A4 demande. Non trie, le client afficherait l'ordre
    // d'insertion, qui est celui du hasard apres une modification.
    assert.match(lecture, /\.order\('position', \{ ascending: true \}\)/)
  })

  it('et une ressource dont l’element a disparu est sautee, pas levee', () => {
    /*
     * La cascade de `0070` l'empeche, mais la nier par un `as` ferait tomber
     * sur `item.id`. Une liste a laquelle il manque une ligne se voit ; un
     * ecran qui leve ne s'affiche pas.
     */
    assert.match(lecture, /flatMap/)
    assert.match(lecture, /if \(!item\) return \[\]/)
  })
})
