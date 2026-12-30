import { useEffect, useState } from 'react'

import { invitations, serveurDisponible } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { Banner, Button, Card } from './ui'

/**
 * Une école vous invite.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * Sur le site, rien ne montrait une invitation. Un professeur ne la voyait
 * que dans l'application Android ; un élève saisi par son école avant d'avoir
 * ouvert son compte ne la voyait nulle part, et restait « Invité » pour
 * toujours dans le tableau de bord de l'école.
 *
 * --- Ce que l'on accepte, dit avant d'accepter ---------------------------
 *
 * Rejoindre une classe donne à l'école la présence de l'élève. C'est une
 * décision, et la phrase est là pour qu'elle en soit une.
 *
 * Rien à montrer, rien à l'écran : ni titre, ni carte vide.
 */
export function InvitationsEcole({
  role,
  onCompte,
}: {
  role: 'TEACHER' | 'STUDENT'
  /** Combien d'invitations attendent, une fois lues (30/12). */
  onCompte?: (n: number) => void
}) {
  const lecture = useAsync(
    () =>
      serveurDisponible
        ? invitations.lire(role)
        : Promise.resolve({ invitations: [] }),
    [role],
  )
  const [occupee, setOccupee] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const liste = lecture.data?.invitations ?? []
  useEffect(() => {
    if (!lecture.loading) onCompte?.(liste.length)
  }, [lecture.loading, liste.length, onCompte])
  if (liste.length === 0) return null

  const repondre = async (id: string, accepte: boolean) => {
    setOccupee(id)
    setErreur(undefined)
    try {
      await invitations.repondre(role, id, accepte)
      lecture.reload()
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La réponse n’a pas pu être enregistrée. Réessayez.',
      )
    } finally {
      setOccupee(undefined)
    }
  }

  return (
    <section className="stack stack--tight" aria-label="Invitations">
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {liste.map((invitation) => (
        <Card key={invitation.id} accent>
          <div className="stack stack--tight">
            <strong className="carte-titre">
              {role === 'STUDENT' && invitation.classe
                ? `${invitation.ecole.nom} vous invite en ${invitation.classe}`
                : `${invitation.ecole.nom} vous invite à rejoindre ses professeurs`}
            </strong>
            <p className="small">
              {role === 'STUDENT'
                ? 'En rejoignant la classe, vous entrez dans son groupe, et votre école voit votre présence aux cours de ses professeurs.'
                : 'En acceptant, vos séances et la présence de ses élèves s’affichent dans le tableau de bord de l’école.'}
            </p>
            <div className="reponses">
              <Button
                variant="ghost"
                disabled={occupee === invitation.id}
                onClick={() => repondre(invitation.id, false)}
              >
                Refuser
              </Button>
              <Button
                disabled={occupee === invitation.id}
                onClick={() => repondre(invitation.id, true)}
              >
                {role === 'STUDENT' && invitation.classe ? `Rejoindre la ${invitation.classe}` : 'Rejoindre l’école'}
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </section>
  )
}
