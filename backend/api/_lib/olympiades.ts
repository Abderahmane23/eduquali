/**
 * Les Olympiades EduQuali (20/12) : compétition, entraide et récit.
 *
 * --- La règle, en une phrase ------------------------------------------------
 *
 * Chaque semaine, une épreuve par examen (BEPC, BAC). Une équipe marque si
 * 8 élèves sur 10 au moins l'ont terminée — le relais — et son score est la
 * moyenne de leurs notes. La compétition est entre les équipes ; l'entraide
 * est dans l'équipe, parce qu'un élève qui ne passe pas l'épreuve fait perdre
 * tout le monde. C'est la combinaison que la recherche trouve la plus
 * efficace (Sailer et Homner, 2020).
 *
 * --- Le récit : le tour de Guinée --------------------------------------------
 *
 * Une saison est une route de vingt villes, de Conakry à Nzérékoré. Chaque
 * semaine où son relais est complet, l'équipe avance d'une ville. Rien n'est
 * dit des villes elles-mêmes : un récit n'a pas besoin d'inventer des faits.
 *
 * --- Les équipes -------------------------------------------------------------
 *
 * La classe, quand l'école est inscrite à la saison. Sinon la ville de
 * l'élève : « Indépendants de Kindia ». Une équipe de moins de cinq élèves
 * court, mais ne prend pas de médaille : à deux, le relais serait trop facile.
 *
 * Nom « Olympiades », jamais « JO » ni « olympique » : ce sont des marques
 * protégées, et les « JO éducatifs » sont l'événement d'un autre organisateur.
 *
 * Fonctions pures.
 */

import type { Examen } from './examens.ts'

/** 8 élèves sur 10. Un nombre et non un pourcentage : il se dit à voix haute. */
export const RELAIS = { sur: 10, au_moins: 8 } as const

/** En dessous, l'équipe court sans médaille. */
export const MEMBRES_MINIMUM = 5

/*
 * --- Conakry d'abord, dix élèves par école (25/12) ----------------------
 *
 * Décision du propriétaire : la saison 1 ne couvre que la ville de Conakry,
 * et chaque établissement inscrit EXACTEMENT dix de ses élèves. Ces dix
 * forment son équipe. Il n'y a plus d'équipe de ville cette saison : un
 * élève sans école s'entraîne sur les épreuves, sans marquer.
 *
 * La ville d'une école est écrite à la main : « Conakry », ou l'une de ses
 * treize communes (géographie officielle, `shared/geography/guinea.json`).
 */
export const ELEVES_PAR_ECOLE = 10

export const COMMUNES_DE_CONAKRY: readonly string[] = [
  'Kaloum', 'Matoto', 'Gbéssia', 'Tombolia', 'Ratoma', 'Sonfonia', 'Lambanyi',
  'Dixinn', 'Matam', 'Kagbelen', 'Sanoyah', 'Manéah', 'Kassa',
]

/** L'école est-elle à Conakry ? La ville, ou l'une de ses communes, dans le texte. */
export function aConakry(...lieux: (string | null | undefined)[]): boolean {
  const cles = new Set(['conakry', ...COMMUNES_DE_CONAKRY.map((c) => cleDeVille(c))])
  return lieux.some((lieu) => cleDeVille(lieu).split('-').some((mot, i, mots) => cles.has(mot) || cles.has(mots.slice(i).join('-'))))
}

/** L'équipe d'une école : ses dix élèves, sous son nom. */
export function equipeDeLEcole(ecoleId: string, ecoleNom: string | null | undefined): Equipe {
  return { cle: `ecole:${ecoleId}`, nom: (ecoleNom ?? '').trim() || 'Une école', ecoleId, ecoleNom: ecoleNom ?? null }
}

export const TOUR_DE_GUINEE: readonly string[] = [
  'Conakry', 'Dubréka', 'Coyah', 'Kindia', 'Mamou',
  'Dalaba', 'Pita', 'Labé', 'Tougué', 'Dinguiraye',
  'Dabola', 'Faranah', 'Kouroussa', 'Siguiri', 'Kankan',
  'Kérouané', 'Kissidougou', 'Guéckédou', 'Macenta', 'Nzérékoré',
]

export interface Equipe {
  cle: string
  nom: string
  /** L'école, pour le tableau des écoles. Nulle pour une équipe de ville. */
  ecoleId: string | null
  ecoleNom: string | null
}

/** Sans accents, en minuscules : « Kérouané » et « kerouane » sont une ville. */
export function cleDeVille(ville: string | null | undefined): string {
  const nette = (ville ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '')
  return nette || 'guinee'
}

export function equipeDe(eleve: {
  classeId?: string | null
  classeNom?: string | null
  ecoleId?: string | null
  ecoleNom?: string | null
  ville?: string | null
}): Equipe {
  if (eleve.classeId && eleve.ecoleId) {
    return {
      cle: `classe:${eleve.classeId}`,
      nom: [eleve.classeNom, eleve.ecoleNom].filter(Boolean).join(' · ') || 'Une classe',
      ecoleId: eleve.ecoleId,
      ecoleNom: eleve.ecoleNom ?? null,
    }
  }
  const ville = (eleve.ville ?? '').trim()
  return {
    cle: `ville:${cleDeVille(ville)}`,
    nom: ville ? `Indépendants de ${ville}` : 'Indépendants',
    ecoleId: null,
    ecoleNom: null,
  }
}

/**
 * Les équipes de ville : quinze élèves au plus (20/12).
 *
 * « Indépendants de Conakry » aurait compté des centaines d'élèves, et 8 sur
 * 10 n'y auraient jamais été atteints. Les élèves sans école inscrite sont
 * donc répartis par ville et par examen, dans l'ordre de leur inscription :
 * un nouveau rejoint la dernière équipe, et les équipes existantes ne bougent
 * pas d'une semaine à l'autre.
 */
export const TAILLE_EQUIPE_DE_VILLE = 15

export function equipeDeVille(
  ville: string | null | undefined,
  examen: string,
  /** Le rang de l'élève parmi ceux de sa ville et de son examen (0, 1, 2…). */
  rang: number,
  /** Combien ils sont en tout dans cette ville, pour cet examen. */
  total: number,
): Equipe {
  const nette = (ville ?? '').trim()
  const numero = Math.floor(rang / TAILLE_EQUIPE_DE_VILLE) + 1
  const plusieurs = total > TAILLE_EQUIPE_DE_VILLE
  const nom = nette ? `Indépendants de ${nette}` : 'Indépendants'
  return {
    cle: `ville:${cleDeVille(nette)}:${examen}:${numero}`,
    nom: plusieurs ? `${nom} · équipe ${numero}` : nom,
    ecoleId: null,
    ecoleNom: null,
  }
}

/**
 * La fenêtre où l'on propose aux élèves de participer (20/12) : des sept
 * jours qui précèdent le début de la saison jusqu'à la fin de sa première
 * semaine — un élève qui ne se connecte qu'après le lundi n'est pas exclu.
 */
export function fenetreDInscription(debut: string, maintenant: Date): boolean {
  const d = Date.parse(`${debut}T00:00:00Z`)
  if (Number.isNaN(d)) return false
  const t = maintenant.getTime()
  const jour = 24 * 3_600_000
  return t >= d - 7 * jour && t < d + 7 * jour
}

/** L'épreuve d'une semaine s'ouvre le lundi à 0 h et ferme le dimanche soir. */
export function dansLaSemaine(semaine: string, maintenant: Date): boolean {
  const debut = Date.parse(`${semaine}T00:00:00Z`)
  if (Number.isNaN(debut)) return false
  const t = maintenant.getTime()
  return t >= debut && t < debut + 7 * 24 * 3_600_000
}

export function relaisComplet(participants: number, membres: number): boolean {
  if (membres <= 0) return false
  return participants * RELAIS.sur >= membres * RELAIS.au_moins
}

export type Medaille = 'OR' | 'ARGENT' | 'BRONZE'
const MEDAILLES: Medaille[] = ['OR', 'ARGENT', 'BRONZE']

export interface ResultatDEquipe {
  equipe: Equipe
  membres: number
  participants: number
  relais: boolean
  /** La moyenne sur 20 des participants, ou nulle sans relais. */
  moyenne: number | null
  medaille: Medaille | null
}

/**
 * Le résultat d'une épreuve.
 *
 * `membres` : les comptes de chaque équipe qui préparent cet examen.
 * `notes` : la note sur 20 de chaque élève qui a TERMINÉ l'épreuve.
 */
export function resultatsDEpreuve(
  equipes: Map<string, { equipe: Equipe; membres: string[] }>,
  notes: Map<string, number>,
): ResultatDEquipe[] {
  const lignes: ResultatDEquipe[] = []
  for (const { equipe, membres } of equipes.values()) {
    const faites = membres.map((m) => notes.get(m)).filter((n): n is number => typeof n === 'number')
    const relais = relaisComplet(faites.length, membres.length)
    const moyenne = relais && faites.length > 0
      ? Math.round((faites.reduce((a, b) => a + b, 0) / faites.length) * 10) / 10
      : null
    lignes.push({
      equipe,
      membres: membres.length,
      participants: faites.length,
      relais,
      moyenne,
      medaille: null,
    })
  }

  lignes.sort((a, b) =>
    (b.moyenne ?? -1) - (a.moyenne ?? -1)
    || b.participants - a.participants
    || a.equipe.nom.localeCompare(b.equipe.nom, 'fr'))

  let rang = 0
  for (const ligne of lignes) {
    if (rang >= MEDAILLES.length) break
    if (ligne.moyenne === null || ligne.membres < MEMBRES_MINIMUM) continue
    ligne.medaille = MEDAILLES[rang]
    rang += 1
  }
  return lignes
}

export interface LigneDuTableau {
  cle: string
  nom: string
  or: number
  argent: number
  bronze: number
  /** Les semaines de relais complet : la ville atteinte sur le tour. */
  etapes: number
  ville: string
}

/** La ville atteinte après `etapes` relais complets. */
export function villeDuTour(etapes: number): string {
  return TOUR_DE_GUINEE[Math.max(0, Math.min(etapes, TOUR_DE_GUINEE.length - 1))]
}

/** Le tableau des médailles : l'or d'abord, puis l'argent, puis le bronze. */
export function tableauDesMedailles(
  epreuves: ResultatDEquipe[][],
  parEcole = false,
): LigneDuTableau[] {
  const lignes = new Map<string, LigneDuTableau>()
  for (const resultats of epreuves) {
    for (const r of resultats) {
      if (parEcole && !r.equipe.ecoleId) continue
      const cle = parEcole ? `ecole:${r.equipe.ecoleId}` : r.equipe.cle
      const nom = parEcole ? (r.equipe.ecoleNom ?? 'Une école') : r.equipe.nom
      const ligne = lignes.get(cle)
        ?? { cle, nom, or: 0, argent: 0, bronze: 0, etapes: 0, ville: TOUR_DE_GUINEE[0] }
      if (r.medaille === 'OR') ligne.or += 1
      if (r.medaille === 'ARGENT') ligne.argent += 1
      if (r.medaille === 'BRONZE') ligne.bronze += 1
      if (r.relais && !parEcole) ligne.etapes += 1
      lignes.set(cle, ligne)
    }
  }
  const tableau = [...lignes.values()].map((l) => ({ ...l, ville: villeDuTour(l.etapes) }))
  tableau.sort((a, b) =>
    b.or - a.or || b.argent - a.argent || b.bronze - a.bronze
    || b.etapes - a.etapes || a.nom.localeCompare(b.nom, 'fr'))
  return tableau
}

/** La semaine de la saison (1 à 20), ou nulle hors saison. */
export function semaineDeLaSaison(debut: string, fin: string, maintenant: Date): number | null {
  const t = maintenant.getTime()
  const d = Date.parse(`${debut}T00:00:00Z`)
  const f = Date.parse(`${fin}T23:59:59Z`)
  if (Number.isNaN(d) || Number.isNaN(f) || t < d || t > f) return null
  return Math.floor((t - d) / (7 * 24 * 3_600_000)) + 1
}

/** Les niveaux qui préparent chaque examen, pour compter les membres. */
export const NIVEAUX_DE_L_EXAMEN: Record<Examen, readonly string[]> = {
  BEPC: ['lvl_9', 'lvl_10'],
  BAC: ['lvl_12', 'lvl_terminale'],
}
