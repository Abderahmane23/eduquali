import { useEffect, useRef, useState } from 'react'

import { Chouette } from '../components/Chouette'
import { Icon, type IconName } from '../components/ui'
import type { Visuel } from './contenu'
import { VisuelDuSite } from './Visuels'

/**
 * Le fil de la chouette (31/12) : « Tout ce qu'il vous faut. Dans un seul
 * espace. », point par point, au fil du défilement.
 *
 * Demande du propriétaire : une ligne qui avance avec la page, où le contenu
 * change à mesure qu'on descend, et qui suit aussi la remontée. À gauche, le
 * fil : il se remplit, et la chouette le descend. À droite, le téléphone
 * reste en place et montre l'écran du point lu. Sur un téléphone, l'écran
 * colle en haut et les points passent dessous.
 *
 * L'état se lit de la position, pas du sens : un point est « courant » quand
 * il passe la ligne de lecture, à la descente comme à la remontée. Sans
 * JavaScript, tout reste lisible ; le premier écran est montré.
 */
export interface PointDuFil {
  titre: string
  texte: string
  icone: IconName
  ecran: Visuel
}

/** La ligne de lecture, en part de la hauteur de l'écran. */
export const LIGNE_DE_LECTURE = { large: 0.45, etroit: 0.72 }

/** La part du fil parcourue : 0 avant le premier point, 1 après le dernier. */
export function avanceeDuFil(haut: number, hauteur: number, ligne: number): number {
  if (hauteur <= 0) return 0
  return Math.min(1, Math.max(0, (ligne - haut) / hauteur))
}

export function FilDeLaChouette({ points }: { points: readonly PointDuFil[] }) {
  const [courant, setCourant] = useState(0)
  // Les écrans ne se chargent qu'à l'approche : le courant et le suivant.
  const [vus, setVus] = useState(2)
  const colonne = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setVus((n) => Math.max(n, Math.min(points.length, courant + 2)))
  }, [courant, points.length])

  useEffect(() => {
    const el = colonne.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const large = window.matchMedia('(min-width: 840px)')
    let observateur: IntersectionObserver | undefined
    let image = 0

    const ligne = () => (large.matches ? LIGNE_DE_LECTURE.large : LIGNE_DE_LECTURE.etroit)

    // Le remplissage du fil : une variable CSS, sans rendu React à chaque image.
    const mesurer = () => {
      image = 0
      const r = el.getBoundingClientRect()
      el.style.setProperty('--avance', avanceeDuFil(r.top, r.height, window.innerHeight * ligne()).toFixed(4))
    }
    const surDefilement = () => {
      if (!image) image = requestAnimationFrame(mesurer)
    }

    const observer = () => {
      observateur?.disconnect()
      const part = Math.round(ligne() * 100)
      observateur = new IntersectionObserver(
        (entrees) => {
          for (const e of entrees) {
            if (e.isIntersecting) setCourant(Number((e.target as HTMLElement).dataset.point))
          }
        },
        // Une bande d'un pixel, à la ligne de lecture.
        { rootMargin: `-${part}% 0px -${100 - part}% 0px` },
      )
      el.querySelectorAll('[data-point]').forEach((p) => observateur!.observe(p))
      mesurer()
    }

    observer()
    large.addEventListener('change', observer)
    window.addEventListener('scroll', surDefilement, { passive: true })
    window.addEventListener('resize', surDefilement)
    return () => {
      observateur?.disconnect()
      large.removeEventListener('change', observer)
      window.removeEventListener('scroll', surDefilement)
      window.removeEventListener('resize', surDefilement)
      if (image) cancelAnimationFrame(image)
    }
  }, [])

  return (
    <div className="fil">
      <div className="fil__ecran">
        <div className="fil__scene">
          {points.slice(0, vus).map((p, i) => (
            <div
              key={p.ecran}
              className={`fil__vue${i === courant ? ' fil__vue--courante' : ''}`}
              aria-hidden={i === courant ? undefined : true}
            >
              <VisuelDuSite nom={p.ecran} />
            </div>
          ))}
        </div>
      </div>

      <div className="fil__colonne" ref={colonne}>
        <span className="fil__rail" aria-hidden="true">
          <span className="fil__rempli" />
          <span className="fil__chouette">
            <Chouette pose="bonjour" taille={44} />
          </span>
        </span>
        <ol className="fil__points">
          {points.map((p, i) => (
            <li
              key={p.titre}
              data-point={i}
              className={`fil__point${i === courant ? ' fil__point--courant' : ''}`}
              aria-current={i === courant ? 'step' : undefined}
            >
              <span className="tile" aria-hidden="true">
                <Icon name={p.icone} size={22} />
              </span>
              <h3>{p.titre}</h3>
              <p>{p.texte}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
