/**
 * A2 : l'envoi en parties, cote serveur.
 *
 * --- Pourquoi ce module, pour trois constantes et deux fonctions --------
 *
 * Parce que le client et le serveur doivent decouper le fichier **de la meme
 * facon**. Le client envoie les octets 0 a 5 Mio comme « partie 1 » ; si le
 * serveur comptait 8 Mio par partie, il signerait la partie 1 pour une autre
 * plage et R2 recollerait un fichier troue.
 *
 * Rien ne le signalerait : chaque partie passe, le recollage reussit, et la
 * video se lit jusqu'au premier saut. C'est pourquoi `envoi.test.ts` compare
 * cette taille a celle de `envoi_reprenable.dart`.
 */

/**
 * La taille d'une partie : 5 Mio.
 *
 * C'est le **plancher du protocole**, pas un reglage. R2 suit S3 : toute
 * partie sauf la derniere fait au moins 5 Mio, et une partie plus petite est
 * refusee a la confirmation — donc apres l'avoir envoyee.
 *
 * Pas plus que le plancher : chaque mega au-dessus est du travail perdu en
 * plus a chaque coupure. Sur une ligne a 200 kbit/s, 5 Mio prennent trois
 * minutes et demie, et c'est ce qu'on perd au pire.
 */
export const TAILLE_DUNE_PARTIE = 5 * 1024 * 1024

/**
 * Le poids maximal d'un depot : 600 Mo.
 *
 * La meme valeur que l'ancien depot d'un bloc. Ce qui change avec l'envoi en
 * parties n'est pas la taille permise, c'est la facon de la franchir.
 */
export const POIDS_MAXIMAL = 600 * 1000 * 1000

/**
 * Combien de parties pour un fichier de cette taille.
 *
 * Au moins une, meme pour un fichier vide : un envoi sans partie n'a rien a
 * recoller, et la confirmation echouerait sur une liste vide.
 */
export function nombreDeParties(octets: number): number {
  if (octets <= TAILLE_DUNE_PARTIE) return 1
  return Math.ceil(octets / TAILLE_DUNE_PARTIE)
}

/**
 * Le numero de partie est-il dans les bornes de ce fichier ?
 *
 * Verifie avant de signer. Sans ce controle, un numero trop grand donne une
 * adresse valable pour une partie qui ne sera jamais recollee : les octets
 * partent, ils sont factures, et ils n'entrent dans aucun fichier.
 */
export function partieValable(numero: number, octets: number): boolean {
  return (
    Number.isInteger(numero) && numero >= 1 && numero <= nombreDeParties(octets)
  )
}
