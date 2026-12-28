import { useEffect, useRef, useState, type ReactNode } from 'react'

import { ASTRES, nombre, type IdDAstre } from '../calculs'
import type { SceneDeChute } from './scene'

/**
 * La chute libre, immersive (lot 3.6, 25/12).
 *
 * Trois temps : l'espace et ses six astres (trois planètes ajoutées le 28/12) ; le zoom sur celui qu'on
 * choisit ; sa surface, où la bille tombe du haut d'une tour. La physique,
 * les défis et le panneau ne changent pas : cette pièce ne fait que dessiner
 * ce que `LaboChute` calcule.
 *
 * --- Le poids --------------------------------------------------------------
 *
 * three.js (≈ 150 ko compressés) n'arrive qu'ici, à l'ouverture de ce labo,
 * par `import()`. Sans WebGL, ou si le chargement échoue (réseau coupé),
 * le dessin à plat d'avant reste : `repli`.
 *
 * --- Pour qui ne voit pas, ou ne touche pas --------------------------------
 *
 * Le dessin est décoratif (`aria-hidden`) : les trois astres sont aussi de
 * vrais boutons, et une phrase dit la scène. Le mouvement réduit coupe la
 * rotation, le zoom et la descente.
 */
const ASTRES_AFFICHES: { id: IdDAstre; nom: string; g: string }[] = ASTRES.map((a) => ({
  id: a.id,
  nom: a.nom,
  g: nombre(a.g),
}))

export function ChuteImmersive({
  astre,
  hauteur,
  parcouru,
  arrivee,
  g,
  dureePoussiere,
  description,
  onAstre,
  repli,
}: {
  astre: IdDAstre
  hauteur: number
  /** Les mètres déjà parcourus par la bille. */
  parcouru: number
  arrivee: boolean
  g: number
  dureePoussiere: number
  description: string
  onAstre: (astre: IdDAstre) => void
  repli: ReactNode
}) {
  const toile = useRef<HTMLCanvasElement>(null)
  const scene = useRef<SceneDeChute | null>(null)
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'repli'>('chargement')
  const [phase, setPhase] = useState<'espace' | 'voyage' | 'surface'>('espace')
  const [fondu, setFondu] = useState(false)
  const cible = useRef<IdDAstre | null>(null)
  const onAstreRef = useRef(onAstre)
  onAstreRef.current = onAstre
  const hauteurRef = useRef(hauteur)
  hauteurRef.current = hauteur

  const aller = (id: IdDAstre) => {
    if (!scene.current) return
    cible.current = id
    setPhase('voyage')
    void scene.current.allerSur(id, hauteurRef.current).then(() => {
      if (cible.current === id) setPhase('surface')
    })
  }
  const allerRef = useRef(aller)
  allerRef.current = aller

  // La scène naît une fois ; three.js se charge à ce moment-là.
  useEffect(() => {
    let vivant = true
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    void import('./scene')
      .then(({ creerScene, sait3D }) => {
        if (!vivant || !toile.current) return
        if (!sait3D()) {
          setEtat('repli')
          return
        }
        scene.current = creerScene(toile.current, {
          reduit,
          onChoisir: (id) => {
            onAstreRef.current(id)
            allerRef.current(id)
          },
          onFondu: setFondu,
        })
        setEtat('pret')
      })
      .catch(() => vivant && setEtat('repli'))
    return () => {
      vivant = false
      scene.current?.detruire()
      scene.current = null
    }
  }, [])

  /*
   * Un astre choisi au panneau (les pastilles) : le même voyage. Seulement
   * quand l'astre CHANGE : à l'ouverture, l'élève choisit d'abord dans
   * l'espace (la scène devenue prête ne doit pas partir seule vers la Terre).
   */
  const precedent = useRef(astre)
  useEffect(() => {
    if (precedent.current === astre) return
    precedent.current = astre
    if (etat === 'pret' && cible.current !== astre) aller(astre)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [astre, etat])

  useEffect(() => {
    if (phase === 'surface') scene.current?.regler(hauteur)
  }, [hauteur, phase])

  useEffect(() => {
    if (phase === 'surface') scene.current?.bille(parcouru)
  }, [parcouru, phase])

  useEffect(() => {
    if (arrivee && phase === 'surface') scene.current?.impact(g, dureePoussiere)
  }, [arrivee, phase, g, dureePoussiere])

  if (etat === 'repli') return <>{repli}</>

  return (
    <div className={`labo3d labo3d--${phase}`}>
      <canvas ref={toile} className="labo3d__toile" aria-hidden="true" />
      <p className="sr-only" aria-live="polite">
        {phase === 'espace' ? 'Trois astres dans l’espace : la Terre, la Lune et Mars. Choisissez-en un.' : description}
      </p>
      {/* Le fondu entre l'espace et la surface. */}
      <div className={`labo3d__fondu${fondu ? ' labo3d__fondu--visible' : ''}`} aria-hidden="true" />
      {etat === 'chargement' ? <p className="labo3d__attente">Préparation de l’espace…</p> : null}
      {phase === 'espace' && etat === 'pret' ? (
        <div className="labo3d__choix" role="group" aria-label="Choisir un astre">
          <p className="labo3d__titre">Où lâcher la bille ?</p>
          <div className="labo3d__astres">
            {ASTRES_AFFICHES.map((a) => (
              <button
                key={a.id}
                type="button"
                className="labo3d__astre"
                onClick={() => {
                  onAstre(a.id)
                  aller(a.id)
                }}
              >
                <strong>{a.nom}</strong>
                <span>g = {a.g} m/s²</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {phase === 'surface' ? (
        <button
          type="button"
          className="labo3d__retour"
          onClick={() => {
            cible.current = null
            scene.current?.espace()
            setPhase('espace')
          }}
        >
          Changer d’astre
        </button>
      ) : null}
    </div>
  )
}
