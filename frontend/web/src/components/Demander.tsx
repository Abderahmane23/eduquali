import { useState } from 'react'

import { demandes, serveurDisponible, type QuoiDemande } from '../api/server'
import { Banner, Button, Card } from './ui'

/**
 * Demander à son professeur (20/12, migration 0095).
 *
 * L'élève qui attend un quiz, un cours vidéo ou une séance le dit d'un geste.
 * Le professeur est prévenu, et son tableau de bord compte les demandes. Rien
 * n'est promis : la phrase dit que le professeur est prévenu, pas qu'il
 * publiera.
 */
const CHOIX: { quoi: QuoiDemande; libelle: string }[] = [
  { quoi: 'QUIZ', libelle: 'Demander un quiz' },
  { quoi: 'COURS_VIDEO', libelle: 'Demander un cours vidéo' },
  { quoi: 'SEANCE', libelle: 'Demander une séance en direct' },
]

export function DemanderAuProfesseur({ teacherId, prenom }: { teacherId: string; prenom: string }) {
  const [envoyees, setEnvoyees] = useState<QuoiDemande[]>([])
  const [envoi, setEnvoi] = useState<QuoiDemande>()
  const [erreur, setErreur] = useState<string>()

  if (!serveurDisponible) return null

  const demander = async (quoi: QuoiDemande) => {
    setEnvoi(quoi)
    setErreur(undefined)
    try {
      await demandes.envoyer(teacherId, quoi)
      setEnvoyees((liste) => [...liste, quoi])
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La demande n’a pas pu être envoyée.')
    } finally {
      setEnvoi(undefined)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <strong>Vous attendez quelque chose de {prenom} ?</strong>
        <span className="muted small">Votre demande s’ajoute à celles des autres élèves, et une notification part tout de suite.</span>
        {CHOIX.map(({ quoi, libelle }) =>
          envoyees.includes(quoi) ? (
            <Banner key={quoi} tone="violette">
              Demande envoyée : elle s’affiche sur le tableau de bord de {prenom}.
            </Banner>
          ) : (
            <Button
              key={quoi}
              variant="ghost"
              block
              occupe={envoi === quoi}
              libelleOccupe="Envoi…"
              disabled={envoi !== undefined}
              onClick={() => void demander(quoi)}
            >
              {libelle}
            </Button>
          ),
        )}
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      </div>
    </Card>
  )
}
