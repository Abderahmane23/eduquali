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
      || reference.startsWith(QUESTION_DU_JOUR))
}

/**
 * La question du jour (20/12, migration 0099) compte dans la SÉRIE de la
 * semaine, et dans elle seule : ni dans l'objectif, ni dans les compteurs des
 * badges. Dix secondes ne valent pas un quiz terminé.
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
}

interface Badge {
  id: string
  titre: string
  /** Ce qu'il faut faire pour l'obtenir : un badge manquant dit le chemin. */
  pourLObtenir: string
  obtenu: (c: Compteurs) => boolean
}

/** Huit badges, sur des étapes réelles. Pas un de plus. */
export const BADGES: readonly Badge[] = [
  {
    id: 'premiere-seance',
    titre: 'Première séance suivie',
    pourLObtenir: 'Suivez une séance en direct.',
    obtenu: (c) => c.seances >= 1,
  },
  {
    id: 'cinq-seances',
    titre: '5 séances suivies',
    pourLObtenir: 'Suivez 5 séances en direct.',
    obtenu: (c) => c.seances >= 5,
  },
  {
    id: 'premier-quiz',
    titre: 'Premier quiz terminé',
    pourLObtenir: 'Terminez un quiz.',
    obtenu: (c) => c.quizTermines >= 1,
  },
  {
    id: 'dix-quiz',
    titre: '10 quiz terminés',
    pourLObtenir: 'Terminez 10 quiz.',
    obtenu: (c) => c.quizTermines >= 10,
  },
  {
    id: 'quatre-semaines',
    titre: '4 semaines de suite',
    pourLObtenir: 'Travaillez 4 semaines de suite.',
    obtenu: (c) => c.serie >= 4,
  },
  {
    id: 'premier-examen',
    titre: 'Premier examen blanc',
    pourLObtenir: 'Passez un examen blanc.',
    obtenu: (c) => c.examens >= 1,
  },
  {
    id: 'moyenne-examen',
    titre: 'La moyenne à un examen blanc',
    pourLObtenir: 'Obtenez 10 sur 20 à un examen blanc.',
    obtenu: (c) => (c.meilleureNote ?? 0) >= 10,
  },
  {
    id: 'sept-questions',
    titre: '7 questions du jour',
    pourLObtenir: 'Répondez à 7 questions du jour.',
    obtenu: (c) => (c.questionsDuJour ?? 0) >= 7,
  },
]

/**
 * Le badge de la boutique, mis de côté le 20/12 avec la boutique elle-même
 * (masquée de l'interface, gardée dans le code). Le remettre dans `BADGES`
 * quand la boutique revient.
 */
export const BADGE_BOUTIQUE: Badge = {
  id: 'premier-lot',
  titre: 'Premier lot de la boutique',
  pourLObtenir: 'Échangez vos points contre un lot.',
  obtenu: (c) => c.lotsBoutique >= 1,
}

export function badgesDe(c: Compteurs): {
  id: string
  titre: string
  pourLObtenir: string
  obtenu: boolean
}[] {
  return BADGES.map((badge) => ({
    id: badge.id,
    titre: badge.titre,
    pourLObtenir: badge.pourLObtenir,
    obtenu: badge.obtenu(c),
  }))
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
  semainesActives: string[]
  cetteSemaine: number
} {
  const cetteSemaine = lundiDe(aujourdhui)
  const semaines = new Set<string>()
  let seances = 0
  let quizTermines = 0
  let questionsDuJour = 0
  let dansLaSemaine = 0
  for (const ligne of lignes) {
    if (!estUneActivite(ligne.reference)) continue
    if (ligne.reference!.startsWith(QUESTION_DU_JOUR)) {
      semaines.add(lundiDe(new Date(ligne.created_at)))
      questionsDuJour += 1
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
    semainesActives: [...semaines].sort(),
    cetteSemaine: dansLaSemaine,
  }
}
