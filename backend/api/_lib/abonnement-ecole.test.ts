import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import formules from '../../../shared/formules/formules.json' with { type: 'json' }
import { ECOLE_PERIODES, TARIF_ECOLE_PAR_ELEVE } from './formules.ts'

/**
 * L'abonnement d'une ecole : au mois ou a l'annee, au prorata.
 *
 * --- Ce que `0060` remplace -------------------------------------------
 *
 * `0059` facturait par mois CALENDAIRE. Les decisions du 30/10 la rendent
 * fausse sur trois points : le mois fait trente jours **a partir du
 * paiement**, un eleve ajoute ne paie que **les jours restants**, et il
 * existe une formule annuelle a 5 % de remise.
 *
 * Aucun des trois ne se rattrape avec une colonne `'YYYY-MM'` — il faut une
 * fenetre.
 */

const migration = readFileSync(
  new URL('../../supabase/migrations/0060_abonnement_des_ecoles.sql', import.meta.url),
  'utf-8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*--.*$/gm, '')

const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

const gestionnaire = (depart: string) => {
  const debut = brut.indexOf(depart)
  assert.ok(debut > 0, `${depart} a disparu`)
  return brut
    .slice(debut, brut.indexOf('\napp.', debut + 1))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

const ecole = (formules as Record<string, any>).ecole

describe('les deux formules, et la remise', () => {
  it('LE MOIS FAIT TRENTE JOURS, PAS UN MOIS CALENDAIRE', () => {
    /*
     * La duree court a partir du paiement : payer le 20 donne acces jusqu'au
     * 19. Un mois calendaire obligerait a decider ce que vaut une
     * souscription le 28 — et c'est la question que le prorata rend
     * inutile.
     */
    assert.equal(ECOLE_PERIODES.MOIS.jours, 30)
    assert.equal(ecole.periodes.mois.jours, 30)
  })

  it('et l’annee porte 5 % de remise', () => {
    assert.equal(ECOLE_PERIODES.ANNEE.remise, 0.05)
    assert.equal(ecole.periodes.annee.remise, 0.05)
    assert.equal(ECOLE_PERIODES.ANNEE.jours, 365)
  })

  it('L’ANNEE REVIENT A 171 000 GNF PAR ELEVE', () => {
    /*
     * 15 000 x 12 x 0,95. Le calcul est ecrit ici parce que c'est le chiffre
     * qu'une ecole verifiera a la main — et celui qu'elle contestera si
     * l'ecran et la facture n'en disent pas le meme.
     */
    const annuel = Math.ceil(
      TARIF_ECOLE_PAR_ELEVE
        * ECOLE_PERIODES.ANNEE.mois
        * (1 - ECOLE_PERIODES.ANNEE.remise),
    )
    assert.equal(annuel, 171000)

    // Et sans remise, ce serait 180 000 : la remise vaut bien 9 000.
    assert.equal(TARIF_ECOLE_PAR_ELEVE * 12 - annuel, 9000)
  })

  it('et le serveur ne calcule pas le prix deux fois', () => {
    /*
     * Le montant est calcule **par la base**. Un prix calcule cote appelant
     * est un prix qu'on peut choisir — et ici l'appelant est un client.
     */
    const route = gestionnaire("app.post('/institution/abonnement'")
    assert.match(route, /rpc\('souscrire_ecole'/)
    assert.ok(
      !/montant.*=.*\*/.test(route),
      'la route calcule un montant : il doit venir de la base',
    )
  })
})

describe('le prorata', () => {
  const fonction = migration.slice(
    migration.indexOf('create or replace function facturer_ecole'),
    migration.indexOf('revoke all on function facturer_ecole'),
  )

  it('UN ELEVE AJOUTE NE PAIE QUE LES JOURS RESTANTS', () => {
    /*
     * **La decision du 30/10.** Sans prorata, un eleve ajoute l'avant-veille
     * de l'echeance couterait un mois entier — et une ecole qui s'en
     * apercoit attend le mois suivant pour inscrire, ce qui est exactement
     * le comportement qu'on ne veut pas provoquer.
     */
    assert.match(fonction, /v_restants/)
    assert.match(fonction, /v_restants::numeric \/ v_total/)
  })

  it('et l’arrondi va vers le HAUT', () => {
    /*
     * Vers le bas, un eleve ajoute le dernier jour serait gratuit — et le
     * cas zero demanderait un traitement a part. Vers le haut, il coute
     * quelques francs, ce qui est juste.
     */
    assert.match(fonction, /ceil\(/)
    assert.equal(ecole.prorata.arrondi, 'SUPERIEUR')
  })

  it('LES JOURS SONT ECRITS SUR LA FACTURE', () => {
    /*
     * Sans `jours_factures` et `jours_periode`, une ligne de 3 500 GNF ne
     * s'explique pas. Une ecole qui demande pourquoi n'obtiendrait aucune
     * reponse verifiable — et une facture qu'on ne peut pas justifier est
     * une facture qu'on conteste.
     */
    assert.match(migration, /add column if not exists jours_factures/)
    assert.match(migration, /add column if not exists jours_periode/)
    assert.match(fonction, /jours_factures, jours_periode/)
  })

  it('et sans abonnement en cours, rien n’est facture', () => {
    /*
     * L'ecole n'a pas acces au service : les eleves qu'elle ajouterait
     * seront comptes a sa prochaine souscription. Facturer sur une fenetre
     * fermee emettrait une ligne que personne n'a demandee.
     */
    assert.match(fonction, /finit_le > now\(\)/)
    assert.match(fonction, /if v_abo\.id is null then\s*\n\s*return null;/)
  })

  it('et la difference se compte SUR LA FENETRE, pas sur le mois', () => {
    // `subscription_id` et non `periode` : une fenetre de trente jours a
    // cheval sur deux mois n'a pas de mois.
    assert.match(fonction, /where subscription_id = v_abo\.id/)
  })
})

describe('l’acces se ferme a l’echeance', () => {
  it('UNE SEULE FONCTION DIT SI L’ECOLE EST ABONNEE', () => {
    /*
     * Chaque route qui redeciderait ce que « abonne » veut dire finirait par
     * se tromper sur un cas — et le cas qui se trompe est toujours celui qui
     * laisse passer.
     */
    assert.match(migration, /create or replace function ecole_a_acces/)
    assert.match(migration, /finit_le > now\(\)/)
  })

  it('LA PORTE EST SUR LES ECRITURES, PAS SUR LES LECTURES', () => {
    /*
     * **La distinction qui decide si l'echeance fait payer ou fait fuir.**
     *
     * Une ecole dont l'abonnement est echu doit pouvoir **voir** ses classes
     * et ses eleves : c'est ce qui la convainc de renouveler. Fermer la
     * lecture lui montrerait un ecran vide, qui ressemble a des donnees
     * perdues — et on ne renouvelle pas un produit qui a perdu son travail.
     */
    for (const route of [
      "app.post('/institution/classes'",
      "app.post('/institution/classes/:id/eleves'",
      "app.post('/institution/teachers/inviter'",
    ]) {
      assert.match(
        gestionnaire(route),
        /ecoleAbonnee\(institutionId\)/,
        `${route} n’est plus fermee a l’echeance`,
      )
    }

    for (const lecture of [
      "app.get('/institution/classes'",
      "app.get('/institution/facturation'",
    ]) {
      assert.ok(
        !gestionnaire(lecture).includes('ecoleAbonnee'),
        `${lecture} est fermee a l’echeance : l’ecole croira avoir perdu `
          + 'ses classes',
      )
    }
  })

  it('et le refus dit que rien n’est perdu', () => {
    /*
     * « Abonnement echu » seul laisse craindre le pire. La phrase dit
     * explicitement que les classes et les eleves sont conserves — c'est la
     * seule information qui compte a cet instant.
     */
    assert.match(brut, /Vos classes '\s*\+\s*'et vos élèves sont conservés/)
    assert.match(brut, /402/)
  })

  it('et une panne de la porte ne laisse plus passer', () => {
    /*
     * Revue de securite du 29/12 : la regle d'avant (laisser passer) ouvrait
     * la porte a une ecole echue, qui creait des classes et envoyait des SMS.
     * Une panne de cette fonction veut dire que la base ne repond pas :
     * l'ecriture qui suit echouerait de toute facon, et le client lit
     * « reessayez dans un instant », pas « abonnement expire ».
     */
    const aide = brut.slice(
      brut.indexOf('async function ecoleAbonnee'),
      brut.indexOf('const REFUS_ABONNEMENT'),
    )
    assert.match(aide, /console\.error/)
    assert.match(aide, /throw new Error/)
    assert.doesNotMatch(aide, /return true/)
  })
})

describe('un club de revision est une ecole', () => {
  it('MEME TARIF, MEME MODELE', () => {
    /*
     * Decision du 30/10. Il se distingue par `institutions.type`, pas par un
     * modele a part : deux modeles pour la meme chose finiraient par
     * diverger sur la facturation, qui est ce qu'on ne peut pas se
     * permettre de voir diverger.
     *
     * Rien a ajouter en base — `institutions.type` n'a pas de contrainte,
     * c'est une valeur parmi d'autres.
     */
    assert.match(ecole._lire, /CLUB DE REVISION/)

    /*
     * Ce qu'on interdit est un **modele** a part, pas le mot.
     *
     * La premiere version de ce controle refusait la chaine
     * `REVISION_CLUB` ou qu'elle soit — et elle a accuse la migration des
     * qu'on a documente le type dans `comment on column`. Nommer la chose
     * est exactement ce qu'il faut faire ; lui batir une table ne l'est
     * pas.
     */
    for (const forme of [
      /create table[^;]*revision/i,
      /create or replace function[^(]*revision/i,
      /add column[^;]*revision/i,
    ]) {
      assert.ok(
        !forme.test(migration),
        `un modele a part a ete cree pour les clubs de revision : ${forme}`,
      )
    }
  })
})

/**
 * L'ecran d'abonnement, et le seul endroit ou un montant se calcule.
 *
 * --- Ce qui manquait jusqu'au 30/10 -----------------------------------
 *
 * `GET` et `POST /institution/abonnement` existaient, avec `souscrire_ecole`,
 * le prorata et la remise annuelle. **Aucun client ne les appelait.**
 *
 * Et les ecritures de classe passent une porte d'abonnement : sans fenetre
 * ouverte, `POST /institution/classes` rend `402`. Une ecole pouvait donc
 * saisir ses professeurs, etre refusee a la premiere classe, et n'avoir
 * **aucun ecran pour payer**. Le message de refus existait ; la suite, non.
 */
describe('l’ecole a un ecran pour payer', () => {
  const ecran = readFileSync(
    new URL('../../../frontend/web/src/screens/Configuration.tsx', import.meta.url),
    'utf-8',
  )
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')

  it('LES DEUX FORMULES SONT OFFERTES', () => {
    assert.match(ecran, /souscrire\('MOIS'\)/)
    assert.match(ecran, /souscrire\('ANNEE'\)/)
  })

  it('ET AUCUN MONTANT N’EST CALCULE DANS LE NAVIGATEUR', () => {
    /*
     * Les deux montants viennent du serveur, meme pour l'affichage.
     *
     * Un prix calcule dans le navigateur est un prix qu'on peut choisir — et
     * `souscrire_ecole` recalculerait le sien de toute facon. Deux calculs
     * pour un montant finissent par en donner deux, et c'est celui affiche
     * qui aurait l'air juste.
     *
     * Seule exception, et elle ne calcule pas un prix : l'economie annoncee
     * (`mois * 12 - annee`) est une soustraction de deux montants que le
     * serveur a deja rendus.
     */
    assert.match(ecran, /a\.mois\.montantGnf/)
    assert.match(ecran, /a\.annee\.montantGnf/)
    assert.ok(
      !/prixParEleveGnf \* /.test(ecran),
      'l’ecran multiplie le prix par eleve : c’est au serveur de le faire, '
        + 'et il le refera — deux calculs finissent par donner deux montants',
    )
  })

  it('et la remise est dite en pourcentage ET en argent', () => {
    // Un pourcentage ne se compare pas ; un montant si. « 5 % » ne decide
    // personne, « 900 000 GNF economises » si.
    assert.match(ecran, /remise \* 100/)
    assert.match(ecran, /économisés/)
  })

  it('ce qui est bloque sans abonnement est dit AVANT la saisie', () => {
    /*
     * Sinon on saisit trente eleves pour s'entendre refuser a la fin. Et
     * c'est aussi la seule raison honnete de payer : on dit ce qu'on achete.
     */
    assert.match(ecran, /création de classes et l’ajout d’élèves sont/)
  })

  it('et il est dit que rien n’est preleve ici', () => {
    /*
     * `souscrire_ecole` ouvre la fenetre et **emet la facture**. Le reglement
     * se fait a part. Laisser croire a un paiement immediat serait une
     * promesse qu'aucun code ne tient — le genre de malentendu qui se
     * decouvre a la relance.
     */
    assert.match(ecran, /rien n’est prélevé ici/)
  })
})

/**
 * L'essai vaut aussi pour une ecole (14/12).
 *
 * `ecole_a_acces()` ne lisait que `finit_le > now()`. Une ecole qui vient de
 * s'inscrire n'a aucune ligne d'abonnement : la porte se fermait **au jour
 * 1**, et sa premiere classe recevait un 402 parlant d'une echeance sur un
 * compte ne le matin meme.
 */
describe('une ecole a ses soixante jours, comme tout le monde', () => {
  const dossier = new URL('../../supabase/migrations/', import.meta.url)
  const essai = readFileSync(
    new URL('0077_lessai_vaut_aussi_pour_une_ecole.sql', dossier),
    'utf-8',
  )
  // Sans les commentaires : ils racontent l'ancienne porte, mot pour mot.
  const regles = essai.replace(/--[^\n]*/g, '')

  it('LA PORTE CONNAIT L’ESSAI', () => {
    const corps = regles.slice(
      regles.indexOf('create or replace function ecole_a_acces'),
    )
    // L'abonnement en cours ouvre toujours...
    assert.match(corps, /finit_le > now\(\)/)
    // ... et le compte du gestionnaire aussi, tant qu'il est jeune.
    assert.match(corps, /join profiles p on p\.id = i\.owner_id/)
    assert.match(corps, /p\.created_at > now\(\) - interval '\d+ days'/)
  })

  it('ET SA DUREE EST CELLE DE `JOURS_ESSAI`', async () => {
    /*
     * La base ne lit pas `formules.ts` : le nombre y est recopie. Changer
     * l'un sans l'autre donnerait deux durees d'essai selon qu'on est une
     * ecole ou non — exactement le defaut que cette migration corrige.
     */
    const { JOURS_ESSAI } = await import('./formules.ts')
    const jours = /interval '(\d+) days'/.exec(regles)?.[1]
    assert.equal(Number(jours), JOURS_ESSAI)
  })

  it('c’est le compte du gestionnaire qui compte, pas la fiche', () => {
    // La meme horloge que pour un compte individuel : elle ne se remet pas a
    // zero si le gestionnaire recree sa fiche d'etablissement.
    assert.doesNotMatch(regles, /i\.created_at > now\(\)/)
  })

  it('et le refus ne parle pas d’echeance a qui n’a jamais souscrit', () => {
    const routes = readFileSync(
      new URL('../[[...route]].ts', import.meta.url),
      'utf-8',
    )
    assert.match(routes, /REFUS_ESSAI_TERMINE/)
    assert.match(routes, /ecole_a_deja_souscrit/)
    // Les trois portes passent par la phrase choisie, plus aucune par la
    // constante seule.
    assert.equal(
      [...routes.matchAll(/c\.json\(REFUS_ABONNEMENT, 402\)/g)].length,
      0,
    )
    assert.equal(
      [...routes.matchAll(/c\.json\(await refusDeLEcole\(institutionId\), 402\)/g)]
        .length,
      // Quatre depuis le 14/12 : publier une offre est aussi une ecriture
      // d'ecole, et passe par la meme porte. Six depuis le 28/12 : modifier
      // une classe en fin d'annee, et accepter une demande d'inscription.
      6,
    )
  })
})
