import { useState } from 'react'

import { questionDuJour as api, type QuestionDuJour as Donnees } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { celebrer, vibrer } from './Reussite'

/**
 * La question du jour (20/12) : une micro-action de dix secondes.
 *
 * Une question, une réponse d'un geste, la correction aussitôt. Elle compte
 * dans la série de la semaine. Sans quiz publié à tirer, la carte ne
 * s'affiche pas : l'accueil a assez à proposer pour ne pas montrer un vide.
 */
export function QuestionDuJour() {
  const etat = useAsync<Donnees>(() => api.lire(), [])
  const [choisie, setChoisie] = useState<string | null>(null)
  const [resultat, setResultat] = useState<{ juste: boolean; correctes: string[] } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const q = etat.data?.question
  if (etat.error || !q) return null

  const deja = etat.data?.deja
  const correction = resultat
    ?? (deja ? { juste: deja.juste, correctes: deja.correctes.filter((c): c is string => typeof c === 'string') } : null)

  async function repondre(id: string) {
    if (!q || correction || envoi) return
    setChoisie(id)
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await api.repondre(q.etapeId, [id])
      const correctes = r.correctes.filter((c): c is string => typeof c === 'string')
      setResultat({ juste: r.juste, correctes })
      if (r.juste) {
        vibrer(30)
        void celebrer({ leger: true })
      }
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La réponse n’a pas été enregistrée.')
      setChoisie(null)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="question-du-jour card" aria-labelledby="question-du-jour-titre">
      <p id="question-du-jour-titre" className="question-du-jour__titre">La question du jour</p>
      <p className="question-du-jour__question">{q.question}</p>
      <div className="question-du-jour__reponses">
        {q.reponses.map((r) => {
          const etatReponse = !correction
            ? choisie === r.id ? 'choisie' : 'libre'
            : correction.correctes.includes(r.id)
              ? 'vraie'
              : choisie === r.id
                ? 'fausse'
                : 'neutre'
          return (
            <button
              key={r.id}
              type="button"
              className="question-du-jour__reponse"
              data-etat={etatReponse}
              disabled={Boolean(correction) || envoi}
              onClick={() => void repondre(r.id)}
            >
              {r.libelle}
            </button>
          )
        })}
      </div>
      {correction && (
        <p className="question-du-jour__verdict" role="status">
          {correction.juste
            ? 'Juste. Votre semaine compte. Prochaine question demain.'
            : 'Ce n’est pas ça : la bonne réponse est en vert. Prochaine question demain.'}
        </p>
      )}
      {erreur && <p className="question-du-jour__verdict" role="alert">{erreur}</p>}
    </section>
  )
}
