/**
 * Vérifier un jeton Supabase sur place (30/12, n° 25 de la revue de performance).
 *
 * Supabase signe ses jetons en ES256 et publie la clé publique (JWKS) : le
 * Worker vérifie la signature, l'expiration, l'émetteur et l'audience sans
 * appeler Supabase. C'était un aller-retour par requête authentifiée.
 *
 * --- Ce qui reste vérifié par Supabase (décision du propriétaire) ---------
 *
 * Toute écriture : paiements, réservations, entrée dans la salle du direct,
 * retraits. `getUser` y voit ce qu'une signature ne voit pas : un compte
 * suspendu, une session révoquée. Une lecture, elle, se contente du jeton :
 * un compte suspendu peut encore lire jusqu'à l'expiration de son jeton, une
 * heure au plus.
 *
 * Au moindre doute — clé inconnue même après relecture, ancien jeton HS256,
 * clés injoignables — la fonction rend `null` ou échoue, et l'appelant
 * repasse par Supabase : on ne laisse rien passer de plus qu'avant.
 */

type Recuperer = (url: string) => Promise<Response>

/** Les clés sont relues toutes les dix minutes, et tout de suite si un `kid` est inconnu. */
const DUREE_DES_CLES = 10 * 60 * 1000

let cache: { base: string; quand: number; cles: Map<string, CryptoKey> } | null = null

function versOctets(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/')
  const binaire = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='))
  const octets = new Uint8Array(new ArrayBuffer(binaire.length))
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i)
  return octets
}

const versObjet = (b64url: string): Record<string, unknown> =>
  JSON.parse(new TextDecoder().decode(versOctets(b64url))) as Record<string, unknown>

async function lireCles(base: string, recuperer: Recuperer, forcer: boolean): Promise<Map<string, CryptoKey>> {
  if (!forcer && cache && cache.base === base && Date.now() - cache.quand < DUREE_DES_CLES) return cache.cles
  const reponse = await recuperer(`${base}/auth/v1/.well-known/jwks.json`)
  if (!reponse.ok) throw new Error(`clés publiques illisibles (${reponse.status})`)
  const { keys } = (await reponse.json()) as { keys?: Array<Record<string, string>> }
  const cles = new Map<string, CryptoKey>()
  for (const k of keys ?? []) {
    if (k.kty !== 'EC' || k.crv !== 'P-256' || !k.kid || !k.x || !k.y) continue
    cles.set(
      k.kid,
      await crypto.subtle.importKey(
        'jwk',
        { kty: 'EC', crv: 'P-256', x: k.x, y: k.y },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
      ),
    )
  }
  cache = { base, quand: Date.now(), cles }
  return cles
}

/**
 * L'identifiant du compte si le jeton est valide, signé par Supabase, sinon `null`.
 * Une panne pour lire les clés remonte en exception : l'appelant repasse par Supabase.
 */
export async function verifierJeton(
  jeton: string,
  baseSupabase: string,
  options: { recuperer?: Recuperer; maintenant?: number } = {},
): Promise<string | null> {
  const base = baseSupabase.replace(/\/+$/, '')
  if (!base) return null
  const recuperer = options.recuperer ?? ((url: string) => fetch(url))
  const maintenant = options.maintenant ?? Date.now()

  const morceaux = jeton.split('.')
  if (morceaux.length !== 3) return null
  let entete: Record<string, unknown>
  let charge: Record<string, unknown>
  try {
    entete = versObjet(morceaux[0]!)
    charge = versObjet(morceaux[1]!)
  } catch {
    return null
  }

  // Seulement les jetons ES256 d'un compte connecté, encore valides, émis par ce projet.
  if (entete.alg !== 'ES256' || typeof entete.kid !== 'string') return null
  if (typeof charge.sub !== 'string' || charge.sub === '') return null
  if (typeof charge.exp !== 'number' || charge.exp * 1000 <= maintenant) return null
  if (charge.iss !== `${base}/auth/v1`) return null
  if (charge.role !== 'authenticated') return null
  const audiences = Array.isArray(charge.aud) ? charge.aud : [charge.aud]
  if (!audiences.includes('authenticated')) return null

  let cles = await lireCles(base, recuperer, false)
  let cle = cles.get(entete.kid)
  // Une clé qui vient de tourner : on relit une fois.
  if (!cle) {
    cles = await lireCles(base, recuperer, true)
    cle = cles.get(entete.kid)
  }
  if (!cle) return null

  const valide = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    cle,
    versOctets(morceaux[2]!),
    new TextEncoder().encode(`${morceaux[0]}.${morceaux[1]}`),
  )
  return valide ? charge.sub : null
}

/** Une lecture se vérifie sur place ; toute écriture passe par Supabase. */
export const verificationComplete = (methode: string): boolean =>
  methode !== 'GET' && methode !== 'HEAD'

/** Pour les épreuves : oublier les clés gardées en mémoire. */
export function oublierLesCles(): void {
  cache = null
}
