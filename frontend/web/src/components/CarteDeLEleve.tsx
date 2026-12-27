import { useState } from 'react'

import type { Progression } from '../api/server'
import { dureeEnMots } from '../lib/format'
import { BadgeDessine } from './BadgeDessine'
import { MaSemaine, niveauDe, nombreDe } from './MaSemaine'
import { Dialogue, Icon } from './ui'

/**
 * La carte de l'élève, en tête de son accueil.
 *
 * Le croquis du 27/12 avait remplacé « Bonjour Aïssatou. », les points et le
 * classement par « Nom · classe », les badges et « Reprendre ». Le soir même,
 * le propriétaire trouve l'accueil plat et vide : la carte grandit. Ses
 * initiales, son nom et sa classe, ses badges, et trois chiffres qui lui
 * appartiennent — le temps suivi cette semaine, sa série, l'objectif de la
 * semaine. Toujours sans salutation, sans points et sans classement.
 *
 * « Reprendre » est parti dans la section « Continuer », avec une carte par
 * chose commencée. Le détail de la semaine (le prochain badge, « Envoyer à
 * mes parents ») s'ouvre dans une fenêtre depuis « Mes badges » : il était
 * une carte entière plus bas, qui répétait ces trois chiffres.
 */
export function CarteDeLEleve({
  nom,
  classe,
  ecole,
  progression,
  minutesSemaine,
}: {
  nom: string
  classe: string | null
  /** L'école où il est inscrit, sur la même ligne que la classe. */
  ecole: string | null
  progression: Progression | null | undefined
  /** Les minutes suivies depuis lundi, comptées par le serveur. */
  minutesSemaine: number | undefined
}) {
  const [semaineOuverte, setSemaineOuverte] = useState(false)
  const obtenus = progression?.badges.filter((b) => b.obtenu) ?? []
  const semaines = progression?.serie.semaines ?? 0
  const fait = progression?.objectif.fait ?? 0
  const cible = progression?.objectif.cible ?? 2
  const initiales = nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0]?.toUpperCase())
    .join('')

  return (
    <section className="carte-eleve" aria-label="Mon profil">
      <div className="carte-eleve__id">
        <span className="carte-eleve__avatar" aria-hidden="true">
          {initiales || '?'}
        </span>
        <div className="carte-eleve__texte">
          <h1 className="carte-eleve__nom">{nom}</h1>
          {classe || ecole ? (
            <p className="carte-eleve__classe">{[classe, ecole].filter(Boolean).join(' · ')}</p>
          ) : null}
          <div className="carte-eleve__badges">
            {obtenus.slice(0, 6).map((b) => (
              <BadgeDessine key={b.id} id={b.id} niveau={niveauDe(b)} nombre={nombreDe(b)} taille={26} />
            ))}
            <button type="button" className="lien-bouton" onClick={() => setSemaineOuverte(true)}>
              {obtenus.length === 0 ? 'Voir les badges à gagner' : 'Mes badges'}
            </button>
          </div>
        </div>
      </div>

      <dl className="trois-chiffres">
        <div>
          <dt>Temps suivi</dt>
          <dd>{minutesSemaine === undefined ? '—' : dureeEnMots(minutesSemaine)}</dd>
          <dd className="trois-chiffres__sous">cette semaine</dd>
        </div>
        <div>
          <dt>Série</dt>
          <dd>
            <span className="trois-chiffres__flamme">
              <Icon name="sparkle" size={18} />
            </span>
            {progression ? `${semaines} semaine${semaines > 1 ? 's' : ''}` : '—'}
          </dd>
        </div>
        <div>
          <dt>Objectif</dt>
          <dd>
            <Anneau fait={fait} cible={cible} />
            {progression ? `${fait} sur ${cible}` : '—'}
          </dd>
          <dd className="trois-chiffres__sous">quiz ou séance</dd>
        </div>
      </dl>

      {semaineOuverte ? (
        <Dialogue titre="Votre semaine" onFermer={() => setSemaineOuverte(false)}>
          <MaSemaine />
        </Dialogue>
      ) : null}
    </section>
  )
}

/** L'objectif de la semaine en anneau : la part faite, sans pourcentage. */
function Anneau({ fait, cible }: { fait: number; cible: number }) {
  const r = 17
  const tour = 2 * Math.PI * r
  const part = cible > 0 ? Math.min(1, fait / cible) : 0
  return (
    <svg className="anneau-objectif" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r={r} className="anneau-objectif__fond" />
      {part > 0 ? (
        <circle
          cx="22"
          cy="22"
          r={r}
          className="anneau-objectif__fait"
          strokeDasharray={`${tour * part} ${tour}`}
          transform="rotate(-90 22 22)"
        />
      ) : null}
    </svg>
  )
}
