import { useEffect, useState } from 'react'

import type { LigneDesMedailles } from '../api/server'

/**
 * Les pièces des Olympiades EduQuali (20/12), partagées par l'app et le site.
 *
 * Le récit : une saison est le tour de Guinée, vingt villes de Conakry à
 * Nzérékoré. Une équipe avance d'une ville chaque semaine où son relais est
 * complet. Le dessin porte un nom ; la ville atteinte se lit aussi en texte.
 */

export function TourDeGuinee({
  villes,
  etapes,
  equipe,
  depuis,
}: {
  villes: string[]
  /** Les relais complets de l'équipe : la ville atteinte. */
  etapes?: number
  equipe?: string
  /**
   * La ville vue à la dernière visite (20/12). Si l'équipe a avancé depuis,
   * la pastille part de là et glisse jusqu'à la nouvelle ville, une fois.
   */
  depuis?: number
}) {
  const avance = etapes !== undefined && depuis !== undefined && etapes > depuis
  const [affiche, setAffiche] = useState(avance ? depuis : etapes)
  useEffect(() => {
    if (!avance) {
      setAffiche(etapes)
      return
    }
    const t = window.setTimeout(() => setAffiche(etapes), 500)
    return () => window.clearTimeout(t)
  }, [avance, etapes])
  const atteinte = Math.max(0, Math.min(affiche ?? 0, villes.length - 1))
  return (
    <ol
      className="tour-guinee"
      aria-label={
        equipe
          ? `${equipe} est à ${villes[atteinte]}, étape ${atteinte + 1} sur ${villes.length}`
          : `Le tour de Guinée : ${villes.length} villes, de ${villes[0]} à ${villes.at(-1)}`
      }
    >
      {villes.map((ville, i) => (
        <li
          key={ville}
          className={[
            'tour-guinee__ville',
            etapes !== undefined && i <= atteinte ? 'tour-guinee__ville--atteinte' : '',
            etapes !== undefined && i === atteinte ? 'tour-guinee__ville--ici' : '',
            avance && affiche === etapes && i === atteinte ? 'tour-guinee__ville--arrivee' : '',
          ].join(' ').trim()}
        >
          <span className="tour-guinee__point" aria-hidden="true" />
          <span className="tour-guinee__nom">{ville}</span>
        </li>
      ))}
    </ol>
  )
}

export function TableauDesMedailles({
  lignes,
  titre,
  vide,
}: {
  lignes: LigneDesMedailles[]
  titre: string
  /** Ce qui s'affiche avant la première épreuve terminée. */
  vide: string
}) {
  return (
    <section className="medailles" aria-label={titre}>
      <h3 className="medailles__titre">{titre}</h3>
      {lignes.length === 0 ? (
        <p className="medailles__vide">{vide}</p>
      ) : (
        <table className="medailles__table">
          <thead>
            <tr>
              <th scope="col">Équipe</th>
              <th scope="col"><abbr title="Médailles d’or">Or</abbr></th>
              <th scope="col"><abbr title="Médailles d’argent">Arg.</abbr></th>
              <th scope="col"><abbr title="Médailles de bronze">Br.</abbr></th>
              <th scope="col">Ville</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => (
              <tr key={l.cle}>
                <th scope="row">
                  <span className="medailles__rang">{i + 1}</span> {l.nom}
                </th>
                <td>{l.or}</td>
                <td>{l.argent}</td>
                <td>{l.bronze}</td>
                <td>{l.ville}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** « lundi 11 janvier » */
export function dateEnMots(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}
