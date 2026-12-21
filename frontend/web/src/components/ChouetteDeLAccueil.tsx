import { useEffect, useState } from 'react'

import { questionsDuJour, type ClassementDesEleves } from '../api/server'
import { MotDeChouette, type PoseDeChouette } from './Chouette'

/**
 * La chouette de l'accueil (21/12) : une phrase, la plus utile du moment,
 * et rien quand il n'y a rien de vrai à dire. Deux micro-actions, dans cet
 * ordre :
 *
 *   9. le rang qui monte : « Vous êtes passé 2e du classement. » ;
 *  10. le retour après trois jours : « Vous revoilà ! ».
 *
 * La cible suivante (7) se lit sous le podium, sur la même page : la
 * chouette ne la répète pas.
 *
 * Les deux règles du propriétaire : des chiffres réels, jamais de « % » ; on
 * compare pour féliciter, jamais pour reprocher. Un rang qui descend ne se
 * dit donc pas.
 */
export function ChouetteDeLAccueil({ classement }: { classement?: ClassementDesEleves | null }) {
  const [mot, setMot] = useState<{ pose: PoseDeChouette; texte: string } | null>(null)

  useEffect(() => {
    if (!classement) return
    let vivant = true
    const lire = (cle: string) => {
      try {
        return window.localStorage.getItem(cle)
      } catch {
        return null
      }
    }
    const ecrire = (cle: string, valeur: string) => {
      try {
        window.localStorage.setItem(cle, valeur)
      } catch {
        // Sans stockage, la chouette se tait sur le rang et le retour.
      }
    }

    const rang = classement.moi.rang
    const rangVu = Number(lire('rang-vu') ?? '0')
    const aujourdhui = jourLocal(new Date())
    const derniere = lire('derniere-visite')
    if (rang) ecrire('rang-vu', String(rang))
    ecrire('derniere-visite', aujourdhui)

    // 9. Le rang qui monte, et seulement quand il monte.
    if (rang && rangVu > 0 && rang < rangVu) {
      setMot({ pose: 'bravo', texte: `Vous êtes passé ${rang === 1 ? '1er' : `${rang}e`} du classement.` })
      return
    }

    // 10. Le retour, après trois jours ou plus sans venir.
    if (derniere && joursEntre(derniere, aujourdhui) >= 3) {
      void questionsDuJour
        .lire()
        .then((r) => r.questions.filter((q) => !q.repondue).length)
        .catch(() => 0)
        .then((restantes) => {
          if (!vivant) return
          setMot({
            pose: 'salue',
            texte:
              restantes > 0
                ? `Vous revoilà ! ${restantes} ${restantes > 1 ? 'questions du jour vous attendent' : 'question du jour vous attend'}.`
                : 'Vous revoilà !',
          })
        })
    }
    return () => {
      vivant = false
    }
  }, [classement])

  if (!mot) return null
  return <MotDeChouette pose={mot.pose}>{mot.texte}</MotDeChouette>
}

/** L'élève le plus proche au-dessus, et l'écart pour passer devant lui. */
export function cibleSuivante(
  d: ClassementDesEleves,
): { nom: string; ecart: number } | null {
  const devant = d.top.filter((l) => !l.moi && l.points > d.moi.points)
  if (devant.length === 0) return null
  const proche = devant.reduce((a, b) => (b.points < a.points ? b : a))
  return { nom: proche.nom, ecart: proche.points - d.moi.points + 1 }
}

/** « Encore 21 points pour passer devant Mariama B. Un quiz terminé suffit. » */
export function phraseDeLaCible(cible: { nom: string; ecart: number }, pointsDUnQuiz: number): string {
  // « Mariama B. » finit déjà par un point : on n'en ajoute pas un second.
  const fin = cible.nom.endsWith('.') ? '' : '.'
  const base = `Encore ${cible.ecart} ${cible.ecart > 1 ? 'points' : 'point'} pour passer devant ${cible.nom}${fin}`
  return cible.ecart <= pointsDUnQuiz ? `${base} Un quiz terminé suffit.` : base
}

/** « AAAA-MM-JJ » à l'heure du téléphone, jamais celle de Greenwich. */
const jourLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const joursEntre = (avant: string, apres: string) =>
  Math.round((Date.parse(`${apres}T12:00:00`) - Date.parse(`${avant}T12:00:00`)) / 86_400_000)
