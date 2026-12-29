import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Acheter une formule.
 *
 * `profiles.plan` existe depuis 0034, et rien ne l'écrivait : aucun compte ne
 * pouvait devenir payant. Ces épreuves tiennent les cinq choses qui, mal
 * faites, donnent une formule gratuite, deux formules pour un paiement, ou un
 * paiement sans formule.
 */
const sansCommentaires = (texte: string) =>
  texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')

const routes = sansCommentaires(
  readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8'),
)

const migration = readFileSync(
  new URL(
    '../../supabase/migrations/0079_acheter_une_formule.sql',
    import.meta.url,
  ),
  'utf-8',
).replace(/--[^\n]*/g, '')

/** Le corps d'une route, de sa déclaration à la suivante. */
function route(debut: string): string {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `route introuvable : ${debut}`)
  return routes.slice(i, routes.indexOf('\napp.', i + 1))
}

describe('la demande d’achat', () => {
  const demande = route("app.post('/abonnement'")

  it('LE PRIX NE VIENT JAMAIS DU CLIENT', () => {
    /*
     * Un montant lu dans le corps de la requête serait une formule au prix
     * qu'on veut. Le schéma ne l'accepte pas, et la route le lit dans
     * `FORMULES`.
     */
    const schema = routes.slice(
      routes.indexOf('const abonnementSchema'),
      routes.indexOf("app.post('/abonnement'"),
    )
    assert.doesNotMatch(schema, /amount|prix|montant/i)
    assert.match(demande, /amount: formule\.prixGnf/)
  })

  it('seules les formules vendues s’achètent : les deux de l’élève, et le Studio du professeur (28/12)', () => {
    assert.match(routes, /plan: z\.enum\(\['PRO', 'MASTER', 'STUDIO', 'LABO'\]\)/)
    // Le Studio n'est vendu qu'à un professeur.
    assert.match(demande, /\(corps\.data\.plan === 'STUDIO' \|\| corps\.data\.plan === 'LABO'\) && qui\?\.role !== 'TEACHER'/)
  })

  it('ELLE NE POSE PAS LA FORMULE', () => {
    /*
     * La demande fait sonner le téléphone, rien de plus. Si elle écrivait
     * `profiles.plan`, demander suffirait pour obtenir.
     */
    // `.update(` et non `.update` : la date `updated_at` d'une demande se
    // lit (18/12), elle ne s'écrit pas dans `profiles`.
    assert.doesNotMatch(demande, /from\('profiles'\)[\s\S]*?\.update\(/)
    assert.doesNotMatch(demande, /activer_formule/)
  })

  it('une demande en attente se reprend, elle ne se double pas', () => {
    assert.match(demande, /\.eq\('status', 'PENDING'\)/)
    assert.match(demande, /alreadyRequested: true/)
  })

  it('et elle exige une session', () => {
    assert.match(demande.slice(0, 200), /if \(!userId\)/)
  })
})

describe('le suivi d’un achat', () => {
  it('NE REND QUE LES SIENS', () => {
    // Sans ce filtre, un identifiant deviné rendrait l'achat d'un autre.
    const suivi = route("app.get('/abonnement/:id'")
    assert.match(suivi, /\.eq\('user_id', userId\)/)
  })
})

describe('le webhook constate, et la base active', () => {
  const webhook = route("app.post('/payments/djomy/webhook'")

  it('un achat de formule est cherché quand ce n’est pas un cours', () => {
    assert.match(webhook, /from\('plan_purchases'\)/)
  })

  it('LE MONTANT EST COMPARÉ LÀ AUSSI', () => {
    assert.match(
      webhook,
      /montantRecu\(achatDeFormule\.amount, paiement\.paidAmount\)/,
    )
  })

  it('la formule se pose par `activer_formule`, pas par une écriture ici', () => {
    assert.match(webhook, /rpc\('activer_formule'/)
    assert.doesNotMatch(webhook, /plan_renews_at:/)
  })

  it('UN WEBHOOK REJOUÉ SUR UN ACHAT DÉJÀ PAYÉ ACTIVE QUAND MÊME', () => {
    /*
     * Le statut s'écrit, l'activation échoue, on rend 500, l'encaisseur
     * rejoue. Au second passage il n'y a plus de transition à faire : sans
     * cette branche, la formule resterait payée et jamais posée.
     */
    const branche = webhook.slice(
      webhook.indexOf('!canTransition(String(achatDeFormule.status)'),
    )
    assert.match(branche.slice(0, 400), /activer_formule/)
  })

  it('et une activation qui échoue rend 500, pour être rejouée', () => {
    const apres = webhook.slice(webhook.indexOf('echecActivation'))
    assert.match(apres.slice(0, 500), /500/)
  })
})

describe('l’activation, en base', () => {
  const fonction = migration.slice(
    migration.indexOf('create or replace function activer_formule'),
  )

  it('ELLE NE S’APPLIQUE QU’UNE FOIS', () => {
    /*
     * Deux webhooks, deux activations, soixante jours pour un paiement.
     * `applique_le` tient l'unicité dans la même instruction que la décision.
     */
    assert.match(fonction, /applique_le is null/)
    assert.match(fonction, /set applique_le = now\(\)/)
  })

  it('elle ne croit que le statut en base', () => {
    assert.match(fonction, /status = 'PAID'/)
  })

  it('RENOUVELER EN AVANCE PROLONGE À PARTIR DE L’ÉCHÉANCE', () => {
    // Sinon payer tôt ferait perdre les jours restants.
    assert.match(fonction, /p\.plan_renews_at > now\(\)/)
    assert.match(fonction, /then p\.plan_renews_at/)
  })

  it('elle est fermée aux trois rôles clients', () => {
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.match(
        migration,
        new RegExp(`revoke all on function activer_formule\\(text\\) from ${role}`),
      )
    }
  })

  it('ET PERSONNE N’ÉCRIT UN ACHAT DEPUIS UN CLIENT', () => {
    // Un achat qu'on pourrait s'insérer `PAID` serait une formule gratuite.
    assert.match(migration, /enable row level security/)
    for (const role of ['anon', 'authenticated']) {
      assert.match(
        migration,
        new RegExp(`revoke insert, update, delete on plan_purchases from ${role}`),
      )
    }
    assert.doesNotMatch(migration, /for (insert|update|all)/)
  })
})
