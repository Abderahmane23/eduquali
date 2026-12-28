/**
 * Ce que la salle de cours dit en plus (28/12) : la durée et l'heure de fin,
 * l'alerte vingt minutes avant la fin, et trois bulles d'aide au premier
 * passage.
 */
import { useEffect, useState } from 'react'
import { timeLabel } from '../lib/slots'
import { Button, Dialogue } from './ui'

/** Le début, la fin et ce qui reste, recalculés toutes les trente secondes. */
export function useHoraire(debutIso?: string, minutes?: number) {
  const [maintenant, setMaintenant] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  if (!debutIso || !minutes) return null
  const debut = Date.parse(debutIso)
  if (Number.isNaN(debut)) return null
  const fin = debut + minutes * 60_000
  return {
    debut,
    fin,
    minutes,
    resteMinutes: Math.ceil((fin - maintenant) / 60_000),
    commence: maintenant >= debut,
  }
}

type Horaire = NonNullable<ReturnType<typeof useHoraire>>

/** « 90 min · fin à 20 h 00 · il reste 47 min ». */
export function LigneDeDuree({ horaire }: { horaire: Horaire }) {
  const fin = timeLabel(new Date(horaire.fin))
  let texte: string
  if (!horaire.commence) {
    texte = `Commence à ${timeLabel(new Date(horaire.debut))} · ${horaire.minutes} min · fin à ${fin}`
  } else if (horaire.resteMinutes > 0) {
    texte = `${horaire.minutes} min · fin à ${fin} · il reste ${horaire.resteMinutes} min`
  } else {
    texte = `L’heure de fin est passée (${fin}).`
  }
  return (
    <p className="ligne-de-duree" role="status">
      {texte}
    </p>
  )
}

/**
 * Vingt minutes avant la fin, une fenêtre le dit, une seule fois par séance
 * — une reconnexion ne la rouvre pas.
 */
export function AlerteVingtMinutes({
  horaire,
  seanceId,
  role,
}: {
  horaire: Horaire
  seanceId: string
  role: 'teacher' | 'student'
}) {
  const cle = `eq:salle-20:${seanceId}`
  const [vue, setVue] = useState(() => {
    try {
      return window.sessionStorage.getItem(cle) === '1'
    } catch {
      return false
    }
  })
  const due = horaire.commence && horaire.resteMinutes <= 20 && horaire.resteMinutes > 0
  if (vue || !due) return null

  const fermer = () => {
    try {
      window.sessionStorage.setItem(cle, '1')
    } catch {
      /* La fenêtre se ferme quand même. */
    }
    setVue(true)
  }

  return (
    <Dialogue titre={`Il reste ${horaire.resteMinutes} minutes`} onFermer={fermer}>
      <p>
        {role === 'teacher'
          ? `La séance se termine à ${timeLabel(new Date(horaire.fin))}. Faites le point avec vos élèves et annoncez la suite.`
          : `La séance se termine à ${timeLabel(new Date(horaire.fin))}. Si vous avez une question, levez la main maintenant.`}
      </p>
      <Button block onClick={fermer}>
        Compris
      </Button>
    </Dialogue>
  )
}

const AIDES: Record<'teacher' | 'student', { titre: string; texte: string }[]> = {
  student: [
    {
      titre: 'Lever la main',
      texte: 'Une question ? Levez la main : le professeur vous donne la parole quand il peut.',
    },
    {
      titre: 'J’ai compris, je suis perdu',
      texte: 'Dites au professeur si vous suivez, à tout moment. Lui seul le voit.',
    },
    {
      titre: 'Votre micro',
      texte:
        'Quand le professeur vous donne la parole, c’est vous qui allumez votre micro. Coupez-le quand vous avez fini.',
    },
  ],
  teacher: [
    {
      titre: 'Les mains levées',
      texte: 'Elles arrivent sous la vidéo, dans l’ordre. Donnez la parole à un élève à la fois.',
    },
    {
      titre: 'Qui suit, qui est perdu',
      texte: 'Vos élèves vous le disent à tout moment : le compte des deux dernières minutes s’affiche sous la vidéo.',
    },
    {
      titre: 'Micro, quitter, terminer',
      texte:
        'Coupez votre micro pendant une pause. « Quitter » vous fait sortir ; « Terminer la séance » ferme la salle pour tous.',
    },
  ],
}

/** Trois bulles, l'une après l'autre, au premier passage dans une salle. */
export function BullesDAide({ role }: { role: 'teacher' | 'student' }) {
  const cle = `eq:aide-salle:${role}`
  const [etape, setEtape] = useState(() => {
    try {
      return window.localStorage.getItem(cle) === '1' ? -1 : 0
    } catch {
      return 0
    }
  })
  const aides = AIDES[role]
  if (etape < 0 || etape >= aides.length) return null

  const finir = () => {
    try {
      window.localStorage.setItem(cle, '1')
    } catch {
      /* Sans stockage, les bulles reviendront à la prochaine salle. */
    }
    setEtape(-1)
  }
  const aide = aides[etape]
  const derniere = etape === aides.length - 1

  return (
    <div className="bulle-aide" role="note" aria-label={`Aide ${etape + 1} sur ${aides.length}`}>
      <div className="bulle-aide__tete">
        <strong className="small">{aide.titre}</strong>
        <span className="faint micro">
          {etape + 1} sur {aides.length}
        </span>
      </div>
      <p className="small">{aide.texte}</p>
      <div className="bulle-aide__gestes">
        <Button onClick={derniere ? finir : () => setEtape(etape + 1)}>
          {derniere ? 'J’ai compris' : 'Suivant'}
        </Button>
        {derniere ? null : (
          <Button variant="ghost" onClick={finir}>
            Passer
          </Button>
        )}
      </div>
    </div>
  )
}
