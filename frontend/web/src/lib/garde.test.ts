import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ecouterLeReseau, etatDuReseau, fetchGarde, garderPourLeCompte, oublierLesEcrans, seGarde } from './garde'
import { geste } from './optimiste'

/*
 * Le lot 1 du 25/12 : les écrans déjà vus restent lisibles quand le réseau
 * tombe, et les gestes courants se voient tout de suite.
 */
class Memoire {
  [cle: string]: unknown
  getItem(c: string) {
    return Object.prototype.hasOwnProperty.call(this, c) ? (this[c] as string) : null
  }
  setItem(c: string, v: string) {
    this[c] = String(v)
  }
  removeItem(c: string) {
    delete this[c]
  }
}

const URL_LISTE = 'https://api.exemple/api/v1/notifications'
const json = (corps: unknown) => new Response(JSON.stringify(corps), { status: 200, headers: { 'content-type': 'application/json' } })

let memoire: Memoire
beforeEach(() => {
  memoire = new Memoire()
  vi.stubGlobal('window', { localStorage: memoire })
  garderPourLeCompte('compte-1')
})
afterEach(() => {
  oublierLesEcrans()
  garderPourLeCompte(null)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('les écrans gardés pour un réseau qui tombe', () => {
  it('UNE LECTURE RÉUSSIE EST GARDÉE, ET RENDUE QUAND LE RÉSEAU TOMBE', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ nonLues: 2 })))
    expect(await (await fetchGarde(URL_LISTE)).json()).toEqual({ nonLues: 2 })
    expect(etatDuReseau().horsLigne).toBe(false)

    const etats: boolean[] = []
    const fin = ecouterLeReseau((e) => etats.push(e.horsLigne))
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    const reponse = await fetchGarde(URL_LISTE)
    expect(await reponse.json()).toEqual({ nonLues: 2 })
    expect(reponse.headers.get('x-eduquali-garde')).toMatch(/^\d+$/)
    // Le bandeau sait de quand date ce qui est affiché.
    expect(etatDuReseau().horsLigne).toBe(true)
    expect(etatDuReseau().depuis).toBeGreaterThan(0)

    // Le réseau revient : la réponse fraîche, et le bandeau s'efface.
    vi.stubGlobal('fetch', vi.fn(async () => json({ nonLues: 0 })))
    expect(await (await fetchGarde(URL_LISTE)).json()).toEqual({ nonLues: 0 })
    expect(etatDuReseau().horsLigne).toBe(false)
    expect(etats).toEqual([true, false])
    fin()
  })

  it('SANS COPIE, LA COUPURE RESTE UNE ERREUR ; UN REFUS DU SERVEUR N’EST JAMAIS CACHÉ', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(fetchGarde(URL_LISTE)).rejects.toThrow(TypeError)

    // Une copie existe, mais le serveur répond 403 : c'est un vrai message.
    vi.stubGlobal('fetch', vi.fn(async () => json({ a: 1 })))
    await fetchGarde(URL_LISTE)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"Refusé."}', { status: 403, headers: { 'content-type': 'application/json' } })))
    expect((await fetchGarde(URL_LISTE)).status).toBe(403)
  })

  it('UN SERVEUR QUI TRAÎNE PLUS DE DOUZE SECONDES : LA COPIE, PUIS LA MISE À JOUR', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ v: 1 })))
    await fetchGarde(URL_LISTE)
    vi.useFakeTimers()
    let repondre: (r: Response) => void = () => undefined
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (repondre = r))))
    const attente = fetchGarde(URL_LISTE)
    await vi.advanceTimersByTimeAsync(12_000)
    expect(await (await attente).json()).toEqual({ v: 1 })
    // La vraie réponse arrive enfin : elle remplace la copie.
    repondre(json({ v: 2 }))
    await vi.advanceTimersByTimeAsync(10)
    vi.useRealTimers()
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    expect(await (await fetchGarde(URL_LISTE)).json()).toEqual({ v: 2 })
  })

  it('RIEN POUR UN VISITEUR, NI LES ÉCRITURES, NI L’AUTHENTIFICATION, NI LES FICHIERS', async () => {
    expect(seGarde(URL_LISTE, 'GET')).toBe(true)
    expect(seGarde(URL_LISTE, 'POST')).toBe(false)
    expect(seGarde('https://x.supabase.co/auth/v1/token?grant_type=refresh_token', 'GET')).toBe(false)
    expect(seGarde('https://x.supabase.co/storage/v1/object/sign/pieces/a.jpg', 'GET')).toBe(false)
    expect(seGarde('https://x.supabase.co/rest/v1/profiles?select=*', 'GET')).toBe(true)

    garderPourLeCompte(null)
    vi.stubGlobal('fetch', vi.fn(async () => json({ public: true })))
    await fetchGarde(URL_LISTE)
    expect(Object.keys(memoire).filter((c) => c.startsWith('garde:'))).toEqual([])
  })

  it('UN COMPTE NE LIT PAS LES COPIES D’UN AUTRE, ET LA DÉCONNEXION EFFACE TOUT', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ a: 'secret' })))
    await fetchGarde(URL_LISTE)
    garderPourLeCompte('compte-2')
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(fetchGarde(URL_LISTE)).rejects.toThrow(TypeError)

    oublierLesEcrans()
    expect(Object.keys(memoire).filter((c) => c.startsWith('garde:'))).toEqual([])
  })

  it('PAS PLUS DE QUATRE-VINGTS ÉCRANS, NI DE RÉPONSE DE PLUS DE 200 KO', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: true })))
    for (let i = 0; i < 90; i++) await fetchGarde(`${URL_LISTE}?page=${i}`)
    expect(Object.keys(memoire).filter((c) => c.startsWith('garde:')).length).toBeLessThanOrEqual(80)
    vi.stubGlobal('fetch', vi.fn(async () => json({ gros: 'x'.repeat(210_000) })))
    await fetchGarde(`${URL_LISTE}/gros`)
    expect(memoire.getItem(`garde:compte-1:${URL_LISTE}/gros`)).toBeNull()
  })

  it('BRANCHÉE SUR LES TROIS ACCÈS RÉSEAU, LA SESSION ET LA COQUILLE', () => {
    const lire = (c: string) => readFileSync(`src/${c}`, 'utf-8')
    expect(lire('api/server.ts')).toContain('reponse = await fetchGarde(`${racine}${chemin}`')
    expect(lire('api/supabase.ts')).toContain('global: { fetch: fetchGarde }')
    expect(lire('api/client.ts')).toContain('response = await fetchGarde(')
    const session = lire('app/session.tsx')
    expect(session).toContain('garderPourLeCompte(next?.userId ?? null)')
    expect(session).toContain('oublierLesEcrans()')
    expect(lire('App.tsx')).toContain('<BandeauHorsLigne />')
    // La coquille : le réseau d'abord pour une page, jamais un autre domaine.
    const sw = readFileSync('public/sw.js', 'utf-8')
    expect(sw).toContain("if (requete.mode === 'navigate')")
    expect(sw).toContain('if (url.origin !== self.location.origin) return')
    expect(sw).toContain("if (requete.method !== 'GET') return")
    expect(lire('main.tsx')).toContain("navigator.serviceWorker.register('/sw.js')")
  })
})

describe('un geste qui se voit tout de suite', () => {
  it('L’ÉCRAN CHANGE D’ABORD, ET REVIENT EN ARRIÈRE SI L’APPEL ÉCHOUE', async () => {
    const vus: number[] = []
    let erreur = ''
    const ok = await geste({ avant: 3, apres: 0, poser: (v) => vus.push(v), appel: async () => undefined })
    expect(ok).toBe(true)
    expect(vus).toEqual([0])

    const raté = await geste({
      avant: 3,
      apres: 0,
      poser: (v) => vus.push(v),
      appel: async () => Promise.reject(new Error('Pas de connexion au serveur.')),
      echec: (m) => (erreur = m),
    })
    expect(raté).toBe(false)
    expect(vus).toEqual([0, 0, 3])
    expect(erreur).toBe('Pas de connexion au serveur.')
  })

  it('« TOUT MARQUER COMME LU » N’ATTEND PLUS LE SERVEUR', () => {
    const vue = readFileSync('src/screens/Notifications.tsx', 'utf-8')
    expect(vue).toContain('void geste({')
    expect(vue).not.toContain('libelleOccupe="Un instant…" onClick={toutLire}')
  })
})
