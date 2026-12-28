/**
 * Les créneaux des cours en direct.
 *
 * Lus dans `/data/scheduling/slots.json`, que `shared/onboarding/sync.mjs`
 * recopie depuis `shared/scheduling/slots.json` — la même source que le
 * serveur. Ce fichier ne redéfinit donc aucun horaire : il les charge.
 *
 * C'est délibéré. Six créneaux recopiés ici finiraient par différer de ceux du
 * serveur, et le défaut se verrait au moment où un professeur choisirait un
 * créneau que le générateur refuse — c'est-à-dire sans message et sans séance.
 */

export type Weekday = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN'

export interface Slot {
  id: string
  label: string
  days: Weekday[]
  start: string
  end: string
}

export interface SlotGrid {
  sessionMinutes: number
  /**
   * Jusqu'où une date écrite est acceptée, en jours.
   *
   * Lue ici et non écrite en dur parce que le serveur la lit dans **le même
   * fichier** (`HORIZON_JOURS`). Deux valeurs différentes donneraient un
   * champ qui accepte une date que le serveur refuse : un refus après le
   * clic, quand on avait de quoi le dire avant.
   */
  horizonDays: number
  slots: Slot[]
  weekdayLabels: Record<string, string>
}

let cache: SlotGrid | undefined

/** Charge la grille une fois, puis la rend depuis le cache. */
export async function loadSlots(): Promise<SlotGrid> {
  if (cache) return cache
  const reponse = await fetch('/data/scheduling/slots.json')
  if (!reponse.ok) throw new Error('Grille des créneaux introuvable.')
  cache = (await reponse.json()) as SlotGrid
  return cache
}

/** L'ordre des jours de la semaine, lundi d'abord. */
export const WEEK_ORDER: Weekday[] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
]

const JS_TO_CODE: Weekday[] = [
  'SUN',
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
]

/**
 * Le jour d'une date, dans le code de la grille.
 *
 * Lu en UTC parce que la Guinée est à UTC+0 toute l'année, sans heure d'été :
 * c'est l'hypothèse qui permet de lire une heure locale sans bibliothèque de
 * fuseaux, et elle est écrite ici parce qu'elle cesserait d'être vraie le jour
 * d'une ouverture ailleurs.
 */
export function weekdayOf(date: Date): Weekday {
  return JS_TO_CODE[date.getUTCDay()]
}

/** « jeudi 9 octobre », pour un titre de groupe. */
export function longDayLabel(date: Date, labels: Record<string, string>): string {
  const jour = labels[weekdayOf(date)] ?? ''
  const mois = [
    'janvier',
    'février',
    'mars',
    'avril',
    'mai',
    'juin',
    'juillet',
    'août',
    'septembre',
    'octobre',
    'novembre',
    'décembre',
  ][date.getUTCMonth()]
  return `${jour.toLowerCase()} ${date.getUTCDate()} ${mois}`
}

/** « 18 h 00 », l'heure locale guinéenne. */
export function timeLabel(date: Date): string {
  const heures = date.getUTCHours()
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  return `${heures} h ${minutes}`
}

/**
 * Regroupe des éléments datés par jour, dans l'ordre du temps.
 *
 * Une grille se lit par journée — « jeudi, deux cours » — et non comme une
 * liste de dates à décoder une par une.
 */
export function groupByDay<T>(
  items: T[],
  dateOf: (item: T) => Date,
): { day: Date; items: T[] }[] {
  const paquets = new Map<string, { day: Date; items: T[] }>()

  for (const item of items) {
    const date = dateOf(item)
    const cle = date.toISOString().slice(0, 10)
    const paquet = paquets.get(cle) ?? { day: date, items: [] }
    paquet.items.push(item)
    paquets.set(cle, paquet)
  }

  return [...paquets.values()].sort(
    (a, b) => a.day.getTime() - b.day.getTime(),
  )
}

/**
 * --- La date et l'heure écrites (28/10) --------------------------------
 *
 * Depuis le 28/10, un professeur n'est plus obligé de piocher dans les six
 * plages : il écrit une date et une heure, et le créneau du cours s'écrit
 * `'2026-11-03T18:30'`. Le serveur accepte les trois formes dans la même
 * colonne (`scheduling.ts`, `lireInstant`).
 *
 * **Ce module ne valide rien.** Il compose et il nomme ; c'est le serveur qui
 * refuse, et lui seul. Écrire ici une deuxième fois les règles — le passé,
 * l'horizon, le 31 février — donnerait deux jugements à maintenir, et le
 * jour où ils divergeraient le formulaire dirait oui et le serveur non.
 *
 * La seule chose que le formulaire juge, c'est ce qu'il peut dire **avant**
 * le clic : une date passée. Et c'est de l'arithmétique sur deux instants,
 * pas une relecture de la règle.
 */

/** `('2026-11-03', '18:30')` → `'2026-11-03T18:30'`. */
export function instantDe(jour: string, heure: string): string {
  return `${jour}T${heure}`
}

/**
 * L'instant qu'un créneau écrit désigne, ou `null`.
 *
 * Le `Z` final n'est pas décoratif : **la Guinée est à UTC+0 toute
 * l'année**, donc « 18 h 30 à Conakry » est « 18 h 30 UTC ». Sans lui,
 * `new Date('2026-11-03T18:30')` serait lu dans le fuseau **du navigateur** —
 * celui du professeur, qui n'a aucune raison d'être celui du serveur. Le
 * cours ne commencerait pas à l'heure annoncée, et rien ne le signalerait.
 */
export function instantVers(brut: string): Date | null {
  const coupe = brut.indexOf('T')
  if (coupe < 0) return null

  const date = new Date(`${brut.slice(0, coupe)}T${brut.slice(coupe + 1)}:00.000Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** « 18:30 » et 90 minutes → « 20 h 00 » : l'heure de fin d'une séance (28/12). */
export function finDeSeance(heure: string, minutes: number): string {
  const [h, m] = heure.split(':').map((x) => Number.parseInt(x, 10))
  if (Number.isNaN(h) || Number.isNaN(m)) return ''
  const total = (h * 60 + m + minutes) % (24 * 60)
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}`
}

/** `'2026-11-03T18:30'` → « mardi 3 novembre, 18 h 30 ». */
export function labelInstant(
  brut: string,
  labels: Record<string, string>,
): string {
  const date = instantVers(brut)
  if (!date) return brut
  return `${longDayLabel(date, labels)}, ${timeLabel(date)}`
}

/** `'2026-11-03'`, la date du jour à Conakry. Sert de plancher au champ. */
export function jourISO(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

/** La date la plus lointaine qu'un champ accepte, à `horizonDays` d'ici. */
export function jourLimite(horizonDays: number, depuis: Date = new Date()): string {
  return jourISO(new Date(depuis.getTime() + horizonDays * 24 * 60 * 60 * 1000))
}
