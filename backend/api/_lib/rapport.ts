/**
 * Le rapport de la semaine, pour les parents (20/12).
 *
 * Façon uLesson : chaque dimanche, ce que l'élève a fait. Le parent n'a pas
 * de compte (décision du 30/10) : l'élève lui envoie un lien privé, par
 * WhatsApp aujourd'hui, par SMS quand Nimba sera branché.
 *
 * Que des faits comptés par le serveur : minutes de présence, quiz terminés,
 * notes d'examens blancs. Aucun jugement, aucun pronostic.
 *
 * Fonctions pures.
 */

import { ajouterSemaines } from './progression.ts'

export interface Rapport {
  prenom: string
  /** Le lundi de la semaine rapportée. */
  semaine: string
  minutes: number
  seances: number
  quiz: number
  examens: { titre: string; examen: string; note: number }[]
  serie: number
  rang: number | null
  prochaineSeance: { titre: string; debut: string } | null
}

const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

/** « du 14 au 20 décembre », ou « du 28 décembre au 3 janvier ». */
export function periodeEnMots(lundi: string): string {
  const debut = new Date(`${lundi}T00:00:00Z`)
  const fin = new Date(`${ajouterSemaines(lundi, 1)}T00:00:00Z`)
  fin.setUTCDate(fin.getUTCDate() - 1)
  const jour = (d: Date) => (d.getUTCDate() === 1 ? '1er' : String(d.getUTCDate()))
  const memeMois = debut.getUTCMonth() === fin.getUTCMonth()
  return memeMois
    ? `du ${jour(debut)} au ${jour(fin)} ${MOIS[fin.getUTCMonth()]}`
    : `du ${jour(debut)} ${MOIS[debut.getUTCMonth()]} au ${jour(fin)} ${MOIS[fin.getUTCMonth()]}`
}

function pluriel(n: number, mot: string, motPluriel = `${mot}s`): string {
  return `${n} ${n > 1 ? motPluriel : mot}`
}

/** Les lignes du rapport, dans l'ordre où un parent les lit. */
export function lignesDuRapport(r: Rapport): string[] {
  const lignes = [
    `${pluriel(r.minutes, 'minute')} de cours en direct (${pluriel(r.seances, 'séance')})`,
    `${pluriel(r.quiz, 'quiz terminé', 'quiz terminés')}`,
  ]
  for (const e of r.examens) {
    lignes.push(`Examen blanc du ${e.examen} (${e.titre}) : ${String(e.note).replace('.', ',')} sur 20`)
  }
  if (r.serie > 0) lignes.push(`${pluriel(r.serie, 'semaine')} de travail d’affilée`)
  if (r.rang) lignes.push(`${r.rang}e au classement des élèves`)
  return lignes
}

/** Le message prêt à partir par WhatsApp. */
export function texteWhatsApp(r: Rapport, lien: string): string {
  return [
    `La semaine de ${r.prenom} sur EduQuali, ${periodeEnMots(r.semaine)} :`,
    ...lignesDuRapport(r).map((l) => `• ${l}`),
    `Le détail : ${lien}`,
  ].join('\n')
}

/** Un jeton de 24 caractères, sûr pour une adresse. */
export function jetonNeuf(): string {
  const octets = new Uint8Array(18)
  crypto.getRandomValues(octets)
  return btoa(String.fromCharCode(...octets))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

export function jetonValide(jeton: string): boolean {
  return /^[A-Za-z0-9_-]{24,64}$/.test(jeton)
}
