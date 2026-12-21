import { useEffect, useState } from 'react'

import { olympiades, type OlympiadesMoi } from '../api/server'
import { MotDeChouette } from './Chouette'
import { celebrer } from './Reussite'
import { Button, Dialogue } from './ui'

/**
 * La question des Olympiades (20/12), en fenêtre, à la connexion.
 *
 * Demande du propriétaire : pas d'onglet. La fenêtre s'ouvre dans les sept
 * jours qui précèdent la saison (jusqu'à la fin de sa première semaine), et
 * ne pose la question qu'une fois : la réponse est gardée par le serveur.
 * Fermée sans répondre, elle reviendra à la prochaine connexion.
 */
function dateEnMots(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

/** `moi` : les Olympiades de l'élève, lues par l'accueil ; `undefined` pendant la lecture. */
export function InvitationOlympiades({
  moi,
  onFermee,
}: {
  moi: OlympiadesMoi | null | undefined
  onFermee: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  // Une fenêtre à la fois : sans question à poser, on passe la main tout de
  // suite à la question du jour.
  useEffect(() => {
    if (moi === undefined) return
    if (moi?.participation?.aDemander) setOuvert(true)
    else onFermee()
  }, [moi, onFermee])

  function fermer() {
    setOuvert(false)
    onFermee()
  }

  if (!ouvert || !moi?.saison) return null
  const saison = moi.saison
  const examen = moi.examen ?? 'BEPC ou du BAC'

  async function repondre(inscrit: boolean) {
    setEnvoi(true)
    setErreur(null)
    try {
      await olympiades.participer(inscrit)
      if (inscrit) void celebrer({ leger: true })
      fermer()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Votre réponse n’a pas été enregistrée.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre="Les Olympiades EduQuali" onFermer={fermer}>
      {/* La chouette invite (21/12) : la date et l'examen viennent du serveur. */}
      <MotDeChouette pose="salue">
        La {saison.titre.toLowerCase()} commence le {dateEnMots(saison.debut)} : une épreuve par semaine
        pour préparer le {examen}, avec votre classe ou votre ville.
      </MotDeChouette>
      <p className="muted small">
        Votre équipe marque quand 8 élèves sur 10 passent l’épreuve. Chaque semaine gagnée la fait
        avancer d’une ville, de Conakry à Nzérékoré.
      </p>
      {erreur && <p className="question-du-jour__verdict" role="alert">{erreur}</p>}
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Button onClick={() => void repondre(true)} occupe={envoi} libelleOccupe="Inscription…">
          Je participe
        </Button>
        <Button variant="ghost" onClick={() => void repondre(false)} disabled={envoi}>
          Pas cette saison
        </Button>
      </div>
    </Dialogue>
  )
}
