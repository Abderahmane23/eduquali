import { useEffect, useState } from 'react'

/**
 * Les animations des labos, avec GSAP et ses plugins (21/12 au soir).
 *
 * Le propriétaire a choisi les plugins GSAP parmi les pistes de la
 * recherche : ils sont gratuits depuis le rachat par Webflow (usage
 * commercial compris) et le paquet était déjà installé. Chacun sert là où
 * un mouvement explique la science :
 *
 *   * MotionPath : les charges suivent le fil du circuit, d'autant plus
 *     vite que le courant est fort ;
 *   * DrawSVG et MorphSVG : la courbe se trace, puis se transforme quand
 *     on déplace un curseur (la transition CSS de `d` ne marche que dans
 *     Chrome) ;
 *   * Physics2D : à l'arrivée de la bille, la poussière retombe avec la
 *     pesanteur de l'astre, bien plus lentement sur la Lune ;
 *   * le cœur de GSAP : les réactifs se rassemblent à la flèche, et les
 *     produits en sortent, quand l'équation est équilibrée.
 *
 * Tout est chargé à la demande, une fois : les autres pages n'en portent
 * pas le poids. Sans GSAP (réseau coupé) ou avec le mouvement réduit, les
 * labos restent justes : le dessin est fixe, les nombres sont les mêmes.
 */
export type Gsap = typeof import('gsap').gsap

let pret: Promise<Gsap> | null = null

export function chargerGsap(): Promise<Gsap> {
  pret ??= Promise.all([
    import('gsap'),
    import('gsap/MotionPathPlugin'),
    import('gsap/MorphSVGPlugin'),
    import('gsap/DrawSVGPlugin'),
    import('gsap/Physics2DPlugin'),
  ]).then(([coeur, chemin, forme, trace, physique]) => {
    coeur.gsap.registerPlugin(
      chemin.MotionPathPlugin,
      forme.MorphSVGPlugin,
      trace.DrawSVGPlugin,
      physique.Physics2DPlugin,
    )
    return coeur.gsap
  })
  // Un chargement raté se retente à la prochaine visite du labo.
  pret.catch(() => {
    pret = null
  })
  return pret
}

export const mouvementReduit = (): boolean =>
  typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

/** GSAP, quand il est chargé et que le mouvement est permis ; nul sinon. */
export function useGsap(): Gsap | null {
  const [gsap, setGsap] = useState<Gsap | null>(null)
  useEffect(() => {
    if (mouvementReduit()) return
    let vivant = true
    chargerGsap()
      .then((g) => {
        if (vivant) setGsap(() => g)
      })
      .catch(() => undefined)
    return () => {
      vivant = false
    }
  }, [])
  return gsap
}

/**
 * Le temps que met une charge à faire le tour du circuit, en secondes :
 * inversement proportionnel à l'intensité, comme le débit. 12,5 mA (le plus
 * faible réglage) fait un tour en 10 s environ ; 66,7 mA (le plus fort) en
 * 2 s. Borné, pour que le mouvement reste lisible.
 */
export function dureeDuTour(milliamperes: number): number {
  if (!(milliamperes > 0)) return Infinity
  return Math.min(12, Math.max(1.5, 133 / milliamperes))
}

/** La durée de la retombée de la poussière : plus longue quand la pesanteur est faible. */
export function dureeDeLaPoussiere(g: number): number {
  return Math.min(2.4, 0.9 * Math.sqrt(9.8 / g))
}
