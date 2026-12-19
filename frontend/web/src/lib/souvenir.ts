/**
 * « Se souvenir de moi » (19/12).
 *
 * Demande du propriétaire : une fois connecté, on n'a plus à se reconnecter,
 * et la session expire au bout de trois jours.
 *
 *   * case cochée (le défaut) : la session est gardée dans `localStorage`,
 *     navigateur fermé compris, trois jours à partir de la connexion ;
 *   * case décochée : elle est gardée dans `sessionStorage`, et part avec
 *     l'onglet — un ordinateur partagé, un cybercafé.
 *
 * Les trois jours se comptent depuis la connexion, et non depuis la dernière
 * visite : une session qui se prolonge à chaque passage ne finit jamais.
 *
 * Le choix lui-même vit dans `localStorage` : c'est lui qui dit où chercher
 * la session, il doit donc se lire avant elle.
 */

export const JOURS_DE_SESSION = 3

const CLE_SOUVENIR = 'eduquali.souvenir'
const CLE_DEPUIS = 'eduquali.connecteLe'

const JOUR_MS = 24 * 60 * 60 * 1000

function lire(cle: string): string | null {
  try {
    return localStorage.getItem(cle)
  } catch {
    return null
  }
}

/** Retient le choix, juste AVANT la connexion : le jeton suit ce choix. */
export function retenir(souvenir: boolean, maintenant: number = Date.now()): void {
  try {
    localStorage.setItem(CLE_SOUVENIR, souvenir ? '1' : '0')
    localStorage.setItem(CLE_DEPUIS, String(maintenant))
  } catch {
    // Stockage indisponible : la session vivra le temps de l'onglet.
  }
}

/** La case était-elle cochée ? Oui tant que rien n'a été dit. */
export function seSouvient(): boolean {
  return lire(CLE_SOUVENIR) !== '0'
}

/** Où garder la session, selon la case. */
export function stockage(): Storage {
  return seSouvient() ? localStorage : sessionStorage
}

/**
 * La session a-t-elle dépassé ses trois jours ?
 *
 * Sans date de connexion — une session ouverte avant le 19/12 —, on ne
 * coupe pas : elle prend sa date au prochain passage, et ses trois jours
 * partent de là.
 */
export function sessionExpiree(maintenant: number = Date.now()): boolean {
  const depuis = Number(lire(CLE_DEPUIS))
  if (!Number.isFinite(depuis) || depuis <= 0) return false
  return maintenant - depuis > JOURS_DE_SESSION * JOUR_MS
}

/** Donne une date aux sessions ouvertes avant le 19/12. */
export function daterSiBesoin(maintenant: number = Date.now()): void {
  if (lire(CLE_DEPUIS) === null) retenir(seSouvient(), maintenant)
}

/** Oublie le choix et sa date, à la déconnexion. */
export function oublier(): void {
  try {
    localStorage.removeItem(CLE_DEPUIS)
  } catch {
    // rien à oublier
  }
}

/**
 * Le stockage que reçoit le client Supabase.
 *
 * Il lit et écrit là où le choix le dit ; il efface des deux côtés, pour
 * qu'un jeton laissé par l'autre réglage ne survive pas à une déconnexion.
 */
export const stockageDeSession = {
  getItem: (cle: string): string | null => {
    try {
      return stockage().getItem(cle)
    } catch {
      return null
    }
  },
  setItem: (cle: string, valeur: string): void => {
    try {
      stockage().setItem(cle, valeur)
    } catch {
      // stockage plein ou fermé : la session vivra en mémoire
    }
  },
  removeItem: (cle: string): void => {
    try {
      localStorage.removeItem(cle)
      sessionStorage.removeItem(cle)
    } catch {
      // rien à effacer
    }
  },
}
