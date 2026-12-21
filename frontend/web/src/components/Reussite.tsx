import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Chouette } from './Chouette'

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

/**
 * Les confettis et la vibration. Silencieux si l'appareil ne sait pas.
 *
 * `leger` pour une petite réussite (un badge, une classe créée) : moins de
 * confettis, une vibration plus brève. La grande fête reste pour un quiz,
 * un examen, une place payée, une publication.
 */
export async function celebrer({ leger = false }: { leger?: boolean } = {}): Promise<void> {
  if (moinsDAnimations()) return
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(leger ? 30 : 60)
    }
  } catch {
    // Un navigateur qui refuse la vibration n'empêche pas la fête.
  }
  try {
    const { default: confetti } = await import('canvas-confetti')
    await confetti({
      particleCount: leger ? 40 : 90,
      spread: leger ? 55 : 70,
      startVelocity: leger ? 30 : 38,
      origin: { y: 0.7 },
      disableForReducedMotion: true,
      colors: ['#3a2fc9', '#ffe066', '#1f7a4d', '#ffffff'],
    })
  } catch {
    // Pas de canvas, pas de confettis : le texte suffit.
  }
}

/** Une vibration brève, si l'appareil sait et si l'on n'a pas demandé le calme. */
export function vibrer(ms = 30): void {
  if (moinsDAnimations()) return
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms)
  } catch {
    // Rien : le retour visuel suffit.
  }
}

/**
 * La fête au PASSAGE : quand `condition` devient vraie pendant qu'on regarde
 * l'écran. Une page rouverte sur une place déjà payée ne refait pas la fête.
 */
export function useFeteAuPassage(condition: boolean, options: { leger?: boolean } = {}) {
  const avant = useRef<boolean | null>(null)
  const leger = options.leger ?? false
  useEffect(() => {
    if (avant.current === false && condition) void celebrer({ leger })
    avant.current = condition
  }, [condition, leger])
}

/**
 * Un chiffre qui monte de 0 à sa valeur, en 600 ms, une fois (20/12).
 *
 * Le texte final est là dès le départ pour un lecteur d'écran (`aria-label`) :
 * seul l'œil voit défiler les nombres. Sans animation demandée, il s'affiche
 * tout de suite.
 */
export function ChiffreQuiMonte({
  valeur,
  ecrire,
  duree = 600,
}: {
  valeur: number
  ecrire: (n: number) => string
  duree?: number
}) {
  const [affiche, setAffiche] = useState(() => (moinsDAnimations() ? valeur : 0))
  useEffect(() => {
    if (moinsDAnimations() || typeof requestAnimationFrame !== 'function') {
      setAffiche(valeur)
      return
    }
    let image = 0
    const depart = performance.now()
    const pas = (t: number) => {
      const p = Math.min(1, (t - depart) / duree)
      // Une sortie douce : vite au début, lent à l'arrivée.
      setAffiche(valeur * (1 - (1 - p) ** 3))
      if (p < 1) image = requestAnimationFrame(pas)
    }
    image = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(image)
  }, [valeur, duree])
  return (
    <span className="chiffre-qui-monte" aria-label={ecrire(valeur)}>
      <span aria-hidden="true">{ecrire(affiche)}</span>
    </span>
  )
}

export function MomentDeReussite({
  titre,
  chiffre,
  detail,
  fete = true,
  points = 0,
  grand = false,
  children,
}: {
  /** « Quiz terminé », « Examen blanc terminé ». */
  titre: string
  /**
   * Ce qui se lit en gros : « 8 sur 10 », « 13,5 sur 20 ». Un nombre et sa
   * façon de s'écrire le font monter de 0 (20/12).
   */
  chiffre: string | { valeur: number; ecrire: (n: number) => string }
  /** Une ligne dessous : la mention, les points, le rang. */
  detail?: ReactNode
  /** Faux : on affiche, sans confettis (une note sous la moyenne). */
  fete?: boolean
  /** Les points que le serveur vient de créditer : ils s'envolent (20/12). */
  points?: number
  /** Une grande réussite (sans faute, mention très bien) : la chouette fait la fête. */
  grand?: boolean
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
      {/* La chouette (21/12) : elle saute à une réussite, fait un clin
          d'œil sous la moyenne. Jamais de reproche. */}
      <Chouette pose={grand ? 'fete' : fete ? 'bravo' : 'courage'} taille={96} />
      <p className="reussite__titre">{titre}</p>
      <p className="reussite__chiffre">
        {typeof chiffre === 'string' ? chiffre : <ChiffreQuiMonte valeur={chiffre.valeur} ecrire={chiffre.ecrire} />}
      </p>
      {points > 0 && <p className="reussite__points">+{points} points</p>}
      {detail && <p className="reussite__detail">{detail}</p>}
      {children && <div className="reussite__actions">{children}</div>}
    </section>
  )
}
