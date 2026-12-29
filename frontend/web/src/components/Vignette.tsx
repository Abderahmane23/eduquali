import { useState } from 'react'
import { Link } from 'react-router-dom'

import { adresseDeLaVignette } from '../api/server'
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

/**
 * Une carte vidéo, à la manière de YouTube : la miniature, puis le titre sur
 * deux lignes, l'auteur et une ligne de détails.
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
}) {
  const [photoRatee, setPhotoRatee] = useState(false)
  const initiales = (auteur ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0]?.toUpperCase())
    .join('')

  return (
    <Link className="carte-video" to={vers}>
      <VignetteDeCours coursId={coursId} sujet={sujet} secondes={secondes} />
      <span className="carte-video__corps">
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
        <span className="carte-video__texte">
          <strong className="carte-video__titre">{titre}</strong>
          {auteur ? <span className="muted small">{auteur}</span> : null}
          {details ? <span className="faint micro">{details}</span> : null}
        </span>
      </span>
    </Link>
  )
}
