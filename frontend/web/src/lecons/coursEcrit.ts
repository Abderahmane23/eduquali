import type { NouveauCoursEcrit } from '../api/server'

/**
 * Le formulaire d'un cours écrit, mis à la forme que le serveur accepte
 * (31/12). Pur, pour être testé sans l'écran.
 */

export interface SectionSaisie {
  titre: string
  texte: string
}

export interface ExerciceSaisi {
  question: string
  choix: [string, string, string, string]
  bonne: number
  explication: string
}

export const sectionVide = (): SectionSaisie => ({ titre: '', texte: '' })
export const exerciceVide = (): ExerciceSaisi => ({ question: '', choix: ['', '', '', ''], bonne: 0, explication: '' })

/** Le serveur refuse un paragraphe de plus de 1 500 signes : on coupe aux fins de phrase. */
const LONGUEUR_D_UN_PARAGRAPHE = 1400

function couperLeParagraphe(p: string): string[] {
  if (p.length <= LONGUEUR_D_UN_PARAGRAPHE) return [p]
  const morceaux: string[] = []
  let courant = ''
  for (const phrase of p.split(/(?<=[.!?…])\s+/)) {
    if (courant && (courant + ' ' + phrase).length > LONGUEUR_D_UN_PARAGRAPHE) {
      morceaux.push(courant)
      courant = ''
    }
    courant = courant ? `${courant} ${phrase}` : phrase
  }
  if (courant) morceaux.push(courant)
  // Une phrase seule plus longue que la borne est coupée net.
  return morceaux.flatMap((m) =>
    m.length <= 1500 ? [m] : (m.match(/[\s\S]{1,1400}/g) ?? []).map((x) => x.trim()).filter(Boolean),
  )
}

/** Un texte en paragraphes : une ligne vide les sépare. */
export const enParagraphes = (texte: string) =>
  texte
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .flatMap(couperLeParagraphe)
    .slice(0, 30)

/** Ce que le serveur attend, à partir du formulaire ; `null` tant qu'il manque l'essentiel. */
export function coursAEnvoyer(entree: {
  titre: string
  resume: string
  matiere: string
  niveau: string
  visibilite: 'PRIVE' | 'PUBLIC'
  sections: SectionSaisie[]
  aRetenir: string
  exercices: ExerciceSaisi[]
}): NouveauCoursEcrit | null {
  const sections = entree.sections
    .map((s) => ({ titre: s.titre.trim(), paragraphes: enParagraphes(s.texte) }))
    .filter((s) => s.titre && s.paragraphes.length > 0)
    .slice(0, 15)
  if (!entree.titre.trim() || sections.length === 0) return null
  const exercices = entree.exercices
    .map((e) => {
      const choix = e.choix.map((c) => c.trim())
      const remplis = choix.filter(Boolean)
      // La bonne réponse suit son texte, même si un choix vide la précède.
      const bonne = remplis.indexOf(choix[e.bonne] ?? '')
      return { question: e.question.trim(), choix: remplis, bonne, explication: e.explication.trim() }
    })
    .filter((e) => e.question && e.choix.length >= 3 && e.bonne >= 0 && e.explication)
  return {
    titre: entree.titre.trim(),
    resume: entree.resume.trim() || undefined,
    matiere: entree.matiere,
    niveau: entree.niveau,
    visibilite: entree.visibilite,
    contenu: {
      sections,
      aRetenir: entree.aRetenir
        .split('\n')
        .map((l) => l.trim().slice(0, 300))
        .filter(Boolean)
        .slice(0, 8),
      exercices,
    },
  }
}

/** Les questions commencées mais incomplètes : elles ne seraient pas publiées. */
export function exercicesIncomplets(exercices: ExerciceSaisi[]): number[] {
  return exercices.flatMap((e, i) => {
    const choix = e.choix.map((c) => c.trim())
    const commence = e.question.trim() || choix.some(Boolean) || e.explication.trim()
    const complet =
      e.question.trim() && choix.filter(Boolean).length >= 3 && choix[e.bonne] && e.explication.trim()
    return commence && !complet ? [i + 1] : []
  })
}
