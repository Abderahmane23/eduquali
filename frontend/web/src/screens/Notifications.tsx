import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  notifications,
  serveurDisponible,
  type NotificationRecue,
} from '../api/server'
import { AppBar, Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { relative } from '../lib/format'
import { cheminDuSite } from '../lib/notifications'
import { useAsync } from '../lib/useAsync'
import { RemplirSelonLeRole } from '../components/ActionVide'

/**
 * Les notifications du compte.
 *
 * Une ligne se lit, puis mène là où elle parle : la salle, l'enregistrement.
 * La toucher la marque lue ; « Tout marquer comme lu » vide le compteur sans
 * rien ouvrir.
 */
export function Notifications() {
  const navigate = useNavigate()
  const lecture = useAsync(
    () =>
      serveurDisponible
        ? notifications.lire()
        : Promise.resolve({ nonLues: 0, notifications: [] }),
    [],
  )
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const toutLire = async () => {
    setOccupe(true)
    setErreur(undefined)
    try {
      await notifications.marquerLues()
      lecture.reload()
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La modification n’a pas été enregistrée. Réessayez.',
      )
    } finally {
      setOccupe(false)
    }
  }

  const ouvrir = (ligne: NotificationRecue, chemin: string) => {
    // Sans attendre : marquer comme lue ne doit pas retarder l'entrée en
    // classe, et un échec se rattrape au prochain passage.
    if (!ligne.lue) notifications.marquerLues(ligne.id).catch(() => undefined)
    navigate(chemin)
  }

  return (
    <>
      <AppBar title="Notifications" onBack />
      <div className="screen screen--narrow stack">
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}

        {lecture.loading ? <Skeleton height={72} count={3} /> : null}

        {lecture.data && lecture.data.notifications.length === 0 ? (
          <EmptyState
            icon="bell"
            title="Rien de nouveau"
            description="Un rappel s’affiche ici une heure avant chaque séance, et quand un enregistrement est prêt."
            action={<RemplirSelonLeRole />}
          />
        ) : null}

        {lecture.data && lecture.data.nonLues > 0 ? (
          <div>
            <Button variant="ghost" occupe={occupe} libelleOccupe="Un instant…" onClick={toutLire}>
              Tout marquer comme lu
            </Button>
          </div>
        ) : null}

        {(lecture.data?.notifications ?? []).map((ligne) => {
          const chemin = cheminDuSite(ligne.chemin)
          const corps = (
            <div className="stack stack--tight">
              <div className="row row--between">
                <strong className="carte-titre">{ligne.titre}</strong>
                {ligne.lue ? null : <Chip tone="violette">Nouveau</Chip>}
              </div>
              <p className="small">{ligne.texte}</p>
              <span className="muted small">{relative(ligne.recueLe)}</span>
            </div>
          )
          return (
            <Card key={ligne.id} accent={!ligne.lue}>
              {corps}
              {chemin ? (
                <div className="notification__geste">
                  <Button
                    variant={ligne.lue ? 'ghost' : 'primary'}
                    onClick={() => ouvrir(ligne, chemin)}
                  >
                    {chemin.endsWith('/salle')
                      ? 'Entrer dans la salle'
                      : chemin.endsWith('/rediffusion')
                        ? 'Voir l’enregistrement'
                        : 'Ouvrir'}
                  </Button>
                </div>
              ) : null}
            </Card>
          )
        })}
      </div>
    </>
  )
}
