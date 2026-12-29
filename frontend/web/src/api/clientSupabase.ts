import { AuthClient, type SupportedStorage } from '@supabase/auth-js'
import { PostgrestClient } from '@supabase/postgrest-js'

/**
 * Le client Supabase du site : la connexion et les lectures, rien d'autre
 * (revue de performance, 29/12).
 *
 * `createClient` embarque aussi le temps réel, le stockage et les fonctions,
 * que le site n'utilise pas : 222 Ko contre 121 Ko pour ces deux parties
 * (58 Ko contre 30 Ko compressés), sur chaque écran connecté.
 *
 * L'assemblage reprend celui de supabase-js 2.117 : même clé de stockage de
 * la session (`sb-<projet>-auth-token`), donc personne n'est déconnecté au
 * passage ; même jeton dans chaque lecture, celui de la session, ou la clé
 * publique sans session.
 */
export interface ClientSupabase {
  readonly auth: InstanceType<typeof AuthClient>
  from: PostgrestClient['from']
  rpc: PostgrestClient['rpc']
}

export function creerClientSupabase(
  url: string,
  cle: string,
  { storage, fetch: fetchDuSite }: { storage: SupportedStorage; fetch: typeof fetch },
): ClientSupabase {
  const base = new URL(url.endsWith('/') ? url : `${url}/`)
  const auth = new AuthClient({
    url: new URL('auth/v1', base).href,
    headers: { Authorization: `Bearer ${cle}`, apikey: cle },
    storageKey: `sb-${base.hostname.split('.')[0]}-auth-token`,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
    storage,
    fetch: fetchDuSite,
  })

  const avecLaSession: typeof fetch = async (entree, init) => {
    const { data } = await auth.getSession()
    const entetes = new Headers(init?.headers)
    if (!entetes.has('apikey')) entetes.set('apikey', cle)
    if (!entetes.has('Authorization')) entetes.set('Authorization', `Bearer ${data.session?.access_token ?? cle}`)
    return fetchDuSite(entree, { ...init, headers: entetes })
  }

  const lectures = new PostgrestClient(new URL('rest/v1', base).href, {
    schema: 'public',
    fetch: avecLaSession,
  })

  return {
    auth,
    from: (relation: string) => lectures.from(relation),
    rpc: ((fn: string, args?: object, options?: object) =>
      lectures.rpc(fn, args as never, options as never)) as PostgrestClient['rpc'],
  } as ClientSupabase
}
