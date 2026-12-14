import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Le rappel de fin d'essai a enfin un appelant.
 *
 * `relanceDue` était écrite et éprouvée des deux côtés, et personne ne
 * l'appelait : pendant les dix derniers jours de l'essai rien n'était dit, et
 * le 61ᵉ jour arrivait comme une panne. Ces épreuves tiennent le branchement,
 * et le seul choix qui ne se voit pas à l'écran : lire n'est pas voir.
 */
const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/[^\n]*/g, '')

function route(debut: string): string {
  const i = routes.indexOf(debut)
  assert.ok(i > 0, `route introuvable : ${debut}`)
  return routes.slice(i, routes.indexOf('\napp.', i + 1))
}

describe('le rappel des dix derniers jours', () => {
  const lecture = route("app.get('/entitlements'")
  const vue = route("app.post('/entitlements/relance-vue'")

  it('`/entitlements` le rend, calculé par `relanceDue`', () => {
    assert.match(lecture, /relance: relanceDue\(/)
    // Avec le jour du dernier rappel, lu en base.
    assert.match(lecture, /relance_vue_le/)
    assert.match(lecture, /derniereVue:/)
  })

  it('LIRE N’EST PAS VOIR', () => {
    /*
     * Plusieurs écrans lisent `/entitlements`. Si la lire suffisait à
     * consommer le rappel du jour, celui qui ne l'affiche pas le ferait
     * disparaître pour celui qui l'affiche — et le rappel ne paraîtrait
     * jamais, sans qu'aucune erreur ne le dise.
     */
    assert.doesNotMatch(lecture, /\.update\(/)
    assert.doesNotMatch(lecture, /\.upsert\(/)
  })

  it('c’est une route à part qui le marque, et elle exige une session', () => {
    assert.match(vue.slice(0, 200), /if \(!userId\)/)
    assert.match(vue, /relance_vue_le: jourDe\(new Date\(\)\)/)
    // Le sien, et aucun autre.
    assert.match(vue, /\.eq\('id', userId\)/)
  })

  it('le jour est celui du serveur, pas celui du téléphone', () => {
    // Un corps de requête qui porterait la date laisserait un appareil mal
    // réglé voir le rappel deux fois, ou jamais.
    assert.doesNotMatch(vue, /c\.req\.json/)
  })
})

describe('ce que le téléphone recopie', () => {
  const lecture = route("app.get('/entitlements'")

  it('LA FORMULE ÉCRITE SUR LE COMPTE, ET NON L’EFFECTIVE', () => {
    /*
     * Le téléphone garde une copie du compte pour fonctionner sans réseau,
     * et jusqu'au 14/12 rien ne la mettait à jour : sa seule écriture de la
     * formule était locale, sans paiement.
     *
     * Il lui faut les valeurs BRUTES. `formule` est déjà ramenée au gratuit
     * quand l'échéance est passée ; or « ta formule a pris fin le 3 » et les
     * sept jours de sursis se calculent sur la formule échue et sa date.
     */
    const bloc = lecture.slice(lecture.indexOf('souscription: {'))
    assert.ok(bloc.length > 0, '`souscription` absente de la réponse')
    const corps = bloc.slice(0, bloc.indexOf('},'))
    assert.match(corps, /plan: \(profil\?\.plan as string \| null\) \?\? 'FREE'/)
    assert.match(corps, /renouvelleLe: \(profil\?\.plan_renews_at/)
    assert.match(corps, /creeLe: \(profil\?\.created_at/)
    // Rien de calculé ici : pas de `formule.`, pas de `maintenant`.
    assert.doesNotMatch(corps, /formule\.|maintenant/)
  })

  it('le client du téléphone lit ces trois clés', () => {
    const client = readFileSync(
      new URL(
        '../../../frontend/mobile/lib/data/remote/abonnement_api.dart',
        import.meta.url,
      ),
      'utf-8',
    )
    for (const cle of ['plan', 'renouvelleLe', 'creeLe']) {
      assert.ok(
        client.includes(`compte['${cle}']`),
        `le téléphone ne lit pas souscription.${cle}`,
      )
    }
    assert.match(client, /'\/entitlements'/)
    assert.match(client, /'\/entitlements\/relance-vue'/)
    assert.match(client, /'\/abonnement'/)
  })
})
