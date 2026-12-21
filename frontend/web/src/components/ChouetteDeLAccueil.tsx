import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { questionsDuJour, type ClassementDesEleves, type OlympiadesMoi } from '../api/server'
import { deLaMatiere } from '../lib/format'
import { MotDeChouette, type PoseDeChouette } from './Chouette'

/** Ce que dit la chouette de l'accueil, ou `null` quand elle se tait. */
export type VoixDeLAccueil = 'salle' | 'rang' | 'epreuve' | 'retour' | null

/** La séance payée dont la salle est ouverte, telle que l'accueil la connaît. */
export interface SalleOuverte {
  sessionId: string
  /** « Mathématiques » ; absente, la phrase dit « Votre séance ». */
  matiere?: string
  /** « aujourd’hui à 17 h 00 ». */
  quand: string
  /** Le professeur a ouvert la séance (`LIVE`) : l'heure prévue seule ne le dit pas. */
  commencee: boolean
}

interface Mot {
  voix: 'rang' | 'epreuve' | 'retour'
  pose: PoseDeChouette
  texte: string
  vers?: string
  bouton?: string
}

/**
 * La chouette de l'accueil (21/12) : une phrase, la plus utile du moment,
 * et rien quand il n'y a rien de vrai à dire. Une seule chouette sur
 * l'accueil : la plus urgente gagne, dans cet ordre.
 *
 *   1. la salle ouverte, ou la séance commencée : une question de minutes ;
 *   2. le rang qui monte : « Vous êtes passé 2e du classement. » ;
 *   3. l'épreuve de la semaine : « Encore 2 passages et votre équipe marque. » ;
 *   4. le retour après trois jours : « Vous revoilà ! ».
 *
 * `classement` et `moi` valent `undefined` pendant leur lecture, `null`
 * quand elle n'a rien rendu : la chouette choisit une fois, quand les deux
 * sont finies. `onVoix` dit alors à l'accueil ce qu'elle a choisi, silence
 * compris : il éteint ce qui répéterait la même chose (l'épreuve dans
 * « Reprendre », la chouette de « Pour bien commencer »).
 *
 * Ce qui est dit reste dit pendant la visite : des données relues ne
 * l'effacent pas. Seul un rang qui monte entre-temps passe devant.
 *
 * Le rang vu et la dernière visite se gardent par compte (`compte`) : deux
 * élèves se partagent souvent un téléphone, et le second ne doit pas être
 * félicité d'avoir dépassé le rang du premier.
 *
 * La cible suivante se lit sous le podium, sur la même page : la chouette
 * ne la répète pas.
 *
 * Les deux règles du propriétaire : des chiffres réels, jamais de « % » ; on
 * compare pour féliciter, jamais pour reprocher. Un rang qui descend ne se
 * dit donc pas.
 */
export function ChouetteDeLAccueil({
  compte,
  classement,
  moi,
  salle,
  onVoix,
}: {
  /** L'identifiant du compte : la mémoire de l'appareil est rangée sous lui. */
  compte: string
  classement: ClassementDesEleves | null | undefined
  moi: OlympiadesMoi | null | undefined
  salle?: SalleOuverte | null
  onVoix?: (voix: VoixDeLAccueil) => void
}) {
  const [mot, setMot] = useState<Mot | null>(null)
  const [choisi, setChoisi] = useState(false)
  const dit = useRef(false)
  // La visite d'avant, lue une fois par compte : l'effet la récrit dès son
  // premier passage.
  const visiteDAvant = useRef<{ compte: string; jour: string | null } | null>(null)
  const salleOuverte = Boolean(salle)

  useEffect(() => {
    const aujourdhui = jourLocal(new Date())
    const cleDuRang = `rang-vu:${compte}`
    const cleDeLaVisite = `derniere-visite:${compte}`

    // 1. La salle : la bulle se lit dans `salle`. Le rang attend la visite
    // suivante, il n'est donc pas noté.
    if (salleOuverte) {
      ecrire(cleDeLaVisite, aujourdhui)
      return
    }
    if (classement === undefined || moi === undefined) return
    let vivant = true

    const rang = classement?.moi.rang ?? null
    const rangVu = Number(lire(cleDuRang) ?? '0')
    if (visiteDAvant.current?.compte !== compte) {
      visiteDAvant.current = { compte, jour: lire(cleDeLaVisite) }
    }
    const derniere = visiteDAvant.current.jour
    if (rang) ecrire(cleDuRang, String(rang))
    ecrire(cleDeLaVisite, aujourdhui)

    // `choisi` ne passe à vrai qu'une fois la voix connue : l'accueil ne
    // rallume pas la chouette d'une carte pour l'éteindre une requête plus tard.

    // 2. Le rang qui monte, et seulement quand il monte.
    if (rang && rangVu > 0 && rang < rangVu) {
      dit.current = true
      setMot({ voix: 'rang', pose: 'bravo', texte: `Vous êtes passé ${rang === 1 ? '1er' : `${rang}e`} du classement.` })
      setChoisi(true)
      return
    }
    if (dit.current) return

    // 3. L'épreuve de la semaine, tant que le relais n'est pas complet.
    const manque = moi ? passagesManquants(moi) : null
    if (moi?.epreuve && manque) {
      dit.current = true
      setMot({
        voix: 'epreuve',
        pose: 'montre',
        texte: `L’épreuve de la semaine est ouverte. Encore ${manque} ${manque > 1 ? 'passages' : 'passage'} et votre équipe marque.`,
        vers: `/quiz/${encodeURIComponent(moi.epreuve.quizId)}`,
        bouton: 'Passer l’épreuve de la semaine',
      })
      setChoisi(true)
      return
    }

    // 4. Le retour, après trois jours ou plus sans venir.
    if (!derniere || joursEntre(derniere, aujourdhui) < 3) {
      setChoisi(true)
      return
    }
    void questionsDuJour
      .lire()
      .then((r) => r.questions.filter((q) => !q.repondue).length)
      .catch(() => 0)
      .then((restantes) => {
        if (!vivant) return
        if (!dit.current) {
          dit.current = true
          setMot({
            voix: 'retour',
            pose: 'salue',
            texte:
              restantes > 0
                ? `Vous revoilà ! ${restantes} ${restantes > 1 ? 'questions du jour vous attendent' : 'question du jour vous attend'}.`
                : 'Vous revoilà !',
          })
        }
        setChoisi(true)
      })
    return () => {
      vivant = false
    }
  }, [compte, classement, moi, salleOuverte])

  // Ce qui est à l'écran fait foi : l'accueil reçoit la voix affichée, et
  // rien tant que la chouette n'a pas choisi.
  const voix: VoixDeLAccueil | undefined = salle ? 'salle' : mot ? mot.voix : choisi ? null : undefined
  useEffect(() => {
    if (voix !== undefined) onVoix?.(voix)
    // `onVoix` ne rejoue rien : seule la voix décide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voix])

  if (salle) {
    const seance = `Votre séance${deLaMatiere(salle.matiere)}`
    return (
      <MotDeChouette
        pose="ecoute"
        action={
          <Link className="btn btn--primary" to={`/direct/${encodeURIComponent(salle.sessionId)}/salle`}>
            {salle.commencee ? 'Rejoindre maintenant' : 'Entrer dans la salle'}
          </Link>
        }
      >
        {salle.commencee
          ? `${seance} a commencé. Entrez, votre place est gardée.`
          : `${seance} est prévue ${salle.quand}. La salle est ouverte.`}
      </MotDeChouette>
    )
  }

  if (!mot) return null
  return (
    <MotDeChouette
      pose={mot.pose}
      action={
        mot.vers && mot.bouton ? (
          <Link className="btn btn--primary" to={mot.vers}>
            {mot.bouton}
          </Link>
        ) : undefined
      }
    >
      {mot.texte}
    </MotDeChouette>
  )
}

/**
 * Les passages qu'il manque à l'équipe pour marquer cette semaine : la règle
 * du relais du serveur (`au_moins` élèves sur `sur`). `null` quand l'élève a
 * déjà passé l'épreuve, quand l'équipe a déjà marqué, ou sans équipe.
 */
export function passagesManquants(moi: OlympiadesMoi): number | null {
  const { equipe, epreuve, relais } = moi
  if (!epreuve || epreuve.faite || !equipe || equipe.relais || !relais) return null
  if (equipe.membres <= 0 || relais.sur <= 0) return null
  const manque = Math.ceil((equipe.membres * relais.au_moins) / relais.sur) - equipe.participants
  return manque > 0 ? manque : null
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

/** « AAAA-MM-JJ » à l'heure du téléphone, jamais celle de Greenwich. */
const jourLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const joursEntre = (avant: string, apres: string) =>
  Math.round((Date.parse(`${apres}T12:00:00`) - Date.parse(`${avant}T12:00:00`)) / 86_400_000)
