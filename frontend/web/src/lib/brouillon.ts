/**
 * Les brouillons de formulaire, gardés jusqu'à la déconnexion (28/12).
 *
 * Un professeur commence une séance, part créer le quiz qu'il veut y
 * joindre, revient : sa saisie l'attend. Elle vit dans ce navigateur, pour
 * ce compte, et part avec lui à la déconnexion — un téléphone se prête.
 */
const PREFIXE = 'eq:brouillon:'

function stockage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Le brouillon gardé sous ce nom, ou `null`. */
export function lireBrouillon<T>(nom: string): T | null {
  const brut = stockage()?.getItem(PREFIXE + nom)
  if (!brut) return null
  try {
    return JSON.parse(brut) as T
  } catch {
    return null
  }
}

/** Garde le brouillon ; `null` l'efface. */
export function garderBrouillon<T>(nom: string, valeur: T | null): void {
  const s = stockage()
  if (!s) return
  try {
    if (valeur === null) s.removeItem(PREFIXE + nom)
    else s.setItem(PREFIXE + nom, JSON.stringify(valeur))
  } catch {
    /* Stockage plein ou refusé : la saisie vaut pour l'écran ouvert. */
  }
}

/** À la déconnexion : tous les brouillons partent. */
export function oublierLesBrouillons(): void {
  const s = stockage()
  if (!s) return
  for (const cle of Object.keys(s)) if (cle.startsWith(PREFIXE)) s.removeItem(cle)
}
