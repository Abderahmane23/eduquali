/**
 * D'où vient un visiteur, et qui l'a invité (19/12).
 *
 * Tiré de la revue marketing : comparer les canaux — WhatsApp, Facebook,
 * TikTok — sur des élèves actifs, et non sur des clics. Le premier passage
 * est retenu sur l'appareil : un lien `?ref=CODE` (un ami, un professeur, une
 * école) et un `?source=whatsapp`. À l'inscription, le serveur les rattache
 * au compte, une seule fois (`/parrainage/lier`).
 */
const CLE = 'eduquali.provenance'

export interface Provenance {
  code?: string
  source?: string
}

/** Retient la provenance de la première visite, sans écraser une plus ancienne. */
export function noterLaProvenance(adresse: string = window.location.search): void {
  try {
    const q = new URLSearchParams(adresse)
    const code = q.get('ref')?.trim().slice(0, 20) || undefined
    const source =
      (q.get('source') ?? q.get('utm_source') ?? q.get('via'))?.trim().toLowerCase().slice(0, 40)
      || undefined
    if (!code && !source) return
    const avant = lireLaProvenance()
    const suite: Provenance = { code: avant.code ?? code, source: avant.source ?? source }
    localStorage.setItem(CLE, JSON.stringify(suite))
  } catch {
    // Sans stockage, la provenance se perd : l'inscription n'en dépend pas.
  }
}

export function lireLaProvenance(): Provenance {
  try {
    const brut = localStorage.getItem(CLE)
    return brut ? (JSON.parse(brut) as Provenance) : {}
  } catch {
    return {}
  }
}

export function oublierLaProvenance(): void {
  try {
    localStorage.removeItem(CLE)
  } catch {
    // rien à oublier
  }
}
