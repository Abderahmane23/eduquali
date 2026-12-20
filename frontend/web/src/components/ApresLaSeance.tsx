import { useState } from 'react'

import { apresSeance as api, type ApresSeance } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { celebrer, vibrer } from './Reussite'

/**
 * Deux questions juste après une séance (20/12) : retenir ce qu'on vient
 * d'entendre, en vingt secondes.
 *
 * La carte apparaît dans les 48 heures qui suivent une séance suivie, et
 * disparaît quand les deux réponses sont données. Ce qui a été répondu est
 * gardé dans ce navigateur ; la correction n'inscrit rien dans le quiz.
 */
function dejaFaite(seanceId: string): boolean {
  try {
    return window.localStorage.getItem(`apres-seance:${seanceId}`) === 'fait'
  } catch {
    return false
  }
}

export function ApresLaSeance() {
  const etat = useAsync<ApresSeance>(() => api.lire(), [])
  const [reponses, setReponses] = useState<Record<string, { choisie: string; juste: boolean; correctes: string[] }>>({})
  const [cachee, setCachee] = useState(false)

  const seance = etat.data?.seance
  const etapes = etat.data?.etapes ?? []
  if (etat.error || !seance || etapes.length === 0 || cachee || dejaFaite(seance.id)) return null

  const toutesRepondues = etapes.every((e) => reponses[e.etapeId])
  const justes = etapes.filter((e) => reponses[e.etapeId]?.juste).length

  async function repondre(etapeId: string, id: string) {
    if (!seance || reponses[etapeId]) return
    try {
      const r = await api.corriger(etapeId, [id])
      const correctes = r.correctes.filter((c): c is string => typeof c === 'string')
      const suivantes = { ...reponses, [etapeId]: { choisie: id, juste: r.juste, correctes } }
      setReponses(suivantes)
      if (r.juste) vibrer(30)
      if (etapes.every((e) => suivantes[e.etapeId])) {
        try {
          window.localStorage.setItem(`apres-seance:${seance.id}`, 'fait')
        } catch {
          // Sans stockage, la carte reviendra jusqu'à la fin des 48 heures.
        }
        if (etapes.every((e) => suivantes[e.etapeId]?.juste)) void celebrer({ leger: true })
      }
    } catch {
      // Une correction perdue n'est pas grave : on peut réessayer le choix.
    }
  }

  return (
    <section className="apres-seance card" aria-label={`Deux questions sur ${seance.titre}`}>
      <p className="apres-seance__titre">Après votre séance de {seance.titre} : deux questions</p>
      {etapes.map((e, rang) => {
        const r = reponses[e.etapeId]
        return (
          <div className="apres-seance__question" key={e.etapeId}>
            <p className="apres-seance__enonce">{rang + 1}. {e.question}</p>
            <div className="question-du-jour__reponses">
              {e.reponses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="question-du-jour__reponse"
                  data-etat={!r ? 'libre' : r.correctes.includes(a.id) ? 'vraie' : r.choisie === a.id ? 'fausse' : 'neutre'}
                  disabled={Boolean(r)}
                  onClick={() => void repondre(e.etapeId, a.id)}
                >
                  {a.libelle}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      {toutesRepondues && (
        <div className="row row--between">
          <p className="question-du-jour__verdict" role="status">
            {justes} sur {etapes.length}. {justes === etapes.length ? 'Bien retenu.' : 'Les bonnes réponses sont en vert.'}
          </p>
          <button type="button" className="btn btn--quiet" onClick={() => setCachee(true)}>Fermer</button>
        </div>
      )}
    </section>
  )
}
