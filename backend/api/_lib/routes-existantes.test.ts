import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Chaque route qu'un client appelle existe côté serveur.
 *
 * =========================================================================
 * Le défaut qui a fait écrire ce fichier — il était en production
 * =========================================================================
 *
 * **`GET /live/sessions` n'existait pas.** Le Worker ne la déclarait nulle
 * part. Vérifié le 30/10 contre la production :
 *
 *     GET https://eduquali-api.…/api/v1/live/sessions  →  404
 *
 * Et `LiveApi.sessions()` l'appelait. Deux écrans du téléphone en dépendent,
 * et chacun échoue à sa façon :
 *
 *   * `live_grid_page.dart` — **la grille publique des cours en direct**,
 *     vide ;
 *   * `live_now_section.dart` — la bande « en direct maintenant » du tableau
 *     de bord, qui porte `.catchError((_) => <LiveSessionSummary>[])`. Elle
 *     n'affiche donc rien, sans message et sans trace. Une bande vide se lit
 *     « aucun cours en direct », pas « la route n'existe pas ».
 *
 * Le site, lui, marchait : il lit `live_sessions` directement par PostgREST.
 * C'est pour ça que le défaut a tenu — la grille **fonctionne** quand on la
 * regarde sur un ordinateur, et c'est l'APK que les familles ont.
 *
 * Le dépôt connaissait déjà exactement ça : `/sync/push`, un client qui
 * postait depuis des mois vers une route absente, les deux côtés cohérents
 * avec eux-mêmes, et rien pour le remarquer. C'est la troisième fois.
 *
 * =========================================================================
 * `routes-appelees.test.ts` regarde l'autre sens
 * =========================================================================
 *
 * Celui-là demande : « cette route a-t-elle un client ? » — il trouve les
 * routes mortes.
 *
 * Celui-ci demande l'inverse : « ce client a-t-il une route ? » — il trouve
 * les **appels dans le vide**. Les deux sont nécessaires, et aucun des deux ne
 * voit ce que l'autre voit.
 */

const declarees = (() => {
  const nu = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')

  return [...nu.matchAll(/app\.(get|post|patch|delete|put)\(\s*'([^']+)'/g)].map(
    (m) => m[2],
  )
})()

/** Un chemin appelé correspond-il à un motif déclaré ? */
function declaree(chemin: string): boolean {
  const bouts = chemin.split('/')
  return declarees.some((motif) => {
    const attendus = motif.split('/')
    if (attendus.length !== bouts.length) return false
    return attendus.every((a, i) => a.startsWith(':') || a === bouts[i])
  })
}

/**
 * Les modules qui parlent au Worker, et eux seuls.
 *
 * --- Pourquoi cette liste, et pas tout le code client ----------------
 *
 * Un écran contient aussi des chemins de **navigation** — `/signup`,
 * `/teacher/tests`, `/cours/:id/lecture`. Ce sont des routes d'application,
 * pas d'API, et les mélanger ferait treize fausses accusations pour un vrai
 * défaut. Une épreuve qui crie sur du code correct finit désactivée.
 *
 * Les modules ci-dessous sont les points de sortie uniques vers le Worker —
 * c'est la règle d'architecture du dépôt, et c'est ce qui rend la liste
 * exacte plutôt qu'arbitraire.
 *
 * `supabase_auth_api.dart` est exclu : il parle à l'authentification Supabase
 * (`/auth/v1/…`), pas à nous.
 */
const clients = (() => {
  const base = new URL('../../../frontend/mobile/lib/data/remote/', import.meta.url)
  const dossier = decodeURIComponent(base.pathname).replace(/^\/([A-Za-z]:)/, '$1')

  const fichiers = readdirSync(dossier)
    .filter((n) => n.endsWith('.dart'))
    .filter((n) => n !== 'supabase_auth_api.dart')
    .map((n) => ({ nom: n, source: readFileSync(dossier + n, 'utf-8') }))

  const serveur = new URL(
    '../../../frontend/web/src/api/server.ts',
    import.meta.url,
  )
  fichiers.push({
    nom: 'server.ts',
    source: readFileSync(serveur, 'utf-8'),
  })

  return fichiers
})()

/** Les chemins appelés, par module. */
const appeles = (() => {
  const vus = new Map<string, string>()

  for (const { nom, source } of clients) {
    const nu = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/\/?.*$/gm, '')
      .replace(/\/\/[^\n]*/g, '')

    for (const m of nu.matchAll(
      /['"`](\/(?:[A-Za-z0-9_\-/]|\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*)+)['"`]/g,
    )) {
      /*
       * --- Où s'arrête le chemin, et où commence la requête -----------
       *
       * Deux formes portent une chaîne de requête, et aucune n'est un
       * segment de plus :
       *
       *     `/tutoring/offers${qs ? `?${qs}` : ''}`
       *     `/chat/groups/${id}/messages${qs}`
       *
       * La règle qui les sépare proprement : **une interpolation collée à un
       * segment — sans `/` devant — est un suffixe, pas un segment.** Celle
       * qui suit un `/` en est un.
       *
       * Sans cette distinction, les deux devenaient
       * « /tutoring/offers${qs » et « /chat/groups/:x/messages:x », deux
       * chemins qui ne correspondent à rien — et l'épreuve accusait deux
       * appels parfaitement valables. Elle l'a fait au premier essai.
       */
      let chemin = m[1]
      const colle = chemin.search(/[^/]\$\{/)
      if (colle >= 0) chemin = chemin.slice(0, colle + 1)

      const normalise = chemin
        .split('?')[0]
        .replace(/\$\{[^}]*\}/g, ':x')
        .replace(/\$[A-Za-z_][A-Za-z0-9_]*/g, ':x')

      // Le préfixe de l'API n'est pas une route : c'est la base.
      if (normalise === '/api/v1') continue

      if (!vus.has(normalise)) vus.set(normalise, nom)
    }
  }

  return vus
})()

describe('aucun client n’appelle dans le vide', () => {
  it('la lecture trouve les deux côtés', () => {
    /*
     * Un garde-fou sur le garde-fou. Si l'un des deux motifs cesse de
     * reconnaître sa cible, ce fichier passerait au vert en ne comparant
     * rien — et c'est sa façon de mourir.
     */
    assert.ok(
      declarees.length > 100,
      `${declarees.length} routes lues : le motif a change`,
    )
    assert.ok(
      appeles.size > 80,
      `${appeles.size} chemins appeles lus : le motif a change`,
    )
    assert.ok(clients.length > 15, 'les modules clients sont introuvables')

    // Et un chemin dont on sait qu'il est declare.
    assert.ok(declaree('/live/sessions'))
  })

  it('CHAQUE CHEMIN APPELE EST UNE ROUTE DECLAREE', () => {
    const vides = [...appeles]
      .filter(([chemin]) => !declaree(chemin))
      .map(([chemin, nom]) => `${chemin}  (${nom})`)

    assert.deepEqual(
      vides,
      [],
      'ces chemins sont appelés et n’existent pas côté serveur :\n  '
        + vides.join('\n  ')
        + '\n\nUn appel dans le vide rend 404, et un écran qui attrape '
        + 'l’erreur affiche une liste vide — ce qui se lit « vous n’avez '
        + 'rien », pas « la route n’existe pas ». C’est le défaut de '
        + '`/live/sessions`, resté en production pendant des semaines.',
    )
  })
})
