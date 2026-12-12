import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { visibleSteps } from './spec'
import type { Answers, FlowSpec, Step } from './spec'

/**
 * Le parcours allégé du 28/10 — fournée C.
 *
 * --- Pourquoi lire les fichiers servis, et non les maîtres --------------
 *
 * Les quatre parcours vivent dans `shared/onboarding/`, et
 * `shared/onboarding/sync.mjs` les recopie vers `public/data/`. C'est la
 * copie servie que le navigateur charge.
 *
 * Cette épreuve lit donc **la copie**, délibérément. Corriger le maître sans
 * relancer la synchronisation est l'erreur exacte que ce dépôt a déjà payée :
 * on modifie, on recharge, rien ne change, et l'on cherche dans React. Lire
 * le maître ici rendrait l'épreuve verte sur un site inchangé.
 */
const parcours = (nom: string): FlowSpec =>
  JSON.parse(
    readFileSync(`public/data/${nom}_onboarding.json`, 'utf-8'),
  ) as FlowSpec

const etapesDe = (flow: FlowSpec): string[] =>
  flow.sections.flatMap((s) => s.steps.map((e: Step) => e.id))

const TOUS = ['teacher', 'student', 'institution'] as const

describe('la page de paiement a quitté l’inscription', () => {
  it('LES QUATRE PARCOURS N’ONT PLUS D’ÉTAPE `plan_select`', () => {
    /*
     * C'était la **dernière** page des quatre, donc la dernière chose qu'on
     * voyait avant d'entrer : un choix de formule à 50 000 ou 200 000 GNF,
     * sur un compte qui n'a encore rien essayé.
     *
     * Rien n'était encaissé — `pending_plan` est documentée « formule choisie
     * et pas encore payée », et les droits viennent de `plan`, qu'aucun code
     * n'écrit. L'écran demandait donc une décision qu'il ne pouvait pas
     * honorer.
     */
    for (const nom of TOUS) {
      const flow = parcours(nom)
      const types = flow.sections.flatMap((s) =>
        s.steps.map((e: Step) => e.type),
      )

      expect(etapesDe(flow), nom).not.toContain('subscription')
      expect(types, nom).not.toContain('plan_select')
    }
  })

  it('et aucun parcours ne se retrouve vide ou sans fin', () => {
    // Un garde-fou sur le garde : retirer la dernière étape d'une section
    // laisserait un titre qui ne mène nulle part, et `sync.mjs` refuse un
    // parcours sans étape. Ici on vérifie ce que le navigateur reçoit.
    for (const nom of TOUS) {
      const flow = parcours(nom)
      expect(etapesDe(flow).length, nom).toBeGreaterThan(5)
      for (const section of flow.sections) {
        expect(section.steps.length, `${nom} : section vide`).toBeGreaterThan(0)
      }
    }
  })
})

describe('le professeur du primaire ne choisit pas de matières', () => {
  /** Les étapes réellement vues, pour un jeu de réponses. */
  const vues = (reponses: Answers): string[] =>
    visibleSteps(parcours('teacher'), reponses).map((e: Step) => e.id)

  it('UN PROFESSEUR DU PRIMAIRE SEUL NE VOIT PAS L’ÉTAPE', () => {
    // Il enseigne tout : lui faire cocher des matières, c'est lui demander
    // de décrire une liste fermée là où la réponse est « toutes ».
    expect(vues({ cycles: ['PRIMAIRE'] })).not.toContain('subjects')
  })

  it('mais le collège, le lycée et le supérieur la voient', () => {
    for (const cycle of ['COLLEGE', 'LYCEE', 'SUPERIEUR']) {
      expect(vues({ cycles: [cycle] }), cycle).toContain('subjects')
    }
  })

  it('ET LE PRIMAIRE **AVEC** UN AUTRE CYCLE LA VOIT AUSSI', () => {
    /*
     * **Le cas qui décide de la forme de la condition.**
     *
     * Un professeur qui fait primaire *et* collège enseigne bien des
     * matières — au collège. Une condition écrite « cacher si primaire est
     * coché » le priverait de les déclarer, et il serait introuvable dans
     * toute recherche par matière. Sans message, et sans rien à l'écran qui
     * le signale.
     *
     * La condition est donc « montrer si au moins un cycle autre que le
     * primaire est coché », ce que `showIf` sait déjà exprimer : aucun
     * opérateur n'a été ajouté.
     */
    expect(vues({ cycles: ['PRIMAIRE', 'COLLEGE'] })).toContain('subjects')
  })

  it('et sans réponse à `cycles`, l’étape reste cachée', () => {
    // `visibleSteps` cache une étape dont la condition porte sur une réponse
    // absente. C'est le bon sens ici : on n'a pas encore choisi de cycle, on
    // n'est donc pas encore arrivé à cette étape.
    expect(vues({})).not.toContain('subjects')
  })
})

describe('l’étape « jours de direct » a quitté le parcours', () => {
  it('elle n’est plus là', () => {
    expect(etapesDe(parcours('teacher'))).not.toContain('live_days')
  })

  it('⚠ ET PLUS RIEN N’ÉCRIT `live_days` : LA PERTE EST ICI', () => {
    /*
     * **Cette épreuve documente une perte, elle ne la corrige pas.**
     *
     * `signup_completion.dart` était le **seul** écrivain de `live_days` et
     * de `live_sessions_per_week` — l'éditeur de profil ne les propose pas.
     * Un professeur inscrit après le 28/10 n'a donc aucun moyen de les
     * renseigner, et la phrase « ses directs » de sa fiche publique
     * (`teacher_public_profile_screen.dart`) reste vide pour toujours.
     *
     * Rien ne casse : la fiche n'affiche rien quand il n'y a rien à dire,
     * parce que l'étape était déjà facultative. C'est exactement ce qui rend
     * la perte difficile à voir, et c'est pourquoi elle est écrite ici.
     *
     * Ce qui la compense en partie : depuis la fournée E, un professeur pose
     * des **séances datées** dans « Direct ». Une séance programmée est un
     * fait ; « je suis en direct le lundi » était une déclaration.
     *
     * Si l'étape revient un jour, elle revient dans le parcours **et** dans
     * l'éditeur de profil — sans quoi on la reperdra au prochain allègement.
     */
    const flow = parcours('teacher')
    expect(etapesDe(flow)).not.toContain('live_days')

    const champs = flow.sections.flatMap((s) =>
      s.steps.flatMap((e: Step) => (e.fields ?? []).map((f) => f.id)),
    )
    expect(champs).not.toContain('live_days')
    expect(champs).not.toContain('live_sessions_per_week')
  })
})
