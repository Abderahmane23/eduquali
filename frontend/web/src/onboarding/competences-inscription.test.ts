import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  etapesEssentielles,
  etapesInscription,
  etapesProfil,
  type FlowSpec,
} from './spec'

/**
 * Le site écrit les compétences déclarées par un professeur.
 *
 * --- Le défaut que cette épreuve garde ---------------------------------
 *
 * Le parcours demandait les matières et les classes, et **le site les
 * jetait**. `register` créait la ligne `teachers` et n'écrivait ni
 * `teacher_subjects` ni `teacher_levels` ; le téléphone, lui, le faisait
 * depuis le 04/10 dans `attachTeacherProfile`.
 *
 * Même questionnaire, deux résultats selon la porte d'entrée.
 *
 * --- Pourquoi personne ne l'avait vu -----------------------------------
 *
 * Parce que rien ne cassait. Un professeur inscrit sur le site s'affichait
 * **sans aucune matière** dans la liste des familles, son onglet d'offres
 * restait vide — `offersInSubjects` rend une liste vide sans matière — et
 * aucune recherche par matière ne le trouvait.
 *
 * Trois pannes, aucune erreur, aucun message. Il était inscrit, visible, et
 * introuvable. Et il pouvait les redéclarer dans `/profil/compétences`, ce
 * qui rendait le défaut rattrapable — donc invisible.
 *
 * --- Ce qui a bougé le 08/12, et ce qui n'a pas bougé ------------------
 *
 * L'inscription s'arrête à trois informations : nom, prénom, numéro. Les
 * matières ne sont donc plus posées à l'inscription, et l'écriture a quitté
 * `SignupRoute.onDone` pour `onboarding/profil.ts`.
 *
 * Cette épreuve **suit le code** au lieu de disparaître avec lui. Sa raison
 * n'a pas changé d'un mot : si les matières ne sont écrites nulle part, le
 * professeur est inscrit, visible et introuvable — et personne ne le voit.
 *
 * Elle gagne même une exigence. Les matières étant repoussées, il faut
 * qu'elles soient **encore demandées quelque part** : la première épreuve
 * d'en bas vérifie que l'écran de complétion les porte. Sans elle, couper
 * l'inscription suffirait à reproduire le défaut du 28/10 — par omission
 * cette fois, ce qui est encore plus silencieux.
 */
const source = (chemin: string) =>
  readFileSync(chemin, 'utf-8')
    /*
     * Sans ce nettoyage, deux de ces épreuves seraient vertes en lisant leur
     * propre justification : le commentaire au-dessus de l'appel cite
     * `teacher_subjects`, `offersInSubjects` et `/profil/compétences`.
     *
     * Cinquième fois dans ce dépôt qu'un garde lit de la prose.
     */
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '')

const profil = source('src/onboarding/profil.ts')

/**
 * Un parcours, lu sur le disque.
 *
 * `loadFlow` passe par `fetch`, qui n'existe pas ici. On lit la copie
 * generee par `sync.mjs`, comme `spec.test.ts` — et c’est exactement
 * celle que le navigateur recevra.
 */
const lireParcours = (nom: string): FlowSpec =>
  JSON.parse(
    readFileSync(`public/data/${nom}_onboarding.json`, 'utf-8'),
  ) as FlowSpec

/** Le corps de `enregistrerLeProfil`, et lui seul. */
const ecriture = (() => {
  const debut = profil.indexOf('export async function enregistrerLeProfil')
  expect(debut, 'enregistrerLeProfil a disparu').toBeGreaterThan(-1)
  return profil.slice(debut)
})()

describe('les matières déclarées arrivent au serveur', () => {
  it('LE SITE APPELLE `competences.declarer`', () => {
    expect(
      ecriture,
      'les matières du parcours sont de nouveau jetées : le professeur sera '
        + 'inscrit, visible, et introuvable par matière',
    ).toMatch(/competences\.declarer\(/)
  })

  it('et il n’appelle que pour un professeur', () => {
    // Une famille n'a pas de compétences : l'appel échouerait en 403, et un
    // échec silencieux à chaque inscription masquerait les vrais.
    expect(ecriture).toMatch(/role === 'TEACHER'/)
  })

  it('chaque matière reçoit les classes déclarées', () => {
    /*
     * Le parcours pose deux listes à plat et ne demande pas « quelles
     * classes pour quelle matière ». Le produit croisé est ce que fait déjà
     * le téléphone ; un professeur qui veut distinguer le fait ensuite dans
     * `/profil/compétences`, qui existe pour cela.
     */
    expect(ecriture).toMatch(/subject_ids/)
    expect(ecriture).toMatch(/level_ids/)
    expect(ecriture).toMatch(/levelIds:/)
  })

  it('UN ÉCHEC N’EMPÊCHE PAS D’AVANCER', () => {
    /*
     * **Le sens du défaut compte plus que l'appel lui-même.**
     *
     * Au 28/10 le compte venait d'être créé, et laisser l'erreur remonter
     * affichait « l'inscription a échoué » alors qu'elle avait réussi — on
     * recommençait, pour se heurter à « ce numéro a déjà un compte ».
     *
     * Depuis le 08/12 le compte existe déjà quand cet appel part, donc le
     * coût a changé : une erreur bloquerait quelqu'un sur un écran de
     * complétion facultatif. Moins grave, aussi inutile. L'état de repli
     * reste exactement celui d'avant : le professeur déclare ses matières
     * depuis son dossier.
     */
    const appel = ecriture.slice(ecriture.indexOf('competences.declarer'))
    expect(
      appel,
      'une erreur de cet appel bloquerait un écran facultatif',
    ).toMatch(/catch/)
  })

  it('et rien ne part quand le serveur est absent', () => {
    // `serveurDisponible` est faux quand le site tourne sans l'API : l'appel
    // lèverait à chaque fois, pour rien.
    expect(ecriture).toMatch(/serveurDisponible/)
  })
})

describe('ce qui a été repoussé est encore demandé', () => {
  /*
   * L'épreuve que le 08/12 rend nécessaire.
   *
   * Couper l'inscription à trois informations déplace les questions ; il
   * reste à vérifier qu'elles sont **posées quelque part**. Sans cela,
   * `enregistrerLeProfil` serait appelé avec des réponses vides, et le
   * professeur retrouverait l'état du 28/10 : inscrit, visible, introuvable.
   *
   * Par omission, cette fois — et une omission ne lève rien du tout.
   */
  it('L’INSCRIPTION NE DEMANDE QUE TROIS INFORMATIONS', () => {
    for (const nom of ['teacher', 'institution', 'student'] as const) {
      const spec = lireParcours(nom)
      const champs = etapesInscription(spec)
        .flatMap((e) => e.fields ?? [])
        .map((f) => f.id)

      // Le mot de passe n'est pas une information sur la personne : c'est de
      // quoi revenir. Les trois autres sont le nom, le prénom et le numéro —
      // ou, pour une école, son nom, son type et son responsable.
      const infos = champs.filter((id) => id !== 'password')
      expect(
        infos.length,
        `${nom} demande ${infos.length} informations : ${infos.join(', ')}`,
      ).toBeLessThanOrEqual(4)

      expect(champs, `${nom} ne demande pas de numéro`).toContain('phone')
      expect(champs, `${nom} n’ouvre pas de mot de passe`).toContain('password')
    }
  })

  it('LES MATIÈRES SONT ESSENTIELLES, PAS REPOUSSABLES', () => {
    /*
     * Celle-ci est le pendant de la première : `enregistrerLeProfil` lit
     * `subject_ids` et `level_ids`, et il faut que le parcours de complétion
     * les pose. Les deux bouts du même fil.
     *
     * --- Pourquoi `essentiel` et pas « n'importe où » (08/12) ---------
     *
     * Le propriétaire a tranché : ce qui décide du premier écran est posé
     * juste après la création du compte, et non dans la complétion
     * facultative. Les matières sont le cas qui a motivé ce choix — un
     * professeur sans matières obtient une liste d'offres vide et n'est
     * trouvé par aucune recherche.
     *
     * Accepter « demandées quelque part » laisserait les repousser au
     * profil, et on retrouverait le professeur introuvable avec un test
     * vert. Le test exige donc la bonne moitié.
     *
     * Les classes avec : les matières sont filtrées par elles
     * (`optionsFilter.field = level_ids`), donc une liste de matières sans
     * classes choisies est vide. Ce n'est pas une préférence, c'est la
     * cascade du référentiel.
     */
    const spec = lireParcours('teacher')
    const essentiels = etapesEssentielles(spec).map((e) => e.id)

    expect(
      essentiels,
      'les matières ne sont plus demandées avant le premier écran : le '
        + 'professeur arrivera sur une liste d’offres vide',
    ).toContain('subjects')
    expect(
      essentiels,
      'les classes manquent : la liste des matières sera vide, elles sont '
        + 'filtrées par les classes choisies',
    ).toContain('levels')

    // Et elles ne sont pas AUSSI dans la complétion : une question posée
    // deux fois se répond une fois, et la seconde écrase la première.
    const repoussees = etapesProfil(spec).map((e) => e.id)
    expect(repoussees.filter((id) => essentiels.includes(id))).toEqual([])
  })

  it('et un élève déclare sa classe avant son premier écran', () => {
    /*
     * Le trou trouvé le 08/12 : le site n'avait **aucun** écran où un élève
     * déclare sa classe après l'inscription — `EleveProfile` n'en porte pas
     * de section, et la session ne transporte pas `levelId`.
     *
     * C'est la raison pour laquelle la complétion réutilise le moteur du
     * parcours au lieu d'un écran par rôle : un écran par rôle, c'est un
     * écran qu'on oublie d'écrire.
     *
     * Sa classe est `essentiel` et non repoussable : sans elle le catalogue
     * n'est pas filtré — il voit tout, mal trié. Moins grave que le
     * professeur introuvable, assez pour être posé tout de suite.
     */
    const spec = lireParcours('student')
    const essentiels = etapesEssentielles(spec).map((e) => e.id)
    expect(
      essentiels.join(' '),
      'un élève arrive sur un catalogue non filtré',
    ).toMatch(/level/)
  })

  it('une école ne se voit imposer aucune question', () => {
    /*
     * Zéro, et c'est un choix et non un oubli. Son type a un défaut côté
     * serveur (`type: entree.institutionType ?? 'SCHOOL'`) et son premier
     * écran ne dépend d'aucune réponse. Lui imposer une question ajouterait
     * une friction pour un problème qu'elle n'a pas.
     */
    expect(etapesEssentielles(lireParcours('institution'))).toEqual([])
  })
})
