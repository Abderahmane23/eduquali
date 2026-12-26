import { useEffect, useRef, useState, type ReactNode } from 'react'

import type { SceneDuTir } from './scene'

/**
 * Le tir du projectile, immersif (lot 3.8, 26/12).
 *
 * La physique, les défis et le panneau restent ceux de `LaboProjectile` :
 * cette pièce ne fait que montrer le tir, dans un stade. three.js n'arrive
 * qu'à l'ouverture de ce labo, par `import()` ; sans WebGL, ou si le
 * chargement échoue, le dessin à plat reste (`repli`).
 *
 * Le dessin est décoratif (`aria-hidden`) : une phrase dit le tir.
 */
export function TirImmersif({
  angle,
  vitesse,
  t,
  enVol,
  arrivee,
  portee,
  fleche,
  description,
  repli,
}: {
  angle: number
  vitesse: number
  /** Les secondes écoulées depuis le tir. */
  t: number
  enVol: boolean
  arrivee: boolean
  portee: number
  /** La hauteur la plus haute de l'arc, pour cadrer le plan large. */
  fleche: number
  description: string
  repli: ReactNode
}) {
  const toile = useRef<HTMLCanvasElement>(null)
  const scene = useRef<SceneDuTir | null>(null)
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'repli'>('chargement')

  useEffect(() => {
    let vivant = true
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    void import('./scene')
      .then(({ creerTir, sait3D }) => {
        if (!vivant || !toile.current) return
        if (!sait3D()) {
          setEtat('repli')
          return
        }
        scene.current = creerTir(toile.current, { reduit })
        setEtat('pret')
      })
      .catch(() => vivant && setEtat('repli'))
    return () => {
      vivant = false
      scene.current?.detruire()
      scene.current = null
    }
  }, [])

  // Un réglage changé : le ballon revient au départ, la flèche montre l'angle.
  useEffect(() => {
    if (etat === 'pret') scene.current?.viser(angle, vitesse)
  }, [etat, angle, vitesse])

  useEffect(() => {
    if (etat === 'pret' && enVol) scene.current?.vol(t)
  }, [etat, enVol, t])

  useEffect(() => {
    if (etat === 'pret' && arrivee) scene.current?.impact(portee, fleche)
    // L'arrivée seule déclenche l'impact ; la portée suit les réglages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat, arrivee])

  if (etat === 'repli') return <>{repli}</>

  return (
    <div className="labo3d">
      <canvas ref={toile} className="labo3d__toile" aria-hidden="true" />
      <p className="sr-only" aria-live="polite">
        {description}
      </p>
      {etat === 'chargement' ? <p className="labo3d__attente">Préparation du stade…</p> : null}
    </div>
  )
}
