/**
 * Les fiches tirées d'un cours (21/12, lot 3).
 *
 * L'élève envoie une photo de cahier, un PDF ou un texte collé ; l'assistant
 * en tire une carte mentale, des fiches recto-verso, un QCM et un résumé.
 *
 * Ce fichier ne parle pas au modèle : il donne la forme attendue
 * (`SCHEMA_FICHES`) et relit ce qui revient (`lireLesFiches`). Le schéma
 * garantit la forme ; la relecture garantit les bornes — une carte à douze
 * branches ou une question à une seule réponse ne passent pas.
 */

export const FICHES_PAR_JOUR = 5

/** Les pièces acceptées : une photo, ou un PDF. */
export const PIECES_DE_COURS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const

export const SCHEMA_FICHES = {
  type: 'object',
  properties: {
    lisible: { type: 'boolean' },
    titre: { type: 'string' },
    matiere: { type: 'string' },
    resume: { type: 'string' },
    carte: {
      type: 'object',
      properties: {
        centre: { type: 'string' },
        branches: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              titre: { type: 'string' },
              idees: { type: 'array', items: { type: 'string' } },
            },
            required: ['titre', 'idees'],
          },
        },
      },
      required: ['centre', 'branches'],
    },
    fiches: {
      type: 'array',
      items: {
        type: 'object',
        properties: { recto: { type: 'string' }, verso: { type: 'string' } },
        required: ['recto', 'verso'],
      },
    },
    qcm: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          reponses: { type: 'array', items: { type: 'string' } },
          juste: { type: 'integer' },
          explication: { type: 'string' },
        },
        required: ['question', 'reponses', 'juste', 'explication'],
      },
    },
  },
  required: ['lisible', 'titre', 'matiere', 'resume', 'carte', 'fiches', 'qcm'],
}

export interface ContenuDesFiches {
  titre: string
  matiere: string
  resume: string
  carte: { centre: string; branches: { titre: string; idees: string[] }[] }
  fiches: { recto: string; verso: string }[]
  qcm: { question: string; reponses: string[]; juste: number; explication: string }[]
}

const texte = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''

const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/**
 * Relit la réponse du modèle. Nul quand le document n'était pas un cours
 * lisible, ou quand il manque de quoi réviser : mieux vaut le dire que de
 * ranger dans la Biblio une carte vide.
 */
export function lireLesFiches(brut: Record<string, unknown>): ContenuDesFiches | null {
  if (brut.lisible === false) return null
  const carte = (brut.carte ?? {}) as Record<string, unknown>
  const branches = liste(carte.branches)
    .map((b) => {
      const o = (b ?? {}) as Record<string, unknown>
      return {
        titre: texte(o.titre, 40),
        idees: liste(o.idees).map((i) => texte(i, 140)).filter(Boolean).slice(0, 4),
      }
    })
    .filter((b) => b.titre && b.idees.length > 0)
    .slice(0, 6)
  const fiches = liste(brut.fiches)
    .map((f) => {
      const o = (f ?? {}) as Record<string, unknown>
      return { recto: texte(o.recto, 200), verso: texte(o.verso, 400) }
    })
    .filter((f) => f.recto && f.verso)
    .slice(0, 12)
  const qcm = liste(brut.qcm)
    .map((q) => {
      const o = (q ?? {}) as Record<string, unknown>
      const reponses = liste(o.reponses).map((r) => texte(r, 160)).filter(Boolean).slice(0, 5)
      const juste = Number(o.juste)
      return {
        question: texte(o.question, 300),
        reponses,
        juste,
        explication: texte(o.explication, 400),
      }
    })
    .filter(
      (q) => q.question && q.reponses.length >= 2 && Number.isInteger(q.juste)
        && q.juste >= 0 && q.juste < q.reponses.length
        && new Set(q.reponses.map((r) => r.toLowerCase())).size === q.reponses.length,
    )
    .slice(0, 10)
  const contenu: ContenuDesFiches = {
    titre: texte(brut.titre, 80) || 'Mon cours',
    matiere: texte(brut.matiere, 40),
    resume: typeof brut.resume === 'string' ? brut.resume.trim().slice(0, 2500) : '',
    carte: { centre: texte(carte.centre, 40) || texte(brut.titre, 40), branches },
    fiches,
    qcm,
  }
  if (!contenu.resume || branches.length < 3 || fiches.length < 4 || qcm.length < 3) return null
  return contenu
}
