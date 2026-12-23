/**
 * Ranger une liste d'exercices (23/12) : par matière, puis par ce qu'il reste
 * à faire.
 *
 * --- Ce qui manquait --------------------------------------------------------
 *
 * Les examens blancs, les quiz et les fiches s'affichaient dans l'ordre du
 * serveur, c'est-à-dire celui de leur publication : la philosophie entre deux
 * examens de mathématiques, un examen déjà noté entre deux à passer, et
 * « n° 10 » avant « n° 2 ». Le propriétaire a demandé des exercices
 * « ordonnés et bien rangés ».
 *
 * --- La règle ---------------------------------------------------------------
 *
 *   * une section par matière, dans l'ordre du référentiel ; ce qui n'a pas de
 *     matière connue va à la fin, sous « Autres » ;
 *   * dans une section : ce qui est commencé, puis ce qui reste à faire, puis
 *     ce qui est fait ;
 *   * à état égal, l'ordre des titres, où « n° 2 » passe avant « n° 10 ».
 *
 * Fonctions pures : les trois écrans leur donnent leurs listes.
 */

/** Où en est un exercice. L'ordre de la liste est l'ordre d'affichage. */
export const ETATS = ['cours', 'afaire', 'fait'] as const
export type Etat = (typeof ETATS)[number]

export interface Matiere {
  id: string
  name: string
}

export interface Groupe<T> {
  /** L'identifiant de la matière, ou `autres`. */
  cle: string
  nom: string
  elements: T[]
  /** Commencés ou pas encore faits. */
  aFaire: number
  faits: number
}

export const AUTRES = 'autres'

const collation = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' })

/** L'ordre des titres : sans la casse ni les accents, et « 2 » avant « 10 ». */
export function ordreDesTitres(a: string, b: string): number {
  return collation.compare(a.trim(), b.trim())
}

/**
 * Les sections, dans l'ordre d'affichage.
 *
 * `matiere` est un identifiant du référentiel, ou un nom quand la liste ne
 * porte que lui (les fiches). `apres` départage deux éléments de même état ;
 * sans lui, c'est l'ordre des titres.
 */
export function ranger<T>(
  elements: readonly T[],
  lire: (element: T) => { titre: string; matiere: string | null | undefined; etat: Etat },
  matieres: readonly Matiere[],
  apres?: (a: T, b: T) => number,
): Groupe<T>[] {
  const rangDe = new Map(matieres.map((m, rang) => [m.id, rang]))
  const nomDe = new Map(matieres.map((m) => [m.id, m.name]))
  // Une fiche porte le NOM de sa matière : on le retrouve dans le référentiel.
  const idDuNom = new Map(matieres.map((m) => [m.name.trim().toLocaleLowerCase('fr'), m.id]))

  const groupes = new Map<string, Groupe<T>>()
  for (const element of elements) {
    const lu = lire(element)
    const brut = (lu.matiere ?? '').trim()
    const id = rangDe.has(brut) ? brut : (idDuNom.get(brut.toLocaleLowerCase('fr')) ?? null)
    // Une matière inconnue du référentiel garde son nom ; sans nom, « Autres ».
    const cle = id ?? (brut !== '' && !brut.startsWith('sub_') ? `nom:${brut}` : AUTRES)
    const nom = id ? (nomDe.get(id) ?? brut) : cle === AUTRES ? 'Autres' : brut
    const groupe = groupes.get(cle) ?? { cle, nom, elements: [], aFaire: 0, faits: 0 }
    groupe.elements.push(element)
    if (lu.etat === 'fait') groupe.faits += 1
    else groupe.aFaire += 1
    groupes.set(cle, groupe)
  }

  const rang = (etat: Etat) => ETATS.indexOf(etat)
  for (const groupe of groupes.values()) {
    groupe.elements.sort((a, b) => {
      const la = lire(a)
      const lb = lire(b)
      return rang(la.etat) - rang(lb.etat) || (apres ? apres(a, b) : 0) || ordreDesTitres(la.titre, lb.titre)
    })
  }

  return [...groupes.values()].sort((a, b) => {
    // « Autres » en dernier, les matières du référentiel dans leur ordre,
    // les noms hors référentiel entre les deux, par ordre alphabétique.
    const place = (g: Groupe<T>) => (g.cle === AUTRES ? 2 : rangDe.has(g.cle) ? 0 : 1)
    return (
      place(a) - place(b)
      || (rangDe.get(a.cle) ?? 0) - (rangDe.get(b.cle) ?? 0)
      || ordreDesTitres(a.nom, b.nom)
    )
  })
}

/** La matière choisie, si elle est encore dans la liste ; sinon toutes. */
export function matiereRetenue<T>(groupes: readonly Groupe<T>[], demandee: string | null): string {
  return demandee && groupes.some((g) => g.cle === demandee) ? demandee : ''
}

/** « 2 à faire sur 5 », « 3 faits », « 1 à faire » : le compte d'une section. */
export function compteDe(groupe: { aFaire: number; faits: number }, mots: { fait: string; faits: string }): string {
  const total = groupe.aFaire + groupe.faits
  if (groupe.faits === 0) return `${groupe.aFaire} à faire`
  if (groupe.aFaire === 0) return `${groupe.faits} ${groupe.faits > 1 ? mots.faits : mots.fait}`
  return `${groupe.aFaire} à faire sur ${total}`
}
