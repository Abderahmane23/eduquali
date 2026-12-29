import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { droits, serveurDisponible } from '../api/server'
import { FORMULES_EN_VENTE } from '../lib/formules'
import { useSession } from '../app/session'
import { useFenetreModale } from './ui'

/**
 * Le rappel de fin d'essai : une fois par jour, les dix derniers jours.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * La règle existait — `relanceDue`, éprouvée côté serveur et côté téléphone —
 * et n'avait aucun appelant. Pendant les dix derniers jours de l'essai
 * personne n'était prévenu de rien, et le 61ᵉ jour arrivait comme une panne :
 * un cours qui ne s'ouvre plus, sans qu'on ait jamais lu le mot « essai ».
 *
 * --- Ce que le rappel dit, et ce qu'il ne dit pas ------------------------
 *
 * Le nombre de jours, et où aller. Il ne dit pas ce qui se fermera : cela
 * dépend du compte — un élève ne perd pas la même chose qu'un professeur ou
 * qu'une école — et une liste fausse pour un des trois ferait plus de tort
 * que pas de liste. La page des formules, elle, le dit pour chacun.
 *
 * Deux réponses, toutes deux aimables : « Voir les formules » et « Plus
 * tard ». L'une comme l'autre marquent le rappel comme vu pour aujourd'hui —
 * il revient demain, pas dans dix minutes.
 *
 * --- Pourquoi c'est le serveur qui décide ------------------------------
 *
 * Le jour du dernier rappel vit en base. Trois appareils sont autorisés par
 * compte : retenu sur l'appareil, le rappel paraîtrait trois fois le même
 * jour, et un téléphone mal réglé le verrait deux fois ou jamais.
 */
export function RelanceEssai() {
  const { session } = useSession()
  const navigate = useNavigate()
  const [jours, setJours] = useState<number>()

  const compte = session?.userId

  // Sans abonnement d'élève en vente (29/12), le rappel ne parle qu'aux écoles.
  const aProposer = session?.role === 'INSTITUTION' || FORMULES_EN_VENTE.length > 0

  useEffect(() => {
    if (!compte || !serveurDisponible || !aProposer) return
    let vivant = true

    droits
      .lire()
      .then((corps) => {
        if (vivant && corps.essai.relance) setJours(corps.essai.joursRestants)
      })
      // Un rappel qui ne charge pas ne doit rien casser : on n'affiche rien,
      // et la question se reposera à la prochaine ouverture.
      .catch(() => {})

    return () => {
      vivant = false
    }
  }, [compte, aProposer])

  if (jours === undefined) return null

  const fermer = () => {
    setJours(undefined)
    // S'il se perd, le rappel reparaît une fois de plus aujourd'hui : c'est
    // le bon sens de l'erreur.
    void droits.relanceVue().catch(() => {})
  }

  return (
    <FenetreRelance
      jours={jours}
      onFermer={fermer}
      onVoir={() => {
        fermer()
        // Une école a son abonnement par élève, dans « Classes » ; les
        // formules sont celles d'un compte individuel (16/12).
        if (session?.role === 'INSTITUTION') {
          navigate('/configuration', { state: { ouvrir: 'abonnement' } })
        } else {
          navigate('/formules')
        }
      }}
    />
  )
}

/** La fenêtre elle-même : un composant à part, pour tenir le focus (18/12). */
function FenetreRelance({
  jours,
  onFermer,
  onVoir,
}: {
  jours: number
  onFermer: () => void
  onVoir: () => void
}) {
  const corps = useRef<HTMLDivElement>(null)
  useFenetreModale(corps, onFermer)

  return (
    <div
      className="dialogue"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relance-titre"
    >
      <div className="dialogue__corps stack stack--tight" ref={corps} tabIndex={-1}>
        <strong id="relance-titre">
          {jours <= 1
            ? 'Dernier jour de votre essai'
            : `Votre essai se termine dans ${jours} jours`}
        </strong>

        <span className="small">
          Ensuite, ce qui reste ouvert dépend de votre abonnement.
        </span>

        <div className="row row--end">
          {/* « Plus tard », et jamais « Non » : les deux réponses sont
              aimables, et celle-ci ne reproche rien. */}
          <button type="button" className="btn btn--ghost" onClick={onFermer}>
            Plus tard
          </button>
          <button type="button" className="btn btn--primary" onClick={onVoir}>
            Voir les abonnements
          </button>
        </div>
      </div>
    </div>
  )
}
