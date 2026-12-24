/**
 * Les défis réussis gardés dans le téléphone (24/12).
 *
 * Le téléphone note un défi réussi avant d'en parler au serveur : le labo
 * marche sans réseau, et sans compte. Trois défauts venaient de là (revue du
 * 24/12) :
 *
 *   - un défi réussi hors réseau ne repartait jamais au serveur : ses points
 *     étaient perdus ;
 *   - les défis d'un visiteur restaient dans le navigateur après la création
 *     de son compte, alors que la chouette lui promettait de garder ses
 *     points ;
 *   - une seule liste par navigateur : sur un téléphone partagé, un élève
 *     héritait des coches d'un autre.
 *
 * D'où une liste par compte, et un envoi au serveur de ce qui lui manque.
 * Rien ici ne touche au navigateur : ce sont les règles, sans le stockage.
 */
export const CLE_VISITEUR = 'labo-defis'

/** La liste d'un compte, ou celle du visiteur sans compte. */
export const cleDuCompte = (compte: string | null): string => (compte ? `${CLE_VISITEUR}:${compte}` : CLE_VISITEUR)

const DATE = /:(\d{4}-\d{2}-\d{2})-\d$/

/** Le jour d'une clé « ohm:2026-12-24-0 ». Nul pour un défi sans date, d'avant le 21/12. */
export const jourDeLaCle = (cle: string): string | null => DATE.exec(cle)?.[1] ?? null

const joursEntre = (jour: string, aujourdHui: string): number =>
  Math.round((Date.parse(`${aujourdHui}T12:00:00Z`) - Date.parse(`${jour}T12:00:00Z`)) / 86_400_000)

/**
 * Les clés encore utiles : la veille, le jour et le lendemain. Le serveur ne
 * crédite rien d'autre (`defiConnu`), et les défis changent chaque jour : le
 * reste encombrerait le téléphone pour rien.
 */
export function recentes(cles: readonly string[], aujourdHui: string): string[] {
  return [...new Set(cles)].filter((cle) => {
    const jour = jourDeLaCle(cle)
    return jour !== null && Math.abs(joursEntre(jour, aujourdHui)) <= 1
  })
}

/** Ce que le téléphone a réussi et que le serveur ne connaît pas : à lui envoyer. */
export function aEnvoyer(local: readonly string[], serveur: readonly string[], aujourdHui: string): string[] {
  const connus = new Set(serveur)
  return recentes(local, aujourdHui).filter((cle) => !connus.has(cle))
}

/** « ohm:2026-12-24-0 » → le labo et le défi. Nul pour une clé illisible. */
export function separer(cle: string): { labo: string; defi: string } | null {
  const coupe = cle.indexOf(':')
  return coupe > 0 && coupe < cle.length - 1 ? { labo: cle.slice(0, coupe), defi: cle.slice(coupe + 1) } : null
}
