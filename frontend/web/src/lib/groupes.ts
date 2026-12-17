import type { Groupe } from '../api/server'

/**
 * Les groupes de discussion, rangés comme sur le téléphone (17/12).
 *
 * Le serveur rend une liste à plat où chaque groupe connaît son parent : la
 * classe d'une école, puis ses matières. Affichée telle quelle, une école de
 * dix classes montrait dix « Mathématiques » qu'on ne pouvait pas distinguer.
 * Ici, chaque parent est suivi de ses enfants, en retrait ; un enfant dont le
 * parent n'est pas dans la liste remonte au premier niveau, nommé
 * « parent · enfant » quand on connaît le parent, sinon par son seul nom.
 *
 * L'ordre du serveur est gardé : non lus d'abord, puis le plus récent.
 */
export interface LigneDeGroupe {
  groupe: Groupe
  /** 0 : premier niveau ; 1 : sous un parent présent dans la liste. */
  profondeur: 0 | 1
  /** Le nom à afficher, qui reste lisible hors de l'arbre. */
  nom: string
  /** Les non-lus du groupe, plus ceux de ses enfants pour un parent replié. */
  nonLus: number
}

export function rangerGroupes(groupes: readonly Groupe[]): LigneDeGroupe[] {
  const parId = new Map(groupes.map((g) => [g.id, g]))
  const enfants = new Map<string, Groupe[]>()
  for (const g of groupes) {
    if (g.parentId && parId.has(g.parentId)) {
      enfants.set(g.parentId, [...(enfants.get(g.parentId) ?? []), g])
    }
  }

  const lignes: LigneDeGroupe[] = []
  for (const g of groupes) {
    if (g.parentId && parId.has(g.parentId)) continue
    const siens = enfants.get(g.id) ?? []
    lignes.push({
      groupe: g,
      profondeur: 0,
      nom: g.name,
      nonLus: (g.unread ?? 0) + siens.reduce((s, e) => s + (e.unread ?? 0), 0),
    })
    for (const e of siens) {
      lignes.push({ groupe: e, profondeur: 1, nom: e.name, nonLus: e.unread ?? 0 })
    }
  }
  return lignes
}

/** Le nom complet d'un groupe, pour l'en-tête de la discussion. */
export function nomComplet(groupe: Groupe, groupes: readonly Groupe[]): string {
  const parent = groupe.parentId
    ? groupes.find((g) => g.id === groupe.parentId)
    : undefined
  return parent ? `${parent.name} · ${groupe.name}` : groupe.name
}

/** Ce qu'est le groupe, en une ligne, selon son type. */
export function sousTitre(kind: Groupe['kind']): string {
  switch (kind) {
    case 'COURSE':
      return 'Le groupe du cours : le professeur et les élèves inscrits'
    case 'CONTRACT':
      return 'Le groupe du contrat'
    case 'CLASSE':
    case 'CLASSE_ECOLE':
      return 'Le groupe de la classe'
    case 'MATIERE':
      return 'Le groupe de la matière : le professeur et la classe'
    default:
      return 'Le groupe'
  }
}

/** Une icône qui dit le type : une classe n'a pas la mallette d'un contrat. */
export function iconeDe(kind: Groupe['kind']): 'clock' | 'briefcase' | 'users' | 'file' {
  if (kind === 'COURSE') return 'clock'
  if (kind === 'CONTRACT') return 'briefcase'
  if (kind === 'MATIERE') return 'file'
  return 'users'
}
