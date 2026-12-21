/**
 * La progression d'un élève : sa série, l'objectif de la semaine, ses badges
 * (20/12).
 *
 * --- Pourquoi des semaines, et pas des jours --------------------------------
 *
 * Duolingo compte des jours. Un élève guinéen paie ses données et suit un
 * rythme scolaire : une série quotidienne le punirait d'un jour sans réseau.
 * Khan Academy compte des semaines, et c'est ce qui est retenu ici.
 *
 * --- D'où viennent les chiffres ---------------------------------------------
 *
 * Du grand livre des points. Chaque séance suivie, chaque quiz terminé y écrit
 * une ligne datée, avec une référence (`seance:…`, `quiz:…`). C'est la seule
 * trace qu'aucun client ne peut écrire : la série ne se déclare pas.
 *
 * Fonctions pures : l'horloge est donnée, jamais lue ici.
 */

/** Le lundi (UTC) de la semaine, en « AAAA-MM-JJ ». La Guinée vit à l'heure UTC. */
export function lundiDe(date: Date): string {
  const jour = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const decalage = (jour.getUTCDay() + 6) % 7 // lundi = 0
  jour.setUTCDate(jour.getUTCDate() - decalage)
  return jour.toISOString().slice(0, 10)
}

/** Le lundi `n` semaines plus tard (ou plus tôt si `n` est négatif). */
export function ajouterSemaines(lundi: string, n: number): string {
  const jour = new Date(`${lundi}T00:00:00Z`)
  jour.setUTCDate(jour.getUTCDate() + 7 * n)
  return jour.toISOString().slice(0, 10)
}

export interface Serie {
  /** Les semaines actives d'affilée, gels non comptés. */
  semaines: number
  /** L'élève a déjà fait quelque chose cette semaine. */
  actifCetteSemaine: boolean
  /** La série tient encore, mais tombe si la semaine finit sans activité. */
  enDanger: boolean
  /** Les semaines manquées que le gel a couvertes (un par mois au plus). */
  gels: string[]
}

/**
 * La série en cours.
 *
 * Une semaine manquée est couverte par un gel, un par mois, et seulement si
 * elle relie deux semaines actives : un gel ne fait pas commencer une série.
 * La semaine en cours ne casse rien tant qu'elle n'est pas finie.
 */
export function calculerSerie(semainesActives: Iterable<string>, aujourdhui: Date): Serie {
  const actives = new Set(semainesActives)
  const cetteSemaine = lundiDe(aujourdhui)
  const actifCetteSemaine = actives.has(cetteSemaine)

  let semaine = actifCetteSemaine ? cetteSemaine : ajouterSemaines(cetteSemaine, -1)
  let semaines = 0
  const gels: string[] = []
  const moisGeles = new Set<string>()

  for (let garde = 0; garde < 260; garde++) {
    if (actives.has(semaine)) {
      semaines += 1
      semaine = ajouterSemaines(semaine, -1)
      continue
    }
    const avant = ajouterSemaines(semaine, -1)
    const mois = semaine.slice(0, 7)
    if (!moisGeles.has(mois) && actives.has(avant)) {
      gels.push(semaine)
      moisGeles.add(mois)
      semaine = avant
      continue
    }
    break
  }

  return {
    semaines,
    actifCetteSemaine,
    enDanger: !actifCetteSemaine && semaines > 0,
    gels,
  }
}

/** Deux activités par semaine : un quiz terminé ou une séance suivie. */
export const CIBLE_DE_LA_SEMAINE = 2

export function objectifDeLaSemaine(activites: number): {
  fait: number
  cible: number
  atteint: boolean
} {
  const fait = Math.max(0, Math.min(activites, CIBLE_DE_LA_SEMAINE))
  return { fait, cible: CIBLE_DE_LA_SEMAINE, atteint: fait >= CIBLE_DE_LA_SEMAINE }
}

/**
 * Les références du grand livre qui comptent comme une activité.
 *
 * Le parrainage, l'inscription et les concours rapportent des points mais ne
 * sont pas du travail de l'élève : ils ne font pas avancer la série.
 */
export function estUneActivite(reference: string | null | undefined): boolean {
  return typeof reference === 'string'
    && (reference.startsWith('quiz:')
      || reference.startsWith('seance:')
      || reference.startsWith(QUESTION_DU_JOUR)
      || reference.startsWith(LABO))
}

/**
 * Un défi du labo réussi (21/12) : il compte dans la série et dans son
 * badge, comme la question du jour, pas dans l'objectif de la semaine.
 */
export const LABO = 'labo:'

/**
 * La question du jour (20/12, migration 0099) compte dans la SÉRIE de la
 * semaine et dans son propre badge, pas dans l'objectif ni dans le badge des
 * quiz. Dix secondes ne valent pas un quiz terminé.
 */
export const QUESTION_DU_JOUR = 'question-du-jour:'

export interface Compteurs {
  seances: number
  quizTermines: number
  examens: number
  /** La meilleure note sur 20 à un examen blanc, ou nul. */
  meilleureNote: number | null
  lotsBoutique: number
  serie: number
  /** Les questions du jour répondues (0099). */
  questionsDuJour?: number
  /** Les défis du labo réussis (21/12). */
  defisLabo?: number
}

/**
 * Les badges à niveaux (20/12, demande du propriétaire).
 *
 * Six badges, un par activité, et chacun monte : bronze, argent, or, platine.
 * La couleur change avec le niveau, et le nombre demandé grandit. Un badge
 * gagné une fois ne s'arrête plus là : il y a toujours la marche suivante.
 *
 * Les seuils suivent le contenu réel du 20/12, pour que chaque marche soit
 * atteignable :
 *
 *   * quatre quiz publics publiés : 1 et 3 se font tout de suite, 10 et 25
 *     attendent le catalogue qui grandit ;
 *   * quatre examens blancs par examen national (BEPC, BAC) : 1, 2, 3, 4 ;
 *   * trois questions du jour par jour : 3 (un jour), 21 (une semaine), 60
 *     (toute la réserve), 180 (les deux mois) ;
 *   * la note : 10, 12, 14, 16 sur 20, les seuils des mentions.
 */
export const NIVEAUX = ['bronze', 'argent', 'or', 'platine'] as const
export type Niveau = (typeof NIVEAUX)[number]

const NOM_DU_NIVEAU: Record<Niveau, string> = {
  bronze: 'bronze',
  argent: 'argent',
  or: 'or',
  platine: 'platine',
}

/** « le bronze », « l'argent », « l'or », « le platine ». */
const AVEC_ARTICLE: Record<Niveau, string> = {
  bronze: 'le bronze',
  argent: 'l’argent',
  or: 'l’or',
  platine: 'le platine',
}

interface Badge {
  id: string
  titre: string
  /** Les quatre seuils, du bronze au platine. */
  seuils: readonly [number, number, number, number]
  valeur: (c: Compteurs) => number
  /** Ce qu'il faut faire pour atteindre un seuil : le chemin du badge. */
  chemin: (seuil: number) => string
}

const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? plusieurs : un)

export const BADGES: readonly Badge[] = [
  {
    id: 'seances',
    titre: 'Séances en direct',
    seuils: [1, 3, 10, 25],
    valeur: (c) => c.seances,
    chemin: (n) => `Suivez ${n === 1 ? 'une séance' : `${n} séances`} en direct`,
  },
  {
    id: 'quiz',
    titre: 'Quiz terminés',
    seuils: [1, 3, 10, 25],
    valeur: (c) => c.quizTermines,
    chemin: (n) => `Terminez ${n === 1 ? 'un quiz' : `${n} quiz`}`,
  },
  {
    id: 'serie',
    titre: 'Semaines de suite',
    seuils: [2, 4, 8, 16],
    valeur: (c) => c.serie,
    chemin: (n) => `Travaillez ${n} semaines de suite`,
  },
  {
    id: 'examens',
    titre: 'Examens blancs',
    seuils: [1, 2, 3, 4],
    valeur: (c) => c.examens,
    chemin: (n) => `Passez ${n === 1 ? 'un examen blanc' : `${n} examens blancs`}`,
  },
  {
    id: 'note',
    titre: 'Note à un examen blanc',
    seuils: [10, 12, 14, 16],
    valeur: (c) => Math.floor(c.meilleureNote ?? 0),
    chemin: (n) => `Obtenez ${n} sur 20 à un examen blanc`,
  },
  {
    id: 'questions',
    titre: 'Questions du jour',
    seuils: [3, 21, 60, 180],
    valeur: (c) => c.questionsDuJour ?? 0,
    chemin: (n) => `Répondez à ${n} ${pluriel(n, 'question', 'questions')} du jour`,
  },
  // Vingt défis par jour depuis le 21/12 (quatre labos, cinq chacun) : le
  // platine demande plusieurs semaines de labo.
  {
    id: 'labo',
    titre: 'Défis du labo',
    seuils: [5, 25, 100, 300],
    valeur: (c) => c.defisLabo ?? 0,
    chemin: (n) => `Réussissez ${n === 1 ? 'un défi' : `${n} défis`} du labo`,
  },
]

/**
 * Le badge de la boutique, mis de côté le 20/12 avec la boutique elle-même
 * (masquée de l'interface, gardée dans le code). Le remettre dans `BADGES`
 * quand la boutique revient.
 */
export const BADGE_BOUTIQUE: Badge = {
  id: 'boutique',
  titre: 'Lots de la boutique',
  seuils: [1, 3, 5, 10],
  valeur: (c) => c.lotsBoutique,
  chemin: (n) => `Échangez vos points contre ${n === 1 ? 'un lot' : `${n} lots`}`,
}

export interface EtatDuBadge {
  id: string
  /** « Quiz terminés », suivi du niveau quand il y en a un. */
  titre: string
  /** La marche suivante, ou la phrase du platine. */
  pourLObtenir: string
  /** Au moins le bronze : gardé pour les applications d'avant les niveaux. */
  obtenu: boolean
  niveau: Niveau | null
  valeur: number
  /** Le seuil de la marche suivante ; nul au platine. */
  seuil: number | null
  seuils: number[]
  /** Les quatre paliers et leur tâche, pour la fenêtre du badge (21/12). */
  paliers: { niveau: Niveau; seuil: number; tache: string; atteint: boolean }[]
}

/** Le niveau atteint pour une valeur, ou nul sous le bronze. */
export function niveauAtteint(
  seuils: readonly number[],
  valeur: number,
): Niveau | null {
  let atteint: Niveau | null = null
  NIVEAUX.forEach((niveau, i) => {
    if (valeur >= seuils[i]!) atteint = niveau
  })
  return atteint
}

export function badgesDe(c: Compteurs): EtatDuBadge[] {
  return BADGES.map((badge) => {
    const valeur = badge.valeur(c)
    const niveau = niveauAtteint(badge.seuils, valeur)
    const rangSuivant = niveau === null ? 0 : NIVEAUX.indexOf(niveau) + 1
    const suivant = NIVEAUX[rangSuivant]
    const seuil = suivant ? badge.seuils[rangSuivant]! : null
    return {
      id: badge.id,
      titre: niveau ? `${badge.titre} · ${NOM_DU_NIVEAU[niveau]}` : badge.titre,
      pourLObtenir: suivant
        ? `${badge.chemin(seuil!)} pour ${AVEC_ARTICLE[suivant]}.`
        : 'Platine atteint : le plus haut niveau.',
      obtenu: niveau !== null,
      niveau,
      valeur,
      seuil,
      seuils: [...badge.seuils],
      paliers: NIVEAUX.map((n, i) => ({
        niveau: n,
        seuil: badge.seuils[i]!,
        tache: `${badge.chemin(badge.seuils[i]!)}.`,
        atteint: valeur >= badge.seuils[i]!,
      })),
    }
  })
}

/**
 * Les compteurs, depuis les lignes du grand livre de l'élève.
 *
 * Un quiz terminé y écrit `quiz:<quiz>:<compte>` une fois, une séance suivie
 * `seance:<séance>:<compte>` une fois : compter les références suffit.
 */
export function compterActivites(
  lignes: { reference: string | null; created_at: string }[],
  aujourdhui: Date,
): {
  seances: number
  quizTermines: number
  questionsDuJour: number
  defisLabo: number
  semainesActives: string[]
  cetteSemaine: number
} {
  const cetteSemaine = lundiDe(aujourdhui)
  const semaines = new Set<string>()
  let seances = 0
  let quizTermines = 0
  let questionsDuJour = 0
  let defisLabo = 0
  let dansLaSemaine = 0
  for (const ligne of lignes) {
    if (!estUneActivite(ligne.reference)) continue
    if (ligne.reference!.startsWith(QUESTION_DU_JOUR)) {
      semaines.add(lundiDe(new Date(ligne.created_at)))
      questionsDuJour += 1
      continue
    }
    if (ligne.reference!.startsWith(LABO)) {
      semaines.add(lundiDe(new Date(ligne.created_at)))
      defisLabo += 1
      continue
    }
    if (ligne.reference!.startsWith('seance:')) seances += 1
    else quizTermines += 1
    const semaine = lundiDe(new Date(ligne.created_at))
    semaines.add(semaine)
    if (semaine === cetteSemaine) dansLaSemaine += 1
  }
  return {
    seances,
    quizTermines,
    questionsDuJour,
    defisLabo,
    semainesActives: [...semaines].sort(),
    cetteSemaine: dansLaSemaine,
  }
}
