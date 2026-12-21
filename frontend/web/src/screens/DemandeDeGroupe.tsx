import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { rejoindre } from '../api/server'
import { AppBar, Banner, Button, Card, Chip, Skeleton } from '../components/ui'
import { MotDeChouette } from '../components/Chouette'
import { relative } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Le profil d'un élève qui demande à rejoindre une classe (20/12).
 *
 * Ce que celui qui décide a besoin de savoir, et rien de plus : le prénom et
 * l'initiale, le niveau, la ville, depuis quand il est inscrit. Le numéro et
 * l'adresse restent cachés, comme partout avant une mise en relation.
 */
export function DemandeDeGroupe() {
  const { id = '' } = useParams<{ id: string }>()
  const lecture = useAsync(() => rejoindre.lire(id), [id])
  const [etat, setEtat] = useState<'attente' | 'envoi' | 'acceptee'>('attente')
  const [erreur, setErreur] = useState<string>()

  const accepter = async () => {
    setEtat('envoi')
    setErreur(undefined)
    try {
      await rejoindre.accepter(id)
      setEtat('acceptee')
    } catch (cause) {
      setEtat('attente')
      setErreur(cause instanceof Error ? cause.message : 'L’acceptation n’a pas abouti. Réessayez.')
    }
  }

  const d = lecture.data
  const acceptee = etat === 'acceptee' || d?.statut === 'ACCEPTEE'

  return (
    <>
      <AppBar title="Demande pour rejoindre" onBack />
      <div className="screen screen--narrow stack">
        {lecture.loading ? <Skeleton height={160} /> : null}
        {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {d ? (
          <Card>
            <div className="stack">
              <div className="row row--between">
                <strong className="carte-titre">{d.eleve.nom}</strong>
                {acceptee ? <Chip tone="ok">Acceptée</Chip> : <Chip tone="attente">En attente</Chip>}
              </div>
              {etat === 'acceptee' ? (
                <MotDeChouette
                  pose="bravo"
                  action={<Link className="btn btn--ghost" to="/messages">Ouvrir les messages</Link>}
                >
                  {d.eleve.nom} fait maintenant partie de {d.groupe.nom}.
                </MotDeChouette>
              ) : acceptee ? (
                <p className="small">Demande à rejoindre {d.groupe.nom}, {relative(d.envoyeeLe)}.</p>
              ) : (
                <>
                  <MotDeChouette pose="salue">
                    {d.eleve.nom} demande à rejoindre {d.groupe.nom}.
                  </MotDeChouette>
                  <p className="muted small">Demande envoyée {relative(d.envoyeeLe)}.</p>
                </>
              )}
              <dl className="fiche-demande">
                <dt>Niveau</dt>
                <dd>{d.eleve.niveau ?? 'Non renseigné'}</dd>
                <dt>Ville</dt>
                <dd>{d.eleve.ville ?? 'Non renseignée'}</dd>
                <dt>Inscrit</dt>
                <dd>{d.eleve.inscritLe ? relative(d.eleve.inscritLe) : 'Date inconnue'}</dd>
              </dl>
              {etat === 'acceptee' ? null : acceptee ? (
                <Link className="btn btn--ghost" to="/messages">Ouvrir les messages</Link>
              ) : (
                <Button occupe={etat === 'envoi'} libelleOccupe="Un instant…" onClick={() => void accepter()}>
                  Accepter dans la classe
                </Button>
              )}
            </div>
          </Card>
        ) : null}
      </div>
    </>
  )
}
