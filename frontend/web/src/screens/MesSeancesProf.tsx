import { Link, useNavigate } from 'react-router-dom'

import { prof, type MinutesDuProf, type SeanceProf } from '../api/server'
import { EnteteMesCours } from '../components/EnteteMesCours'
import { Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { dureeEnMots } from '../lib/format'
import { differer, useEnAttente } from '../lib/annuler'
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
  // Le temps suivi par les élèves de chaque séance passée (27/12) : 90 jours, au-delà des 60 de la liste.
  const minutes = useAsync(() => prof.minutes(90), [])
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
            <CarteSeance key={s.id} seance={s} aVenir={false} onChange={lecture.reload} minutes={minutes.data?.parSeance[s.id]} />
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
  minutes,
}: {
  seance: SeanceProf
  aVenir: boolean
  onChange: () => void
  /** Le temps suivi pendant la séance, une fois terminée (27/12). */
  minutes?: MinutesDuProf['parSeance'][string]
}) {
  const navigate = useNavigate()
  const enAttente = useEnAttente()
  const debut = Date.parse(seance.startsAt)
  const maintenant = Date.now()
  const salleOuverte =
    aVenir && maintenant >= debut - 15 * 60_000 && seance.status !== 'DONE'

  /*
   * Annuler la séance : elle quitte la liste tout de suite, et « Annuler »
   * reste cinq secondes (lot 6) avant que l'annulation parte et que les
   * inscrits soient prévenus. Un refus du serveur (une place payée) se lit
   * dans la barre, et la séance revient.
   */
  const annuler = () =>
    differer({
      cle: `seance:${seance.id}`,
      texte: 'Séance annulée. Les inscrits seront prévenus.',
      faire: () => prof.annuler(seance.id),
      apres: onChange,
    })
  if (enAttente(`seance:${seance.id}`)) return null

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
        {/* Le temps suivi par les élèves, compté par le serveur (27/12). */}
        {!aVenir && minutes ? (
          <span className="small">
            <strong>{dureeEnMots(minutes.suivies)}</strong> suivies sur {dureeEnMots(minutes.dues)}
            {` · ${minutes.presents} présent${minutes.presents > 1 ? 's' : ''} sur ${minutes.inscrits}`}
          </span>
        ) : null}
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
            <Button variant="quiet" onClick={annuler}>
              Annuler la séance
            </Button>
          ) : null}
        </div>
        {/* Dit avant le geste, et non après : le serveur refuse d'annuler une place payée. */}
        {aVenir && !salleOuverte && seance.seatsTaken > 0 ? (
          <p className="faint micro">
            Une séance dont une place est payée ne s’annule pas ici : le
            remboursement passe par contact@eduquali.com.
          </p>
        ) : null}
      </div>
    </Card>
  )
}
