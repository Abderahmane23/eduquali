/**
 * Le tarif d'un professeur, tel que sa carte l'annonce (19/12).
 *
 * La liste des professeurs ne montrait aucun prix : une famille devait ouvrir
 * chaque fiche, puis écrire, pour savoir si elle pouvait se le permettre. Le
 * prix vit dans les offres (`tutoring_services`), et un professeur peut en
 * avoir plusieurs : la carte dit du plus bas au plus haut.
 *
 * Une offre sans plancher, à zéro, ou dont le plafond est sous le plancher ne
 * compte pas : `hourlyRange` côté site les refuse aussi, et inverser les
 * bornes ferait annoncer un tarif que le professeur n'a jamais écrit.
 */
export interface OffreTarifee {
  teacher_id: string
  hourly_rate: number | null
  hourly_rate_max: number | null
}

export interface TarifDeCarte {
  min: number
  /** Absent quand toutes les offres disent le même prix. */
  max: number | null
}

export function tarifsParProfesseur(
  offres: readonly OffreTarifee[],
): Map<string, TarifDeCarte> {
  const bornes = new Map<string, { min: number; max: number }>()
  for (const o of offres) {
    const bas = o.hourly_rate
    if (bas == null || bas <= 0) continue
    if (o.hourly_rate_max != null && o.hourly_rate_max < bas) continue
    const haut = o.hourly_rate_max ?? bas
    const deja = bornes.get(o.teacher_id)
    if (deja) {
      deja.min = Math.min(deja.min, bas)
      deja.max = Math.max(deja.max, haut)
    } else {
      bornes.set(o.teacher_id, { min: bas, max: haut })
    }
  }
  const tarifs = new Map<string, TarifDeCarte>()
  for (const [id, b] of bornes) {
    tarifs.set(id, { min: b.min, max: b.max === b.min ? null : b.max })
  }
  return tarifs
}
