/**
 * Le montant reçu couvre-t-il le montant dû ?
 *
 * --- Le défaut que ce module ferme -------------------------------------
 *
 * Le webhook de l'encaisseur marquait un achat `PAID` sur la seule foi du
 * statut de l'événement. Le montant dû était lu — `select('id, status,
 * amount')` — et jamais comparé ; le montant payé n'était écrit que dans le
 * journal. Un paiement partiel ouvrait donc le cours entier, et inscrivait une
 * vente entière au revenu du professeur.
 *
 * En bac à sable cela ne coûte rien : aucun argent ne bouge. Le jour de la
 * bascule en production, c'est une faille. Elle se ferme avant, pas après.
 *
 * --- Trois réponses, et pourquoi la troisième existe ---------------------
 *
 * `inconnu` n'est pas `insuffisant`. Les noms de champs de l'encaisseur sont
 * encore des hypothèses (`CHAMPS`, dans `djomy.ts`, accepte plusieurs
 * orthographes) : si le montant arrivait sous un nom qu'on ne lit pas, le
 * traiter comme zéro refuserait **tous** les paiements, y compris les bons —
 * et un cours payé qui ne s'ouvre pas est la pire panne de ce produit.
 *
 * Un montant absent laisse donc passer, et se signale : c'est l'appelant qui
 * l'écrit au journal, pour que l'absence se voie le premier jour au lieu de
 * se découvrir au premier litige.
 */
export type VerdictDeMontant = 'suffisant' | 'insuffisant' | 'inconnu'

export function montantRecu(du: unknown, paye: unknown): VerdictDeMontant {
  const attendu = Number(du)
  if (typeof paye !== 'number' || !Number.isFinite(paye)) return 'inconnu'
  // Un montant dû illisible ne permet pas de juger : même prudence.
  if (!Number.isFinite(attendu)) return 'inconnu'
  return paye >= attendu ? 'suffisant' : 'insuffisant'
}
