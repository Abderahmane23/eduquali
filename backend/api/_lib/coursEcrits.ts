import { z } from 'zod'

/**
 * Les cours écrits des professeurs et des établissements (31/12, 0138) :
 * leur forme, leur durée de lecture et qui les lit. Pur, pour être testé
 * sans la base ; les routes sont dans `[[...route]].ts`.
 */

export const NIVEAUX_DES_COURS = ['7e', '8e', '9e', '10e', '11e', '12e', 'terminale-se', 'terminale-sm', 'terminale-ss'] as const

export const coursEcritSchema = z.object({
  titre: z.string().trim().min(1).max(160),
  resume: z.string().trim().max(300).optional(),
  matiere: z.string().trim().min(1).max(40),
  niveau: z.enum(NIVEAUX_DES_COURS),
  visibilite: z.enum(['PRIVE', 'PUBLIC']).default('PRIVE'),
  contenu: z.object({
    sections: z
      .array(
        z.object({
          titre: z.string().trim().min(1).max(160),
          paragraphes: z.array(z.string().trim().min(1).max(1500)).min(1).max(30),
        }),
      )
      .min(1)
      .max(15),
    aRetenir: z.array(z.string().trim().min(1).max(300)).max(8).default([]),
    exercices: z
      .array(
        z.object({
          question: z.string().trim().min(1).max(400),
          choix: z.array(z.string().trim().min(1).max(200)).min(3).max(4),
          bonne: z.number().int().min(0).max(3),
          explication: z.string().trim().min(1).max(600),
        }).refine((e) => e.bonne < e.choix.length, { message: 'La bonne réponse doit être l’un des choix.' }),
      )
      .max(12)
      .default([]),
  }),
}).strict()

/** Les minutes de lecture : 180 mots par minute, trois au moins. */
export function dureeDeLecture(contenu: z.infer<typeof coursEcritSchema>['contenu']): number {
  const mots = contenu.sections
    .flatMap((s) => [s.titre, ...s.paragraphes])
    .concat(contenu.aRetenir)
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length
  return Math.min(120, Math.max(3, Math.round(mots / 180)))
}

/** Un identifiant sûr dans un filtre `or` : ceux de la base, rien d'autre. */
/** L'identifiant d'un cours écrit : un uuid, sinon la base répond par une erreur. */
export const estUnCoursEcrit = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

/**
 * Ce que l'auteur lit quand le cours est refusé. Zod parle anglais ; seule
 * la règle écrite ici (la bonne réponse) a une phrase à elle.
 */
export function motifDuRefus(issues: { code: string; message: string }[]): string {
  const propre = issues.find((i) => i.code === 'custom')
  return propre?.message ?? 'Ce cours est incomplet : vérifiez le titre, les sections et les questions.'
}

export const idSur = (v: string) => /^[A-Za-z0-9_-]{1,64}$/.test(v)

export function filtreDesCoursVisibles(userId: string, portes: { institutions: string[]; professeurs: string[] }): string {
  const conditions = ['visibilite.eq.PUBLIC']
  if (idSur(userId)) conditions.push(`auteur_id.eq.${userId}`)
  const ecoles = portes.institutions.filter(idSur)
  const profs = portes.professeurs.filter(idSur)
  if (ecoles.length) conditions.push(`institution_id.in.(${ecoles.join(',')})`)
  if (profs.length) conditions.push(`teacher_id.in.(${profs.join(',')})`)
  return conditions.join(',')
}
