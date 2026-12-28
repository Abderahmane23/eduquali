import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Icon, type IconName } from './ui'

export type TonDeTuile = 'violette' | 'jaune' | 'vert' | 'rouge'

/** « 142 », « 78 % », « 1 250 » : le nombre en tête, et ce qui le suit. */
function lireLeNombre(valeur: string): { n: number; reste: string } | null {
  const m = /^(\d[\d\s\u00a0\u202f]*)(.*)$/.exec(valeur)
  if (!m) return null
  const n = Number(m[1]!.replace(/\D/g, ''))
  return Number.isFinite(n) && n >= 2 ? { n, reste: m[2]! } : null
}

const calme = () =>
  typeof window === 'undefined'
  || typeof window.matchMedia !== 'function'
  || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Le chiffre monte de zéro à sa valeur, une fois, à l'arrivée (28/12).
 *
 * Six cents millisecondes, ralenties à la fin. Rien ne bouge quand le
 * système demande moins d'animations, ni quand la valeur n'est pas un
 * nombre (« — »). Les valeurs suivantes s'affichent sans recompter.
 */
function ChiffreQuiMonte({ valeur }: { valeur: string }) {
  const lu = lireLeNombre(valeur)
  const [affiche, setAffiche] = useState(() => (lu && !calme() ? `0${lu.reste}` : valeur))
  const monte = useRef(false)

  useEffect(() => {
    const nombre = lireLeNombre(valeur)
    if (monte.current || !nombre || calme()) {
      setAffiche(valeur)
      return
    }
    monte.current = true
    const debut = performance.now()
    let image = 0
    const tour = (t: number) => {
      const p = Math.min(1, (t - debut) / 600)
      if (p >= 1) {
        setAffiche(valeur)
        return
      }
      const lisse = 1 - (1 - p) ** 3
      setAffiche(`${Math.round(nombre.n * lisse).toLocaleString('fr-FR')}${nombre.reste}`)
      image = requestAnimationFrame(tour)
    }
    image = requestAnimationFrame(tour)
    return () => {
      cancelAnimationFrame(image)
      setAffiche(valeur)
    }
  }, [valeur])

  return <>{affiche}</>
}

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
      <span className="kpi__valeur">
        <ChiffreQuiMonte valeur={valeur} />
      </span>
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

/**
 * L'œil qui affiche ou masque un montant (28/12). Le mot suit l'œil : un
 * pictogramme seul ne dit pas ce qu'il fera.
 */
export function BasculeMontant({ visible, onBasculer }: { visible: boolean; onBasculer: () => void }) {
  return (
    <button
      type="button"
      className="bascule-montant"
      aria-pressed={visible}
      onClick={onBasculer}
    >
      <Icon name={visible ? 'eye-off' : 'eye'} size={18} />
      {visible ? 'Masquer' : 'Afficher'}
    </button>
  )
}

/** Un état en pastille : un mot, une couleur, jamais la couleur seule. */
export function Etat({ ton, children }: { ton: 'ok' | 'attention' | 'ko' | 'neutre'; children: ReactNode }) {
  return <span className={`etat etat--${ton}`}>{children}</span>
}
