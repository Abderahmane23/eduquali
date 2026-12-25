import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  notifications,
  rejoindre,
  serveurDisponible,
  type NotificationRecue,
} from '../api/server'
import { AppBar, Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { useSession } from '../app/session'
import { relative } from '../lib/format'
import { actionDe } from '../lib/notifications'
import { geste } from '../lib/optimiste'
import { useAsync } from '../lib/useAsync'
import { RemplirSelonLeRole } from '../components/ActionVide'

/**
 * Les notifications du compte.
 *
 * Une ligne se lit, puis mène là où elle parle : la salle, l'enregistrement.
 * La toucher la marque lue ; « Tout marquer comme lu » vide le compteur sans
 * rien ouvrir.
 *
 * Le bouton dit ce qu'on obtient (23/12) : « Faire un quiz », « Ouvrir mon
 * dossier », et non « Ouvrir ». Une notification qui ne mène nulle part n'a
 * pas de bouton.
 */
export function Notifications() {
  const navigate = useNavigate()
  // La chouette dort sur l'écran vide d'un élève ; les autres gardent la cloche.
  const { session } = useSession()
  const lecture = useAsync(
    () =>
      serveurDisponible
        ? notifications.lire()
        : Promise.resolve({ nonLues: 0, notifications: [] }),
    [],
  )
  const [erreur, setErreur] = useState<string>()

  /*
   * « Tout marquer comme lu » se voit tout de suite (25/12) : les pastilles
   * « Nouveau » s'éteignent au toucher, l'appel part ensuite, et elles se
   * rallument si l'enregistrement échoue.
   */
  const toutLire = () => {
    const avant = lecture.data
    if (!avant) return
    setErreur(undefined)
    void geste({
      avant,
      apres: { ...avant, nonLues: 0, notifications: avant.notifications.map((n) => ({ ...n, lue: true })) },
      poser: (valeur) => lecture.modifier(() => valeur),
      appel: () => notifications.marquerLues(),
      echec: setErreur,
    })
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
            chouette={session?.role === 'STUDENT' ? 'dort' : undefined}
            title="Rien de nouveau"
            description="Un rappel s’affiche ici une heure avant chaque séance, et quand un enregistrement est prêt."
            action={<RemplirSelonLeRole />}
          />
        ) : null}

        {lecture.data && lecture.data.nonLues > 0 ? (
          <div>
            <Button variant="ghost" onClick={toutLire}>
              Tout marquer comme lu
            </Button>
          </div>
        ) : null}

        {(lecture.data?.notifications ?? []).map((ligne) => {
          const action = actionDe(ligne.chemin)
          const chemin = action?.vers ?? null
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
          // Une demande pour rejoindre une classe (20/12) : deux gestes dans la
          // carte, voir le profil et accepter, sans quitter la page.
          const demande = ligne.type === 'DEMANDE_GROUPE' ? chemin?.match(/^\/demandes-groupe\/([^/]+)$/)?.[1] : undefined
          return (
            <Card key={ligne.id} accent={!ligne.lue}>
              {corps}
              {demande && chemin ? (
                <GestesDeDemande
                  demande={demande}
                  onProfil={() => ouvrir(ligne, chemin)}
                  onAcceptee={() => {
                    if (!ligne.lue) notifications.marquerLues(ligne.id).catch(() => undefined)
                  }}
                />
              ) : action ? (
                <div className="notification__geste">
                  <Button
                    variant={ligne.lue ? 'ghost' : 'primary'}
                    onClick={() => ouvrir(ligne, action.vers)}
                  >
                    {action.mot}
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

/**
 * « Voir le profil » et « Accepter », dans la carte d'une demande (20/12).
 * Accepter ajoute l'élève à la classe : le groupe s'ouvre à lui.
 */
function GestesDeDemande({
  demande,
  onProfil,
  onAcceptee,
}: {
  demande: string
  onProfil: () => void
  onAcceptee: () => void
}) {
  const [etat, setEtat] = useState<'attente' | 'envoi' | 'acceptee'>('attente')
  const [erreur, setErreur] = useState<string>()
  const accepter = async () => {
    setEtat('envoi')
    setErreur(undefined)
    try {
      await rejoindre.accepter(demande)
      setEtat('acceptee')
      onAcceptee()
    } catch (cause) {
      setEtat('attente')
      setErreur(cause instanceof Error ? cause.message : 'L’acceptation n’a pas abouti. Réessayez.')
    }
  }
  return (
    <div className="stack stack--tight">
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <div className="notification__geste row">
        <Button variant="ghost" onClick={onProfil}>Voir le profil</Button>
        {etat === 'acceptee' ? (
          <Chip tone="ok">Acceptée</Chip>
        ) : (
          <Button occupe={etat === 'envoi'} libelleOccupe="Un instant…" onClick={() => void accepter()}>
            Accepter
          </Button>
        )}
      </div>
    </div>
  )
}
