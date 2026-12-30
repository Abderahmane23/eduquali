/**
 * La mesure du réseau depuis le téléphone d'un élève (31/12).
 *
 * But : choisir le fournisseur du direct sur des chiffres guinéens, pas sur
 * des suppositions. Quel point Cloudflare répond à Conakry (Dakar, Abidjan,
 * Paris ?), et en combien de temps on joint le site, l'API, la base, LiveKit,
 * le direct de Cloudflare et R2, chez Orange, MTN et Cellcom.
 *
 * Les fonctions de calcul sont pures ; celles qui mesurent prennent leur
 * `fetch` et leur horloge en paramètre, pour être testées sans réseau.
 */

/** La médiane, ou `null` sans valeur. */
export function mediane(valeurs: number[]): number | null {
  const triees = valeurs.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (triees.length === 0) return null
  const milieu = Math.floor(triees.length / 2)
  return triees.length % 2 === 1
    ? Math.round(triees[milieu])
    : Math.round((triees[milieu - 1] + triees[milieu]) / 2)
}

/**
 * Le point de présence et le pays, lus dans `/cdn-cgi/trace`.
 *
 * Seuls `colo` et `loc` sont gardés : la réponse contient aussi l'adresse IP
 * de l'élève, qui ne quitte jamais son téléphone.
 */
export function lireTrace(texte: string): { colo: string | null; pays: string | null } {
  const valeurs = new Map<string, string>()
  for (const ligne of texte.split('\n')) {
    const egal = ligne.indexOf('=')
    if (egal > 0) valeurs.set(ligne.slice(0, egal).trim(), ligne.slice(egal + 1).trim())
  }
  const colo = valeurs.get('colo') ?? ''
  const pays = valeurs.get('loc') ?? ''
  return {
    colo: /^[A-Z]{3}$/.test(colo) ? colo : null,
    pays: /^[A-Z]{2}$/.test(pays) ? pays : null,
  }
}

/** Un débit en kb/s, à partir d'octets et de millisecondes. */
export function debitKbps(octets: number, millisecondes: number): number | null {
  if (!(octets > 0) || !(millisecondes > 0)) return null
  return Math.round((octets * 8) / millisecondes)
}

type Recuperer = (url: string, init?: RequestInit) => Promise<Response>
type Horloge = () => number

const sansCache = (url: string, n: number) =>
  `${url}${url.includes('?') ? '&' : '?'}m=${Date.now().toString(36)}${n}`

/**
 * L'aller-retour médian vers une adresse, en millisecondes.
 *
 * Un premier appel ouvre la connexion (DNS, TCP, TLS) et n'est pas compté :
 * c'est le coût d'une première visite, pas celui de chaque échange. Puis cinq
 * appels, dont on garde la médiane — un appel lent sur cinq ne fausse rien.
 *
 * `opaque` pour les hôtes qui n'ouvrent pas CORS : la réponse est illisible,
 * mais son arrivée se chronomètre.
 */
export async function allerRetour(
  url: string,
  options: { opaque?: boolean; essais?: number; recuperer?: Recuperer; maintenant?: Horloge } = {},
): Promise<number | null> {
  const recuperer = options.recuperer ?? ((u, i) => fetch(u, i))
  const maintenant = options.maintenant ?? (() => performance.now())
  const init: RequestInit = { cache: 'no-store', ...(options.opaque ? { mode: 'no-cors' as const } : {}) }
  try {
    await recuperer(sansCache(url, 0), init)
  } catch {
    return null
  }
  const durees: number[] = []
  for (let n = 1; n <= (options.essais ?? 5); n += 1) {
    const debut = maintenant()
    try {
      await recuperer(sansCache(url, n), init)
      durees.push(maintenant() - debut)
    } catch {
      // Un échec sur cinq n'invalide pas la mesure ; cinq sur cinq, si.
    }
  }
  return mediane(durees)
}

/** Le débit descendant : un fichier de taille connue, lu jusqu'au bout. */
export async function debitDescendant(
  url: string,
  options: { recuperer?: Recuperer; maintenant?: Horloge } = {},
): Promise<number | null> {
  const recuperer = options.recuperer ?? ((u, i) => fetch(u, i))
  const maintenant = options.maintenant ?? (() => performance.now())
  try {
    const debut = maintenant()
    const reponse = await recuperer(sansCache(url, 9), { cache: 'no-store' })
    if (!reponse.ok) return null
    const octets = (await reponse.arrayBuffer()).byteLength
    return debitKbps(octets, maintenant() - debut)
  } catch {
    return null
  }
}

/** Le débit montant : 256 Ko envoyés, celui du professeur qui publie sa caméra. */
export async function debitMontant(
  url: string,
  options: { recuperer?: Recuperer; maintenant?: Horloge; octets?: number } = {},
): Promise<number | null> {
  const recuperer = options.recuperer ?? ((u, i) => fetch(u, i))
  const maintenant = options.maintenant ?? (() => performance.now())
  const taille = options.octets ?? 256 * 1024
  const corps = new Uint8Array(taille)
  // Des octets quelconques : une suite de zéros pourrait être compressée en route.
  for (let i = 0; i < taille; i += 1) corps[i] = (i * 2654435761) >>> 24
  try {
    const debut = maintenant()
    const reponse = await recuperer(url, {
      method: 'POST',
      body: corps,
      headers: { 'Content-Type': 'application/octet-stream' },
    })
    if (!reponse.ok) return null
    return debitKbps(taille, maintenant() - debut)
  } catch {
    return null
  }
}

/** Un temps lisible : « 180 ms », ou un tiret quand l'hôte n'a pas répondu. */
export const millisecondes = (valeur: number | null): string =>
  valeur == null ? '—' : `${valeur} ms`

/** Un débit lisible : « 2,4 Mb/s » ou « 640 kb/s ». */
export function debitLisible(kbps: number | null): string {
  if (kbps == null) return '—'
  return kbps >= 1000 ? `${(kbps / 1000).toFixed(1).replace('.', ',')} Mb/s` : `${kbps} kb/s`
}
