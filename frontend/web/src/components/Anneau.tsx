import type { ReactNode } from 'react'

/**
 * Un anneau de part, de 0 à 1.
 *
 * Dessiné en SVG, sans bibliothèque : un cercle de piste et un arc. Le texte
 * est dans la page, pas dans le dessin — il se lit, se traduit et se copie.
 * Le dessin porte un nom pour qui ne le voit pas.
 *
 * Dans son propre fichier parce que deux pages le dessinent : le tableau de
 * bord d'une école, et la page d'accueil qui le montre en exemple. L'importer
 * depuis l'écran ferait télécharger tout l'espace école à un visiteur.
 */
export function Anneau({
  valeur,
  description,
  children,
}: {
  valeur: number
  description: string
  children: ReactNode
}) {
  const rayon = 52
  const tour = 2 * Math.PI * rayon
  const plein = Math.min(1, Math.max(0, valeur)) * tour

  return (
    <div className="anneau" role="img" aria-label={description}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="anneau__piste" cx="60" cy="60" r={rayon} />
        <circle
          className="anneau__valeur"
          cx="60"
          cy="60"
          r={rayon}
          strokeDasharray={`${plein} ${tour}`}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="anneau__centre" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}
