/**
 * L'ordre du catalogue : les publiques d'abord, les privées ensuite.
 *
 * --- Pourquoi un module pour un curseur ----------------------------------
 *
 * Parce que la faute qu'on peut commettre dessus est **invisible à l'œil et
 * invisible en épreuve** tant qu'il y a trois cours en base.
 *
 * L'ordre demandé porte sur deux colonnes : `visibility` d'abord, `created_at`
 * ensuite. Le curseur de `/courses` ne portait que la date. Gardé tel quel, il
 * donne ceci :
 *
 *     page 1  →  les 20 plus récents, publiques puis privées
 *     page 2  →  les 20 suivants, publiques puis privées
 *
 * …donc un cours **privé** de la page 1 s'affiche avant un cours **public** de
 * la page 2. L'ordre est juste dans chaque page et faux dans la liste. Et rien
 * ne le signale : la page se peint, les cours sont là, le tri a l'air fait.
 *
 * Un curseur doit porter **toutes** les colonnes de son ordre. C'est une règle
 * de pagination par clé, pas une subtilité de ce projet — mais c'est ce projet
 * qui en paie le prix, parce qu'il a trois cours aujourd'hui et que l'erreur
 * se déclarera le jour où il en aura deux cents.
 *
 * --- Pourquoi deux groupes seulement simplifient tout --------------------
 *
 * `visibility` ne prend que deux valeurs. Le curseur se réduit donc à
 * « quel groupe, et où j'en suis dedans » — et le passage d'un groupe au
 * suivant est une seule frontière, pas une comparaison lexicographique
 * générale.
 */

/** Le groupe d'un cours dans l'ordre du catalogue. */
export type Groupe = 'PUBLIC' | 'PRIVATE'

/** Un curseur de catalogue : un groupe, et une date dans ce groupe. */
export type Curseur = { groupe: Groupe; avant: string }

/**
 * Le curseur rendu au client, en une chaîne.
 *
 * `PUBLIC|2026-10-26T…` : lisible, et surtout **inséparable**. Deux champs
 * séparés dans la réponse laisseraient un client renvoyer l'un sans l'autre,
 * et le serveur devrait alors deviner — en pratique, retomber sur l'ancien
 * comportement faux.
 */
export function ecrireCurseur(groupe: Groupe, avant: string): string {
  return `${groupe}|${avant}`
}

/**
 * Relit un curseur, ou rend `null`.
 *
 * `null` sur tout ce qui n'est pas exactement de la forme attendue — y compris
 * un curseur à l'ancienne forme (une date seule). Un client qui en garde un
 * recommence donc la liste au début, ce qui est visible et correct, plutôt que
 * de recevoir une page prise dans le mauvais groupe.
 */
const DATE_ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}(:?\d{2})?)?)?$/

export function lireCurseur(brut: string | undefined): Curseur | null {
  if (!brut) return null
  const coupe = brut.indexOf('|')
  if (coupe <= 0) return null

  const groupe = brut.slice(0, coupe)
  const avant = brut.slice(coupe + 1)
  if (groupe !== 'PUBLIC' && groupe !== 'PRIVATE') return null
  // Une date ISO, et rien d'autre : la valeur entre telle quelle dans un
  // filtre `or=(…)`, où une virgule ou une parenthèse ajouterait une
  // condition (revue de sécurité, 29/12). La chaîne n'est pas réécrite :
  // `toISOString` couperait les microsecondes que Postgres garde, et la page
  // suivante sauterait des lignes.
  if (!DATE_ISO.test(avant) || Number.isNaN(Date.parse(avant))) return null

  return { groupe, avant }
}

/**
 * Le filtre PostgREST qui continue la liste après [curseur].
 *
 * Deux formes, parce qu'il n'y a que deux groupes :
 *
 *   * dans les **publiques** : ou bien plus ancien qu'ici, ou bien n'importe
 *     quelle privée — celles-ci viennent toutes après ;
 *   * dans les **privées** : seulement plus ancien qu'ici. Il n'y a rien
 *     après elles.
 *
 * Rendu sous forme de `or=(…)` plutôt que posé sur la requête : le module
 * reste pur, donc éprouvable sans base.
 */
export function filtreApres(curseur: Curseur): {
  or?: string
  visibility?: Groupe
  avant: string
} {
  if (curseur.groupe === 'PRIVATE') {
    return { visibility: 'PRIVATE', avant: curseur.avant }
  }
  return {
    or: `visibility.eq.PRIVATE,and(visibility.eq.PUBLIC,created_at.lt.${curseur.avant})`,
    avant: curseur.avant,
  }
}

/**
 * Trie une page comme la base la trie, pour les épreuves et pour la relecture.
 *
 * Les publiques d'abord — et non l'ordre alphabétique de `visibility`, où
 * « PRIVATE » précède « PUBLIC ». C'est le piège de ce tri : un
 * `order('visibility')` ascendant met les privées devant, et personne ne le
 * remarque en lisant le code.
 */
export function ordonner<T extends { visibility?: string; created_at?: string }>(
  lignes: readonly T[],
): T[] {
  return [...lignes].sort((a, b) => {
    const ga = a.visibility === 'PRIVATE' ? 1 : 0
    const gb = b.visibility === 'PRIVATE' ? 1 : 0
    if (ga !== gb) return ga - gb
    return String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
  })
}
