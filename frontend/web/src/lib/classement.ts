/**
 * L'ordre dans lequel les cours video apparaissent.
 *
 * Les memes regles que `frontend/mobile/lib/domain/usecases/classement.dart`,
 * et les deux epreuves lisent `shared/classement/regles.json`.
 *
 * --- Pourquoi pas simplement les vues ------------------------------------
 *
 * Le lot 6 paie 10 000 GNF pour 1 000 vues. Classer par vues rend alors la
 * reserve du lot 6 vraie mecaniquement : le premier est vu parce qu'il est
 * premier, donc il reste premier, donc il est paye.
 *
 * Trois regles, dans cet ordre :
 *
 *   1. la pertinence d'abord — la matiere et la classe de l'eleve ;
 *   2. a pertinence egale, un quart de la premiere page est reserve aux
 *      cours de moins de sept jours, du plus recent au plus ancien ;
 *   3. le reste par popularite : vues, puis ventes, puis le plus recent.
 */

/** Sept jours, comme l'essai d'un compte. */
export const FENETRE_JOURS = 7

/** Un quart de la premiere page, arrondi en bas, et au moins une place. */
export const PART_NEUFS = 0.25

export type Classable = {
  /**
   * Ce que l'appelant juge pertinent pour qui regarde — la matiere suivie,
   * la classe de l'enfant. Il n'y a pas de colonne pour cela : la pertinence
   * depend de qui pose la question.
   */
  pertinence?: number
  vues: number
  ventes: number
  /** La date de creation, en ISO. */
  creeLe: string
}

/** Combien de places la premiere page reserve aux cours neufs. */
export function placesNeuves(parPage: number): number {
  return Math.max(1, Math.floor(parPage * PART_NEUFS))
}

const jours = (depuis: string, maintenant: Date): number =>
  (maintenant.getTime() - new Date(depuis).getTime()) / 86_400_000

/** Vrai si le cours est encore dans sa fenetre de sept jours. */
export function estNeuf(cours: Classable, maintenant: Date): boolean {
  const age = jours(cours.creeLe, maintenant)
  // Un age negatif — une date dans le futur — n'est pas une nouveaute : c'est
  // une horloge de travers, et elle donnerait la premiere page pour toujours.
  return age >= 0 && age < FENETRE_JOURS
}

/** Du plus populaire au moins populaire, les ex-aequo tranches par la date. */
function parPopularite<T extends Classable>(a: T, b: T): number {
  if (a.vues !== b.vues) return b.vues - a.vues
  // Un achat est un jugement plus couteux qu'une vue : mille vues et zero
  // vente ne disent pas la meme chose que mille vues et dix ventes.
  if (a.ventes !== b.ventes) return b.ventes - a.ventes
  return new Date(b.creeLe).getTime() - new Date(a.creeLe).getTime()
}

/**
 * Classe une liste de cours.
 *
 * `parPage` ne coupe rien : il dit seulement sur combien de places la part
 * reservee aux nouveautes se calcule. L'appelant tranche ensuite.
 */
export function classer<T extends Classable>(
  cours: readonly T[],
  options: { parPage: number; maintenant?: Date },
): T[] {
  const maintenant = options.maintenant ?? new Date()
  const places = placesNeuves(options.parPage)

  // Un paquet par niveau de pertinence, du plus pertinent au moins.
  const paquets = new Map<number, T[]>()
  for (const c of cours) {
    const cle = c.pertinence ?? 0
    const paquet = paquets.get(cle)
    if (paquet) paquet.push(c)
    else paquets.set(cle, [c])
  }

  const sorti: T[] = []
  for (const cle of [...paquets.keys()].sort((a, b) => b - a)) {
    const paquet = paquets.get(cle)!
    const neufs = paquet
      .filter((c) => estNeuf(c, maintenant))
      .sort(
        (a, b) => new Date(b.creeLe).getTime() - new Date(a.creeLe).getTime(),
      )
    const anciens = paquet
      .filter((c) => !estNeuf(c, maintenant))
      .sort(parPopularite)

    /*
     * Les places reservees ne s'appliquent qu'au premier paquet, et qu'une
     * fois : elles existent pour qu'un cours neuf soit VU, et la premiere
     * page est le seul endroit ou cela arrive. Les redistribuer a chaque
     * niveau de pertinence ferait d'un accueil de vingt cours une liste de
     * cinq nouveautes dispersees.
     */
    const reserve = sorti.length === 0 ? neufs.slice(0, places) : []
    const reste = [...neufs.slice(reserve.length), ...anciens].sort(
      parPopularite,
    )
    sorti.push(...reserve, ...reste)
  }
  return sorti
}
