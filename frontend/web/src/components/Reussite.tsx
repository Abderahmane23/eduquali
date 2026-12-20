import { useEffect, useRef, type ReactNode } from 'react'
import { Trophy } from '@phosphor-icons/react/dist/csr/Trophy'

/**
 * Le moment de réussite (20/12).
 *
 * La fin d'un quiz, d'un examen blanc ou d'une épreuve : le seul endroit où
 * l'app fait la fête. Des confettis et une courte vibration, une fois.
 *
 * --- Ce qui ne se fait pas ----------------------------------------------------
 *
 * Rien ne bouge quand le système demande moins d'animations. Les confettis
 * (quelques Ko) ne se chargent qu'à ce moment-là : la page d'accueil d'un
 * élève sur un réseau 3G ne les télécharge pas.
 */

function moinsDAnimations(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Les confettis et la vibration. Silencieux si l'appareil ne sait pas. */
export async function celebrer(): Promise<void> {
  if (moinsDAnimations()) return
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(60)
    }
  } catch {
    // Un navigateur qui refuse la vibration n'empêche pas la fête.
  }
  try {
    const { default: confetti } = await import('canvas-confetti')
    await confetti({
      particleCount: 90,
      spread: 70,
      startVelocity: 38,
      origin: { y: 0.7 },
      disableForReducedMotion: true,
      colors: ['#3a2fc9', '#ffe066', '#1f7a4d', '#ffffff'],
    })
  } catch {
    // Pas de canvas, pas de confettis : le texte suffit.
  }
}

export function MomentDeReussite({
  titre,
  chiffre,
  detail,
  fete = true,
  children,
}: {
  /** « Quiz terminé », « Examen blanc terminé ». */
  titre: string
  /** Ce qui se lit en gros : « 8 sur 10 », « 13,5 sur 20 ». */
  chiffre: string
  /** Une ligne dessous : la mention, les points, le rang. */
  detail?: ReactNode
  /** Faux : on affiche, sans confettis (une note sous la moyenne). */
  fete?: boolean
  children?: ReactNode
}) {
  const fait = useRef(false)
  useEffect(() => {
    if (!fete || fait.current) return
    fait.current = true
    void celebrer()
  }, [fete])

  return (
    <section className={`reussite${fete ? ' reussite--fete' : ''}`} aria-live="polite">
      <Trophy className="reussite__icone" weight="duotone" aria-hidden="true" />
      <p className="reussite__titre">{titre}</p>
      <p className="reussite__chiffre">{chiffre}</p>
      {detail && <p className="reussite__detail">{detail}</p>}
      {children && <div className="reussite__actions">{children}</div>}
    </section>
  )
}
