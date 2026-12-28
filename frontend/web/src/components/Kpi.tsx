import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Icon, type IconName } from './ui'

export type TonDeTuile = 'violette' | 'jaune' | 'vert' | 'rouge'

/** Une icône dans sa pastille teintée : le repère d'une tuile ou d'une ligne. */
export function TuileIcone({ icone, ton = 'violette' }: { icone: IconName; ton?: TonDeTuile }) {
  return (
    <span className={`tuile-icone tuile-icone--${ton}`} aria-hidden="true">
      <Icon name={icone} size={18} />
    </span>
  )
}

/**
 * Le petit dessin d'une tuile : une barre par valeur, la plus grande à pleine
 * hauteur. Rien sous deux valeurs — une barre seule ne dessine rien.
 */
export function MiniBarres({ valeurs }: { valeurs: number[] }) {
  const max = Math.max(0, ...valeurs)
  if (valeurs.length < 2 || max === 0) return null
  return (
    <span className="mini-barres" aria-hidden="true">
      {valeurs.map((v, i) => (
        <i key={i} style={{ height: `${Math.max(8, Math.round((v / max) * 100))}%` }} />
      ))}
    </span>
  )
}

/**
 * Les chiffres en tête d'un tableau de bord (27/12).
 *
 * Inspirés des tableaux de bord mobiles les plus utilisés : une petite
 * étiquette, le chiffre, une ligne qui le situe — et la tuile entière mène au
 * détail. Quatre au plus, deux par rangée sur un téléphone, quatre sur un
 * ordinateur. Un chiffre illisible s'écrit « — », jamais zéro.
 */
export function Kpis({ libelle, seul = false, children }: { libelle: string; seul?: boolean; children: ReactNode }) {
  return (
    <section className={seul ? 'kpis kpis--seul' : 'kpis'} aria-label={libelle}>
      {children}
    </section>
  )
}

/**
 * Une tuile de chiffre.
 *
 * Le 27/12 (soir), les tuiles grandissent : une icône dans une pastille
 * teintée devant l'étiquette, le chiffre en grand, et en bas la ligne qui le
 * situe avec, quand il y en a un, un petit dessin des données (`extra`) —
 * les minutes de chaque séance, les initiales des premiers élèves.
 */
export function Kpi({
  libelle,
  valeur,
  sous,
  vers,
  onClick,
  icone,
  ton = 'violette',
  extra,
}: {
  libelle: string
  valeur: string
  sous?: string
  vers?: string
  onClick?: () => void
  icone?: IconName
  ton?: TonDeTuile
  extra?: ReactNode
}) {
  const contenu = (
    <>
      <span className="kpi__libelle">
        {icone ? <TuileIcone icone={icone} ton={ton} /> : null}
        {libelle}
      </span>
      <span className="kpi__valeur">{valeur}</span>
      {sous || extra ? (
        <span className="kpi__bas">
          {sous ? <span className="kpi__sous">{sous}</span> : <span />}
          {extra}
        </span>
      ) : null}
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
