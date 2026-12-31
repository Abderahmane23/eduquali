import { useState } from 'react'
import { DotsThreeVertical } from '@phosphor-icons/react/dist/csr/DotsThreeVertical'
import { Link } from 'react-router-dom'

import { adresseDeLaVignette } from '../api/server'
import { relative } from '../lib/format'
import { MenuDuCours, type ActionsDuCours } from './MenuDuCours'
import { MotifDeMatiere } from './Motif'

/** « 1:05:12 », « 12:04 » : la durée comme sous une vidéo. */
export function dureeDeVideo(secondes: number): string {
  const s = Math.max(0, Math.round(secondes))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

/**
 * La miniature d'un cours vidéo (19/12).
 *
 * Demande du propriétaire : chaque vidéo a sa miniature, tirée de la vidéo,
 * ou une vignette par défaut, partout où elle s'affiche. L'image vient du
 * serveur (`/courses/:id/cover`) ; si aucune vidéo n'est prête, l'image
 * échoue et la vignette par défaut prend sa place — la matière sur la
 * couleur de la marque, et le signe « lecture ».
 *
 * Toujours en 16:9, la place réservée avant le chargement : rien ne saute.
 */
export function VignetteDeCours({
  coursId,
  sujet,
  secondes,
  petite = false,
}: {
  coursId: string
  sujet?: string | null
  secondes?: number
  petite?: boolean
}) {
  const [ratee, setRatee] = useState(false)
  const adresse = adresseDeLaVignette(coursId)

  return (
    <span className={petite ? 'vignette vignette--petite' : 'vignette'}>
      {adresse && !ratee ? (
        <img
          className="vignette__image"
          src={adresse}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setRatee(true)}
        />
      ) : (
        // La matière dessinée (27/12) plutôt qu'une tuile violette : trois
        // cours sans miniature ne font plus trois rectangles identiques.
        <span className="vignette__defaut" aria-hidden="true">
          <MotifDeMatiere sujet={sujet} className="vignette__motif" />
        </span>
      )}
      {secondes && secondes > 0 && !petite ? (
        <span className="vignette__duree">{dureeDeVideo(secondes)}</span>
      ) : null}
    </span>
  )
}

/** Les vues ne s'affichent qu'à partir de dix (31/12) : « 2 vues » dessert un cours neuf. */
export const VUES_AFFICHEES_DES = 10

/** « 1 200 vues », « 1,2 k vues » au-delà de 10 000, ou rien sous le seuil. */
export function vuesLisibles(vues: number): string | null {
  if (!(vues >= VUES_AFFICHEES_DES)) return null
  if (vues < 10_000) return `${vues.toLocaleString('fr-FR')} vues`
  if (vues < 1_000_000) return `${(vues / 1000).toFixed(1).replace('.', ',').replace(',0', '')} k vues`
  return `${(vues / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M vues`
}

/**
 * Une carte vidéo, à la manière de YouTube : la miniature, puis le titre sur
 * deux lignes, l'auteur et une ligne de détails.
 *
 * Depuis le 31/12, d'après le croquis du propriétaire :
 *   * la ligne « ▷ 1 200 vues · il y a 5 j » (les vues à partir de dix) ;
 *   * la barre de ce que l'élève a vu, sous la miniature ;
 *   * les trois points en haut à droite, qui ouvrent le menu du cours. Le
 *     bouton est à côté du lien, pas dedans : un bouton dans un lien ne se
 *     lit pas au clavier ni au lecteur d'écran.
 * Sur un téléphone, la carte se couche : la miniature à gauche, le texte à
 * droite (`app.css`).
 */
export function CarteVideo({
  coursId,
  titre,
  auteur,
  sujet,
  secondes,
  details,
  vers,
  photo,
  vues,
  publieLe,
  avancement,
  actions,
}: {
  coursId: string
  titre: string
  auteur?: string | null
  sujet?: string | null
  secondes?: number
  details?: string
  vers: string
  /** La photo que le professeur montre (lot 9) ; les initiales sinon. */
  photo?: string
  vues?: number
  /** La date de publication, en ISO : « il y a 5 j ». */
  publieLe?: string
  /** Ce que l'élève a vu, de 0 à 1. */
  avancement?: number
  /** Le menu « ⋮ » ; absent, pas de trois points. */
  actions?: ActionsDuCours
}) {
  const [photoRatee, setPhotoRatee] = useState(false)
  const [menu, setMenu] = useState(false)
  const initiales = (auteur ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0]?.toUpperCase())
    .join('')
  // Chaque morceau tient sur sa ligne : « il y a 5 min » ne se coupe pas.
  const meta = [vuesLisibles(vues ?? 0), publieLe ? relative(publieLe) : null].filter((m): m is string => Boolean(m))
  const vu = avancement !== undefined ? Math.max(0, Math.min(1, avancement)) : 0

  return (
    <div className="carte-video">
      {/* La miniature mène au même cours ; hors du parcours du clavier, pour
          que le cours ne se lise pas deux fois de suite. */}
      <Link className="carte-video__miniature" to={vers} tabIndex={-1} aria-hidden="true">
        <VignetteDeCours coursId={coursId} sujet={sujet} secondes={secondes} />
        {vu > 0 ? (
          <span className="carte-video__vu">
            <span style={{ inlineSize: `${Math.round(vu * 100)}%` }} />
          </span>
        ) : null}
      </Link>
      <div className="carte-video__corps">
        {photo && !photoRatee ? (
          <img
            className="carte-video__avatar carte-video__avatar--photo"
            src={photo}
            alt=""
            loading="lazy"
            onError={() => setPhotoRatee(true)}
          />
        ) : initiales ? (
          <span className="carte-video__avatar" aria-hidden="true">
            {initiales}
          </span>
        ) : null}
        <Link className="carte-video__texte" to={vers}>
          <strong className="carte-video__titre">{titre}</strong>
          {auteur ? <span className="muted small">{auteur}</span> : null}
          {meta.length > 0 ? (
            <span className="faint micro carte-video__meta">
              {meta.map((morceau, i) => (
                <span key={morceau} className="carte-video__bout">
                  {/* Le signe tient avec le premier morceau : jamais seul sur sa ligne. */}
                  {i === 0 ? <span aria-hidden="true">▷ </span> : ' · '}
                  {morceau}
                </span>
              ))}
            </span>
          ) : null}
          {details ? <span className="faint micro">{details}</span> : null}
          {vu > 0 ? <span className="sr-only">{`Vu à ${Math.round(vu * 100)} %`}</span> : null}
        </Link>
        {actions ? (
          <button
            type="button"
            className="carte-video__points"
            aria-label={`Plus d’actions : ${titre}`}
            aria-haspopup="dialog"
            onClick={() => setMenu(true)}
          >
            <DotsThreeVertical size={22} weight="bold" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {actions && menu ? <MenuDuCours actions={actions} onFermer={() => setMenu(false)} /> : null}
    </div>
  )
}
