import { useEffect, useState } from 'react'

import { questionsDuJour as api, type QuestionDuJour } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { celebrer, vibrer } from './Reussite'
import { Button, Dialogue } from './ui'
import { Chouette } from './Chouette'

/**
 * Les questions du jour (20/12), en fenêtre sur l'accueil de l'élève.
 *
 * Trois questions, l'une après l'autre. Après chaque réponse : la bonne en
 * vert, l'explication, « +10 points » la première fois, et « Continuer ».
 * Après la dernière explication, « Terminer » la ferme : elle ne se ferme plus
 * seule (30/12, revue — quatre secondes ne suffisaient pas). Fermée avant la fin, elle
 * revient à la prochaine ouverture de l'accueil, là où l'élève s'était
 * arrêté ; les trois répondues, elle ne s'ouvre plus de la journée.
 */
interface Reponse {
  choisie: string | null
  juste: boolean
  correcte: string
  explication: string
  points: number
}

export function QuestionDuJour({ ouvrirSeule = true }: { ouvrirSeule?: boolean }) {
  const etat = useAsync(() => api.lire(), [])
  const [ouvert, setOuvert] = useState(false)
  const [index, setIndex] = useState(0)
  const [reponses, setReponses] = useState<Record<string, Reponse>>({})
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const questions: QuestionDuJour[] = etat.data?.questions ?? []

  // On s'ouvre sur la première question sans réponse, s'il en reste une.
  // Pas par-dessus une invitation qui attend (30/12) : la petite carte reste.
  useEffect(() => {
    if (questions.length === 0 || !ouvrirSeule) return
    const premiere = questions.findIndex((q) => !q.repondue)
    if (premiere === -1) return
    setIndex(premiere)
    setOuvert(true)
  }, [questions, ouvrirSeule])

  const q = questions[index]
  const derniere = index === questions.length - 1
  const reponse = q ? reponses[q.id] : undefined

  if (!q) return null

  /*
   * Fermée avant la fin (27/12, soir) : une petite carte reste dans la
   * colonne de l'accueil, avec ce qu'il reste et de quoi reprendre. Sans
   * elle, les questions ne revenaient qu'à la prochaine ouverture.
   */
  if (!ouvert) {
    const restantes = questions.filter((x) => !x.repondue && !reponses[x.id])
    if (restantes.length === 0) return null
    return (
      <section className="card question-du-jour-carte" aria-label="Questions du jour">
        <span className="question-du-jour-carte__etiquette">Questions du jour · 1 min</span>
        <p className="question-du-jour-carte__reste">
          {restantes.length} question{restantes.length > 1 ? 's' : ''} sur {questions.length}
          {restantes.length > 1 ? ' attendent' : ' attend'} votre réponse.
        </p>
        <Button
          variant="ghost"
          onClick={() => {
            setIndex(questions.indexOf(restantes[0]))
            setOuvert(true)
          }}
        >
          Répondre
        </Button>
      </section>
    )
  }

  async function repondre(id: string) {
    if (!q || reponse || envoi) return
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await api.repondre(q.id, id)
      setReponses((avant) => ({ ...avant, [q.id]: { choisie: id, ...r } }))
      if (r.juste) {
        vibrer(30)
        void celebrer({ leger: true })
      }
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La réponse n’a pas été enregistrée.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre={`Question du jour · ${index + 1} sur ${questions.length}`} onFermer={() => setOuvert(false)}>
      {/* La chouette réfléchit avec l'élève, puis applaudit ou encourage (21/12). */}
      <div className="question-du-jour__tete">
        <Chouette pose={!reponse ? 'reflechit' : reponse.juste ? 'bravo' : 'courage'} taille={48} />
        <p className="question-du-jour__question">{q.question}</p>
      </div>
      <div className="question-du-jour__reponses">
        {q.reponses.map((r) => {
          const etatReponse = !reponse
            ? 'libre'
            : r.id === reponse.correcte
              ? 'vraie'
              : r.id === reponse.choisie
                ? 'fausse'
                : 'neutre'
          return (
            <button
              key={r.id}
              type="button"
              className="question-du-jour__reponse"
              data-etat={etatReponse}
              disabled={Boolean(reponse) || envoi}
              onClick={() => void repondre(r.id)}
            >
              {r.libelle}
            </button>
          )
        })}
      </div>

      {reponse && (
        <div className="question-du-jour__suite" role="status">
          <p className="question-du-jour__verdict">
            {reponse.juste ? 'Juste.' : 'Ce n’est pas ça.'}
            {reponse.points > 0 ? <span className="question-du-jour__points"> +{reponse.points} points</span> : null}
          </p>
          <p className="question-du-jour__explication">{reponse.explication}</p>
          {derniere ? (
            <Button onClick={() => setOuvert(false)}>Terminer</Button>
          ) : (
            <Button onClick={() => setIndex((n) => n + 1)}>Continuer</Button>
          )}
        </div>
      )}
      {erreur && <p className="question-du-jour__verdict" role="alert">{erreur}</p>}
    </Dialogue>
  )
}
