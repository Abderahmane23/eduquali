import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Creer une classe, ses matieres et leurs groupes.
 *
 * --- Ce que ces epreuves gardent ---------------------------------------
 *
 * Trois choses, et la troisieme est une porte de derriere qu'il serait
 * facile de rouvrir sans s'en apercevoir :
 *
 *   1. seize ecritures, **une** transaction ;
 *   2. relancer apres une coupure ne duplique rien ;
 *   3. une ecole ne met dans sa classe que des professeurs qui ont accepte.
 */

const migration = readFileSync(
  new URL('../../supabase/migrations/0058_creer_une_classe.sql', import.meta.url),
  'utf-8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*--.*$/gm, '')

const route = (() => {
  const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  const debut = brut.indexOf("app.post('/institution/classes'")
  assert.ok(debut > 0, 'la route de creation a disparu')

  /*
   * Sans ses commentaires. Celui qui precede la route explique pourquoi les
   * professeurs sont verifies — un garde qui chercherait
   * `institution_teachers` dans la prose le trouverait toujours.
   *
   * Dixieme fois dans ce depot.
   */
  return brut
    .slice(debut, brut.indexOf("app.get('/institution/classes'", debut))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('une classe se cree entiere, ou pas du tout', () => {
  it('LES SEIZE ECRITURES TIENNENT DANS UNE FONCTION', () => {
    /*
     * **L'epreuve qui evite la panne la plus silencieuse de ce lot.**
     *
     * Une classe de sept matieres demande seize ecritures. En seize appels
     * PostgREST — qui n'a pas de transaction — une coupure laisse une
     * classe avec trois groupes sur sept.
     *
     * Et personne ne saurait lesquels manquent : le directeur voit sa
     * classe creee, les quatre professeurs ne voient rien apparaitre. Rien
     * ne leve, rien ne s'affiche.
     */
    assert.match(migration, /insert into institution_classes/)
    assert.match(migration, /insert into institution_class_subjects/)
    assert.match(migration, /insert into chat_groups/)

    // Et la route n'ecrit rien elle-meme : tout passe par la fonction.
    assert.match(route, /rpc\('creer_classe'/)
    assert.ok(
      !route.includes("from('institution_classes')"),
      'la route ecrit la classe en direct : l’atomicite de la fonction ne '
        + 'protege plus rien',
    )
    assert.ok(!route.includes("from('chat_groups')"))
  })

  it('et relancer ne duplique rien', () => {
    /*
     * Un directeur dont l'appel a coupe **reappuiera**. Sans `on conflict`,
     * il obtiendrait une seconde « Terminale A » — indistinguable de la
     * premiere a l'ecran, et portant la moitie des groupes.
     */
    assert.match(migration, /on conflict \(institution_id, name\) do update/)
    assert.match(migration, /on conflict \(kind, source_id\) do update/)
    assert.match(migration, /on conflict \(class_id, subject_id\) do update/)
  })

  it('les groupes de matiere pendent bien a celui de la classe', () => {
    // `parent_id` est ce qui fait l'arbre que l'ecran du telephone replie.
    // Sans lui, sept matieres s'affichent a plat, sans leur classe.
    assert.match(migration, /parent_id\)\s*\n\s*values \('MATIERE'/)
  })

  it('une matiere inconnue arrete tout', () => {
    /*
     * Et c'est le bon comportement ici, contrairement aux eleves : une
     * matiere inventee ferait un groupe sans nom lisible, et la classe
     * serait fausse des le depart. Mieux vaut ne rien creer.
     */
    assert.match(migration, /raise exception 'matiere inconnue/)
  })
})

describe('⚠ une ecole ne met pas qui elle veut dans sa classe', () => {
  it('LES PROFESSEURS DOIVENT AVOIR ACCEPTE', () => {
    /*
     * **La porte de derriere qu'il serait facile de laisser ouverte.**
     *
     * `est_membre_groupe` lit `institution_class_subjects` : y poser un
     * `teacherId` suffit a donner a cette personne l'acces au groupe de la
     * classe — sans jamais lui demander son avis.
     *
     * Sans ce controle, l'appropriation fermee le matin meme reviendrait
     * par la porte de derriere : l'ecole ne peut plus s'attribuer un
     * professeur par `/institution/teachers`, mais elle le mettrait dans
     * une classe et il se retrouverait dans ses groupes.
     *
     * On exige donc un lien `ACTIVE` — c'est-a-dire une invitation
     * acceptee.
     */
    assert.match(route, /from\('institution_teachers'\)/)
    assert.match(route, /\.eq\('status', 'ACTIVE'\)/)
    assert.match(route, /409/)
  })

  it('et le refus dit laquelle des deux raisons', () => {
    // « ne fait pas partie » et « n'a pas encore accepte » demandent deux
    // gestes differents : ajouter, ou attendre.
    assert.match(route, /n’a pas encore accepté/)
  })
})

describe('les eleves, par lot', () => {
  const eleves = migration.slice(migration.indexOf('function ajouter_eleves'))

  it('UNE LIGNE FAUTIVE N’ARRETE PAS L’IMPORT', () => {
    /*
     * Un directeur colle trente lignes, parfois cent. Tout annuler pour une
     * faute de frappe ligne 57 l'obligerait a tout recommencer — et c'est
     * ainsi qu'on finit par saisir les eleves un par un, ce que la page de
     * configuration existe pour eviter.
     *
     * Les lignes refusees sont rendues avec leur motif, pour qu'il corrige
     * celles-la seulement.
     */
    assert.match(eleves, /v_refuses := v_refuses \|\|/)
    assert.match(eleves, /continue;/)
    assert.match(eleves, /'refuses', v_refuses/)
  })

  it('mais une classe d’une autre ecole arrete tout', () => {
    /*
     * La fonction porte `security definer` : elle ne doit jamais croire son
     * appelant sur parole, meme si le Worker a deja verifie.
     */
    assert.match(eleves, /raise exception 'classe introuvable dans cette ecole'/)
    assert.match(eleves, /institution_id = p_institution/)
  })

  it('et le numero est range a la forme nationale', () => {
    /*
     * Neuf chiffres, sans indicatif — la forme imposee par
     * `profiles_phone_national` (0054). C'est par ce numero que l'eleve
     * sera reconnu le jour ou il ouvre un compte ; range autrement, il ne
     * le serait jamais.
     */
    assert.match(eleves, /regexp_replace\(coalesce\(v_eleve->>'numero', ''\), '/)
    assert.match(eleves, /left\(v_numero, 3\) = '224'/)
    assert.match(eleves, /v_numero !~ '\^\[0-9\]\{9\}\$'/)
  })

  it('un eleve qui a deja un compte entre tout de suite', () => {
    /*
     * `student_user_id` est ce que lit `est_membre_groupe`. Nul, l'eleve
     * figure dans la classe et ne voit aucun groupe — c'est le cas normal
     * d'un import de debut d'annee, et il se rattachera a l'inscription.
     */
    assert.match(eleves, /select id into v_compte from profiles where phone = v_numero/)
    assert.match(eleves, /case when v_compte is null then 'INVITED' else 'ACTIVE' end/)
  })
})
