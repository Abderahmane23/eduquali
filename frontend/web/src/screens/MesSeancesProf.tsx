import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { prof, type SeanceProf } from '../api/server'
import { EnteteMesCours } from '../components/EnteteMesCours'
import { Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { AllerA } from '../components/ActionVide'
import { MotDeChouette } from '../components/Chouette'

/**
 * « Mes séances » du professeur (17/12).
 *
 * Le tableau de bord n'en montrait qu'une, et « Les N séances » menait à la
 * grille publique, où le professeur lisait « ouvrez l'application » sur sa
 * propre séance. Ici : les séances à venir, puis celles des soixante derniers
 * jours, chacune avec ses gestes — les inscrits (et « Prévenir »), la salle
 * quand elle est ouverte, la rediffusion, l'annulation.
 */
export function MesSeancesProf() {
  const lecture = useAsync(() => prof.toutesMesSeances(), [])
  const maintenant = Date.now()
  const liste = lecture.data?.sessions ?? []
  const fin = (s: SeanceProf) => Date.parse(s.startsAt) + s.durationMinutes * 60_000
  const aVenir = liste
    .filter((s) => fin(s) > maintenant && s.status !== 'DONE')
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const passees = liste.filter((s) => !aVenir.includes(s))
  // Une bonne nouvelle, dite une fois : la première séance à venir qui est
  // pleine. La pastille « 15 / 15 » de sa carte reste.
  const complete = aVenir.find(
    (s) => s.status !== 'CANCELLED' && s.seats > 0 && s.seatsTaken >= s.seats,
  )
  // Un titre vide retombe sur la matière.
  const nomComplete = complete ? complete.title?.trim() || complete.subject : null

  return (
    <div className="screen screen--narrow stack stack--loose">
      <EnteteMesCours />
      {lecture.loading ? <Skeleton height={96} count={3} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {lecture.data && liste.length === 0 ? (
        <EmptyState
          icon="clock"
          title="Aucune séance"
          description="Publiez un cours en direct : ses séances apparaîtront ici."
          action={<AllerA vers="/direct/nouveau">Programmer une séance</AllerA>}
        />
      ) : null}

      {aVenir.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">À venir</h2>
          {complete ? (
            <MotDeChouette pose="bravo">
              Votre séance{nomComplete ? ` « ${nomComplete} »` : ''} est complète :{' '}
              {complete.seats} place{complete.seats > 1 ? 's' : ''} sur {complete.seats}.
            </MotDeChouette>
          ) : null}
          {aVenir.map((s) => (
            <CarteSeance key={s.id} seance={s} aVenir onChange={lecture.reload} />
          ))}
        </section>
      ) : null}

      {passees.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Passées</h2>
          {passees.map((s) => (
            <CarteSeance key={s.id} seance={s} aVenir={false} onChange={lecture.reload} />
          ))}
        </section>
      ) : null}
    </div>
  )
}

function CarteSeance({
  seance,
  aVenir,
  onChange,
}: {
  seance: SeanceProf
  aVenir: boolean
  onChange: () => void
}) {
  const navigate = useNavigate()
  const [confirmer, setConfirmer] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const debut = Date.parse(seance.startsAt)
  const maintenant = Date.now()
  const salleOuverte =
    aVenir && maintenant >= debut - 15 * 60_000 && seance.status !== 'DONE'

  const annuler = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await prof.annuler(seance.id)
      onChange()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'L’annulation n’a pas abouti.')
    } finally {
      setEnvoi(false)
      setConfirmer(false)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{seance.title ?? seance.subject ?? 'Cours en direct'}</strong>
          <Chip>
            {seance.seatsTaken} / {seance.seats}
          </Chip>
        </div>
        <span className="muted small">
          {new Date(debut).toLocaleString('fr-FR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {seance.subject && seance.title ? ` · ${seance.subject}` : ''}
        </span>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
          {salleOuverte ? (
            <Button onClick={() => navigate(`/direct/${seance.id}/salle`)}>
              Entrer dans la salle
            </Button>
          ) : null}
          <Link className="btn btn--ghost" to={`/direct/${seance.id}/inscrits`}>
            Inscrits et « Prévenir »
          </Link>
          {!aVenir ? (
            <Link className="btn btn--ghost" to={`/direct/${seance.id}/rediffusion`}>
              Enregistrement
            </Link>
          ) : null}
          {aVenir && !salleOuverte ? (
            confirmer ? (
              <>
                <Button variant="ghost" occupe={envoi} libelleOccupe="Annulation…" onClick={annuler}>
                  Confirmer l’annulation
                </Button>
                <Button variant="quiet" onClick={() => setConfirmer(false)}>
                  Garder la séance
                </Button>
              </>
            ) : (
              <Button variant="quiet" onClick={() => setConfirmer(true)}>
                Annuler la séance
              </Button>
            )
          ) : null}
        </div>
        {confirmer ? (
          <p className="faint micro">
            Les inscrits seront prévenus. Une séance dont une place est payée ne
            s’annule pas ici : le remboursement passe par contact@eduquali.com.
          </p>
        ) : null}
      </div>
    </Card>
  )
}
