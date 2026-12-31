import { useEffect, useState } from 'react'

import type { Visuel } from './contenu'
import { VisuelDuSite } from './Visuels'

/**
 * Le carrousel du haut de l'accueil (31/12) : cinq écrans, un toutes les
 * trois secondes.
 *
 * Demande du propriétaire : montrer d'un coup d'œil ce qu'un établissement
 * obtient — son espace à ses couleurs, les labos, le direct, le Studio IA,
 * le catalogue. Trois secondes sont courtes pour lire un écran : le
 * carrousel s'arrête donc dès qu'on le survole, qu'on le touche ou qu'on y
 * place le focus, et il ne tourne pas du tout quand le téléphone demande
 * moins d'animations.
 *
 * Les écrans ne se chargent qu'au moment de paraître (le suivant est
 * préparé un tour à l'avance) : le premier arrive seul, le forfait de
 * l'élève ne paie pas cinq images pour une page qu'il quitte peut-être.
 */
export const INTERVALLE_DU_CARROUSEL = 3000

export interface EcranDuCarrousel {
  visuel: Visuel
  legende: string
}

const reduit = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** L'écran qui suit, en boucle. */
export const suivant = (index: number, total: number): number => (index + 1) % total

export function CarrouselDuHero({ ecrans }: { ecrans: readonly EcranDuCarrousel[] }) {
  const [courant, setCourant] = useState(0)
  // Les écrans déjà montrés restent montés : revenir en arrière ne recharge rien.
  const [vus, setVus] = useState(1)
  const [arret, setArret] = useState(false)

  useEffect(() => {
    if (arret || reduit() || ecrans.length < 2) return
    const minuterie = window.setInterval(() => {
      // Un onglet caché ne fait pas défiler ce que personne ne regarde.
      if (document.visibilityState === 'hidden') return
      setCourant((i) => suivant(i, ecrans.length))
    }, INTERVALLE_DU_CARROUSEL)
    return () => window.clearInterval(minuterie)
  }, [arret, ecrans.length])

  useEffect(() => {
    setVus((n) => Math.max(n, Math.min(ecrans.length, courant + 2)))
  }, [courant, ecrans.length])

  return (
    <div
      className="carrousel"
      role="region"
      aria-roledescription="carrousel"
      aria-label="Ce qu’un établissement trouve sur EduQuali"
      onMouseEnter={() => setArret(true)}
      onMouseLeave={() => setArret(false)}
      onFocus={() => setArret(true)}
      onBlur={() => setArret(false)}
      onPointerDown={() => setArret(true)}
    >
      <div className="carrousel__scene" aria-live={arret ? 'polite' : 'off'}>
        {ecrans.slice(0, vus).map((ecran, index) => (
          <div
            key={ecran.visuel}
            className={`carrousel__ecran${index === courant ? ' carrousel__ecran--courant' : ''}`}
            role="group"
            aria-roledescription="écran"
            aria-label={`${index + 1} sur ${ecrans.length} : ${ecran.legende}`}
            aria-hidden={index !== courant}
          >
            <VisuelDuSite nom={ecran.visuel} prioritaire={index === 0} />
          </div>
        ))}
      </div>
      <p className="carrousel__legende">{ecrans[courant]?.legende}</p>
      <div className="carrousel__points">
        {ecrans.map((ecran, index) => (
          <button
            key={ecran.visuel}
            type="button"
            className="carrousel__point"
            aria-label={`Écran ${index + 1} : ${ecran.legende}`}
            aria-current={index === courant ? 'true' : undefined}
            onClick={() => {
              setCourant(index)
              setArret(true)
            }}
          />
        ))}
      </div>
    </div>
  )
}
