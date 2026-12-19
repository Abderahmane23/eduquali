import { Suspense, lazy, useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'

import { Icon, Skeleton } from './ui'

const Assistant = lazy(() =>
  import('../screens/Assistant').then((m) => ({ default: m.Assistant })),
)

/**
 * L'assistant IA, au bout du doigt (19/12).
 *
 * Demande du propriétaire : l'onglet « Assistant » quitte le menu, et
 * l'assistant s'ouvre depuis Messages, par un bouton flottant comme le (+).
 * Il ouvre une carte en bas de l'écran, avec la même conversation que la
 * page `/assistant`, qui reste à son adresse.
 *
 * Chargé à la demande : la conversation et son code ne descendent qu'au
 * premier geste, et Messages s'ouvre aussi vite qu'avant.
 */
export function AssistantFlottant({
  /** Au-dessus du champ d'envoi, quand une conversation est ouverte. */
  haut = false,
}: { haut?: boolean } = {}) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()

  // Échap ferme la carte, comme une fenêtre.
  useEffect(() => {
    if (!ouvert) return
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOuvert(false)
    }
    window.addEventListener('keydown', surTouche)
    return () => window.removeEventListener('keydown', surTouche)
  }, [ouvert])

  return (
    <div className={haut ? 'ia ia--haut' : 'ia'}>
      {ouvert ? (
        <section className="ia__carte" id={id} aria-label="Assistant IA">
          <header className="ia__tete">
            <span className="ia__titre">
              <Icon name="sparkle" size={18} />
              Assistant IA
            </span>
            {/* La page entière, pour une longue séance de travail. */}
            <Link className="small ia__plein" to="/assistant">
              Plein écran
            </Link>
            <button
              type="button"
              className="ia__fermer"
              aria-label="Fermer l’assistant"
              onClick={() => setOuvert(false)}
            >
              <Icon name="close" size={20} />
            </button>
          </header>
          <Suspense fallback={<Skeleton height={120} count={2} />}>
            <Assistant panneau />
          </Suspense>
        </section>
      ) : null}
      <button
        type="button"
        className="ia__bouton"
        aria-label={ouvert ? 'Fermer l’assistant IA' : 'Ouvrir l’assistant IA'}
        aria-expanded={ouvert}
        aria-controls={ouvert ? id : undefined}
        onClick={() => setOuvert((o) => !o)}
      >
        <Icon name={ouvert ? 'close' : 'sparkle'} size={26} />
      </button>
    </div>
  )
}
