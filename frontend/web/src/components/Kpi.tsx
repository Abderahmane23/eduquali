import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/**
 * Les chiffres en tête d'un tableau de bord (27/12).
 *
 * Inspirés des tableaux de bord mobiles les plus utilisés : une petite
 * étiquette, le chiffre, une ligne qui le situe — et la tuile entière mène au
 * détail. Quatre au plus, deux par rangée sur un téléphone, quatre sur un
 * ordinateur. Un chiffre illisible s'écrit « — », jamais zéro.
 */
export function Kpis({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <section className="kpis" aria-label={libelle}>
      {children}
    </section>
  )
}

export function Kpi({
  libelle,
  valeur,
  sous,
  vers,
  onClick,
}: {
  libelle: string
  valeur: string
  sous?: string
  vers?: string
  onClick?: () => void
}) {
  const contenu = (
    <>
      <span className="kpi__libelle">{libelle}</span>
      <span className="kpi__valeur">{valeur}</span>
      {sous ? <span className="kpi__sous">{sous}</span> : null}
    </>
  )
  if (vers) {
    return (
      <Link className="kpi kpi--lien" to={vers}>
        {contenu}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" className="kpi kpi--lien" onClick={onClick}>
        {contenu}
      </button>
    )
  }
  return <div className="kpi">{contenu}</div>
}

/** Un état en pastille : un mot, une couleur, jamais la couleur seule. */
export function Etat({ ton, children }: { ton: 'ok' | 'attention' | 'ko' | 'neutre'; children: ReactNode }) {
  return <span className={`etat etat--${ton}`}>{children}</span>
}
