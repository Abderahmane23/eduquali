import { ACESFilmicToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'

/**
 * Le moteur des labos en 3D (lot 3.8, 26/12) : la chute libre et le
 * projectile dessinent avec lui, et gardent les mêmes règles de poids.
 *
 *   * une densité de pixels plafonnée à 1,5, et l'anticrénelage seulement
 *     sur un écran qui en a besoin ;
 *   * aucun dessin quand rien ne bouge : la boucle s'endort, et la scène
 *     la réveille quand elle change ;
 *   * rien non plus hors de l'écran, ni quand l'onglet est caché.
 */
export interface OptionsDuMoteur {
  /** À chaque image : fait bouger la scène, et rend `true` tant que quelque chose bouge. */
  tic(dt: number, maintenant: number): boolean
  /** Le cadre a changé de taille ; l'aspect de la caméra est déjà à jour. */
  onTaille?(): void
}

export interface Moteur {
  readonly camera: PerspectiveCamera
  /** La scène dessinée. */
  scene: Scene
  /** Quelque chose a changé : un dessin, et la boucle repart si elle dormait. */
  reveiller(): void
  /** Un dessin de plus à la prochaine image, sans relancer la boucle (depuis `tic`). */
  salir(): void
  detruire(): void
}

export function creerMoteur(toile: HTMLCanvasElement, options: OptionsDuMoteur, champ = 45): Moteur {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  const rendu = new WebGLRenderer({ canvas: toile, antialias: dpr <= 1, powerPreference: 'default' })
  rendu.setPixelRatio(dpr)
  rendu.outputColorSpace = SRGBColorSpace
  rendu.toneMapping = ACESFilmicToneMapping
  const camera = new PerspectiveCamera(champ, 1, 0.1, 1200)

  let sale = true
  let visible = true
  let image = 0
  let dernier = performance.now()

  const moteur: Moteur = {
    camera,
    scene: new Scene(),
    reveiller() {
      sale = true
      if (!image && visible) {
        dernier = performance.now()
        image = requestAnimationFrame(boucle)
      }
    },
    salir() {
      sale = true
    },
    detruire() {
      cancelAnimationFrame(image)
      taille.disconnect()
      ecran.disconnect()
      document.removeEventListener('visibilitychange', onglet)
      rendu.dispose()
    },
  }

  function boucle(maintenant: number) {
    image = 0
    if (!visible) return
    const dt = Math.min(0.05, (maintenant - dernier) / 1000)
    dernier = maintenant
    const anime = options.tic(dt, maintenant)
    if (anime || sale) {
      rendu.render(moteur.scene, camera)
      sale = false
    }
    if (anime) image = requestAnimationFrame(boucle)
  }

  /* La taille suit le cadre ; hors de l'écran ou onglet caché, on ne dessine rien. */
  const cadre = toile.parentElement ?? toile
  const taille = new ResizeObserver(() => {
    const w = Math.max(1, cadre.clientWidth)
    const h = Math.max(1, cadre.clientHeight)
    rendu.setSize(w, h, false)
    camera.aspect = w / h
    options.onTaille?.()
    camera.updateProjectionMatrix()
    moteur.reveiller()
  })
  taille.observe(cadre)
  const ecran = new IntersectionObserver(([e]) => {
    visible = Boolean(e?.isIntersecting) && document.visibilityState === 'visible'
    if (visible) moteur.reveiller()
  })
  ecran.observe(toile)
  const onglet = () => {
    visible = document.visibilityState === 'visible'
    if (visible) moteur.reveiller()
  }
  document.addEventListener('visibilitychange', onglet)

  return moteur
}
