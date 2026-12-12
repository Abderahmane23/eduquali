import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Facturer une ecole : 15 000 GNF par eleve, et la difference.
 *
 * --- La decision du 30/10 ----------------------------------------------
 *
 * Une ecole qui depasse le nombre d'eleves paye **n'est pas arretee**. On lui
 * facture la difference, au meme tarif.
 *
 * C'est le bon sens du refus. Arreter l'ajout obligerait un directeur, en
 * pleine rentree, a choisir entre payer d'abord et inscrire sa classe — et ce
 * qu'il ferait, c'est inscrire moins d'eleves. Le produit perdrait l'usage ET
 * l'argent.
 *
 * --- Ce que ces epreuves gardent ---------------------------------------
 *
 * Elles portent toutes sur de l'argent, donc sur la seule chose de ce produit
 * qu'un client contestera point par point :
 *
 *   1. appeler deux fois ne facture pas deux fois ;
 *   2. une facture emise ne se recalcule pas au prix d'aujourd'hui ;
 *   3. le du est la somme des lignes, jamais un solde.
 */

const migration = readFileSync(
  new URL('../../supabase/migrations/0059_facturer_les_ecoles.sql', import.meta.url),
  'utf-8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*--.*$/gm, '')

const fonction = migration.slice(
  migration.indexOf('create or replace function facturer_ecole'),
  migration.indexOf('$$;', migration.indexOf('facturer_ecole')),
)

const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/** Un gestionnaire, commentaires retires. */
const gestionnaire = (depart: string, arrivee: string) => {
  const debut = brut.indexOf(depart)
  assert.ok(debut > 0, `${depart} a disparu`)
  return brut
    .slice(debut, brut.indexOf(arrivee, debut + 1))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

describe('facturer deux fois ne facture pas deux fois', () => {
  it('ELLE N’EMET QUE LA DIFFERENCE', () => {
    /*
     * **L'epreuve qui compte, et elle porte sur de l'argent.**
     *
     * `facturer_ecole` est appelee a deux endroits : apres chaque import
     * d'eleves, et par le cron. Si elle emettait le total a chaque fois, une
     * ecole de cent eleves qui colle trois listes serait facturee trois
     * cents eleves — et elle aurait raison de le contester.
     *
     * Elle compare donc l'actuel a ce qui est **deja** facture pour la
     * periode, et n'emet que l'ecart.
     */
    assert.match(fonction, /v_diff := v_actuels - v_factures/)
    assert.match(fonction, /if v_diff <= 0 then\s*\n\s*return null;/)

    // Et ce qui est deja facture se lit sur la periode, pas en tout.
    assert.match(fonction, /and periode = p_periode/)
  })

  it('et un compte qui baisse n’emet pas de ligne negative', () => {
    /*
     * Un eleve retire en cours de mois ne rembourse pas : la periode est
     * due. Le mois suivant repart du nouveau compte, puisque `v_factures` y
     * vaudra zero.
     *
     * Une ligne negative serait un avoir, et un avoir se decide — ce n'est
     * pas au code de l'inventer.
     */
    assert.match(migration, /check \(eleves > 0\)/)
  })

  it('la route d’import n’echoue pas si la facturation echoue', () => {
    /*
     * Les eleves sont entres : c'est ce qui compte. Perdre l'import parce
     * qu'une ligne de facture n'est pas partie serait le pire des deux
     * echecs — et le cron rattrapera la ligne.
     */
    const imports = gestionnaire(
      "app.post('/institution/classes/:id/eleves'",
      '\napp.',
    )
    assert.match(imports, /erreurFacture/)

    /*
     * Le corps du `if`, et lui seul.
     *
     * La premiere version cherchait `if (erreurFacture)` suivi d'un
     * `return c.json` dans les deux cents caracteres — et elle attrapait le
     * retour NORMAL de la route, qui vient juste apres. Elle accusait donc
     * du code correct.
     *
     * Un motif qui porte sur « ce qui suit » au lieu de « ce qui est
     * dedans » finit toujours par lire le voisin.
     */
    const debutSi = imports.indexOf('if (erreurFacture)')
    assert.ok(debutSi > 0, 'l’echec de facturation n’est plus regarde')

    const corpsSi = imports.slice(debutSi, imports.indexOf('}', debutSi))
    assert.ok(
      !corpsSi.includes('return'),
      'un echec de facturation fait echouer l’import des eleves',
    )
  })
})

describe('une facture emise ne bouge plus', () => {
  it('LE TARIF EST RECOPIE A L’EMISSION', () => {
    /*
     * Sans `prix_unitaire`, relire une facture de l'an dernier la
     * recalculerait au prix d'aujourd'hui. Un client qui compare son relevé
     * a ce qu'il a paye verrait deux chiffres differents pour le meme mois,
     * et il aurait raison de ne plus faire confiance au reste.
     */
    assert.match(migration, /prix_unitaire\s+integer not null/)
    assert.match(fonction, /v_diff \* p_prix/)
  })

  it('et le montant est stocke, pas deduit a la lecture', () => {
    // Deux facons de calculer la meme somme finissent par differer.
    assert.match(migration, /montant_gnf\s+integer not null/)
  })
})

describe('le du est la somme des lignes', () => {
  it('IL N’Y A AUCUN SOLDE STOCKE', () => {
    /*
     * Un solde devrait etre mis a jour par chaque ajout, chaque retrait,
     * chaque paiement. Le jour ou l'un des trois chemins oublie, c'est le
     * solde qu'on croit plutot que les mouvements — et ici ce serait une
     * facture fausse.
     *
     * C'est la meme regle que pour les revenus d'un professeur, et pour la
     * meme raison.
     */
    assert.ok(
      !/add column if not exists (solde|balance|du_gnf)/.test(migration),
      'un solde a ete ajoute : il divergera au premier chemin qui oublie',
    )

    const lecture = gestionnaire("app.get('/institution/facturation'", '\napp.')
    assert.match(lecture, /reduce\(/)
  })

  it('et une ecole ne peut pas ecrire dans ses factures', () => {
    /*
     * Aucune politique d'ecriture. L'y autoriser reviendrait a la laisser se
     * facturer elle-meme — ou se rembourser.
     */
    assert.match(migration, /alter table institution_invoices enable row level security/)
    assert.ok(
      !/create policy[^;]*on institution_invoices\s+for (insert|update|delete|all)/.test(
        migration,
      ),
      'une ecole peut ecrire dans ses propres factures',
    )
  })
})

describe('le cycle mensuel', () => {
  const cycle = gestionnaire("app.post('/institution/facturation/cycle'", '\napp.')

  it('n’est declenchable que par la cle de service', () => {
    // Un client qui pourrait le declencher pourrait le declencher mille
    // fois — et `facturer_ecole` est rejouable, donc sans degat, mais la
    // boucle parcourt toutes les ecoles a chaque appel.
    assert.match(cycle, /X-Service-Key/)
    assert.match(cycle, /401/)
  })

  it('ET UNE ECOLE QUI ECHOUE N’ARRETE PAS LES AUTRES', () => {
    /*
     * Sans `continue`, la premiere ecole en erreur ferait sauter la
     * facturation de toutes les suivantes — et le mois passerait sans que
     * personne ne s'en aperçoive, puisque rien ne s'affiche nulle part.
     */
    assert.match(cycle, /continue/)
  })

  it('et une ecole sans classe ne doit rien', () => {
    /*
     * Elle n'utilise pas le produit. Lui envoyer une facture de zero franc
     * serait absurde, et une ligne a zero est refusee par la contrainte
     * `eleves > 0` de toute facon.
     */
    assert.match(cycle, /from\('institution_classes'\)/)
  })
})
