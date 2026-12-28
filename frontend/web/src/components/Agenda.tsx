/**
 * L'agenda des tableaux de bord (27/12, soir).
 *
 * La bande des sept prochains jours, un point sous ceux qui portent une
 * séance, puis une ligne par séance : l'heure à gauche, la séance dans sa
 * case. Celle qui commence est pleine, en violette ; les autres restent sur
 * le papier.
 *
 * Tout se lit en UTC, comme la grille des créneaux (`slots.ts`) : la Guinée y
 * est toute l'année, sans heure d'été.
 */
import type { ReactNode } from 'react'

import { matiereDe } from './Motif'

const JOURS_COURTS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam']
const JOURS_TITRE = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
const JOUR = 86_400_000

/** Minuit UTC du jour d'un instant. */
export function minuitUTC(t: number): number {
  const d = new Date(t)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/** « Auj. », « Demain », « Mar. 29 » : le jour d'une séance, sur une ligne d'agenda. */
export function jourCourt(iso: string, maintenant: number): string {
  const t = Date.parse(iso)
  const ecart = Math.round((minuitUTC(t) - minuitUTC(maintenant)) / JOUR)
  if (ecart === 0) return 'Auj.'
  if (ecart === 1) return 'Demain'
  const d = new Date(t)
  return `${JOURS_TITRE[d.getUTCDay()]} ${d.getUTCDate()}`
}

/** La bande des sept jours qui viennent, aujourd'hui en premier. */
export function SeptJours({ instants, maintenant }: { instants: number[]; maintenant: number }) {
  const premier = minuitUTC(maintenant)
  const marques = new Set(instants.map(minuitUTC))
  const jours = Array.from({ length: 7 }, (_, i) => premier + i * JOUR)
  return (
    <ol className="sept-jours" aria-label="Les sept prochains jours">
      {jours.map((jour, i) => {
        const d = new Date(jour)
        const seance = marques.has(jour)
        return (
          <li
            key={jour}
            className={seance ? 'sept-jours__jour sept-jours__jour--seance' : 'sept-jours__jour'}
            aria-current={i === 0 ? 'date' : undefined}
          >
            <span>{JOURS_COURTS[d.getUTCDay()]}</span>
            <b>{d.getUTCDate()}</b>
            <i aria-hidden="true" />
            {seance ? <span className="sr-only">, une séance</span> : null}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Une ligne d'agenda : le jour et l'heure à gauche, la case à droite.
 *
 * La case porte la couleur de sa matière sur son bord (28/12) : trois
 * séances de suite se distinguent d'un coup d'œil. Le nom de la matière
 * reste écrit — la couleur ne porte jamais seule le sens.
 */
export function Creneau({
  jour,
  heure,
  maintenant = false,
  matiere,
  children,
}: {
  jour: string
  heure: string
  maintenant?: boolean
  /** Le nom de la matière, ou le titre de la séance qui la contient. */
  matiere?: string | null
  children: ReactNode
}) {
  return (
    <li className="agenda-ligne">
      <span className="agenda-ligne__heure">
        {jour}
        <b>{heure}</b>
      </span>
      <div
        className={maintenant ? 'agenda-ligne__case agenda-ligne__case--maintenant' : 'agenda-ligne__case'}
        data-matiere={matiere ? matiereDe(matiere) : undefined}
      >
        {children}
      </div>
    </li>
  )
}
