/**
 * Les réponses de « Compléter mon profil » qu'un professeur donne sur le site
 * (19/12).
 *
 * Le parcours du site posait quatre questions — ce qu'il cherche (cours à
 * domicile, poste en établissement), s'il peut déménager, ses heures pour un
 * établissement, ses heures à domicile — et n'en gardait aucune : seules les
 * matières et les classes partaient. Le professeur répondait, voyait
 * « enregistré », et sa fiche restait vide. Les colonnes existent depuis 0026
 * et le téléphone les remplit déjà par la synchronisation.
 *
 * Cette fonction ne garde que ce qui est valide, et seulement ce qui est
 * envoyé : une réponse absente ne remet pas une colonne à zéro.
 */

const JOURS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const
const MOMENTS = ['MORNING', 'AFTERNOON', 'EVENING'] as const
const PLAGE = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/

/** Au plus quatre plages par jour : au-delà, ce n'est plus une réponse. */
const PLAGES_PAR_JOUR = 4

type Heures = Record<string, string[]>

export interface ColonnesDesPreferences {
  service_types?: string
  mobility?: string | null
  tutoring_hours?: string
  tutoring_days?: string
  tutoring_slots?: string
  work_hours?: string
}

function minutes(h: string, m: string): number {
  return Number(h) * 60 + Number(m)
}

/** Une plage « 08:00-12:00 » ou un moment « MORNING » ; rien d'autre. */
export function creneauValide(creneau: unknown): creneau is string {
  if (typeof creneau !== 'string') return false
  if ((MOMENTS as readonly string[]).includes(creneau)) return true
  const p = PLAGE.exec(creneau)
  if (!p) return false
  const debut = minutes(p[1], p[2])
  const fin = minutes(p[3], p[4])
  return Number(p[2]) < 60 && Number(p[4]) < 60 && debut < fin && fin <= 24 * 60
}

/**
 * Les moments couverts par une plage : le matin avant midi, l'après-midi
 * entre midi et 18 h, le soir après. Les colonnes plates (`tutoring_slots`)
 * sont lues par l'écran de disponibilité et les offres : on les dérive.
 */
export function momentsDe(creneau: string): string[] {
  if ((MOMENTS as readonly string[]).includes(creneau)) return [creneau]
  const p = PLAGE.exec(creneau)
  if (!p) return []
  const debut = minutes(p[1], p[2])
  const fin = minutes(p[3], p[4])
  const midi = 12 * 60
  const soir = 18 * 60
  const moments: string[] = []
  if (debut < midi) moments.push('MORNING')
  if (debut < soir && fin > midi) moments.push('AFTERNOON')
  if (fin > soir) moments.push('EVENING')
  return moments
}

function heuresPropres(brut: unknown): Heures {
  const propres: Heures = {}
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return propres
  for (const jour of JOURS) {
    const valeur = (brut as Record<string, unknown>)[jour]
    if (!Array.isArray(valeur)) continue
    const valides = [...new Set(valeur.filter(creneauValide))].slice(0, PLAGES_PAR_JOUR)
    if (valides.length > 0) propres[jour] = valides
  }
  return propres
}

export function colonnesDesPreferences(corps: unknown): ColonnesDesPreferences {
  const c = (corps && typeof corps === 'object' ? corps : {}) as Record<string, unknown>
  const colonnes: ColonnesDesPreferences = {}

  if (Array.isArray(c.serviceTypes)) {
    colonnes.service_types = [
      ...new Set(c.serviceTypes.filter((t) => t === 'HOME' || t === 'FULL_TIME')),
    ].join(',')
  }

  if ('mobility' in c) {
    colonnes.mobility = c.mobility === 'STAY' || c.mobility === 'MOVE' ? c.mobility : null
  }

  if ('tutoringHours' in c) {
    const heures = heuresPropres(c.tutoringHours)
    colonnes.tutoring_hours = JSON.stringify(heures)
    colonnes.tutoring_days = Object.keys(heures).join(',')
    const moments = new Set(Object.values(heures).flat().flatMap(momentsDe))
    colonnes.tutoring_slots = MOMENTS.filter((m) => moments.has(m)).join(',')
  }

  if ('workHours' in c) {
    colonnes.work_hours = JSON.stringify(heuresPropres(c.workHours))
  }

  return colonnes
}
