import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { api } from '../api'
import { concours } from '../api/server'
import { AppBar, Banner, Button, EmptyState, Progress, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { AllerA } from '../components/ActionVide'

/**
 * Passer un concours (16/12).
 *
 * « Participer » menait au moteur des tests de compétence, qui ne charge les
 * questions que pour un professeur : l'élève voyait zéro question, le chrono à
 * zéro, et sa copie ne parvenait jamais au concours. Les questions se lisent
 * ici par la vue publique des tests, et la copie part à
 * `/contests/:id/submit`, qui corrige et classe.
 *
 * Pas de chrono : un concours se ferme à une date, pas au bout de N minutes.
 * Une question à la fois, comme les tests, parce que c'est lisible sur un
 * téléphone.
 */
export function PasserConcours() {
  const { id = '' } = useParams()
  const { state } = useLocation()
  const testIdRecu = (state as { testId?: string } | null)?.testId ?? ''

  // Le test vient de la carte du concours ; après un rechargement de la page,
  // on le retrouve dans la liste des concours.
  const questions = useAsync(async () => {
    let testId = testIdRecu
    if (!testId) {
      const { contests } = await concours.liste()
      testId = contests.find((c) => c.id === id)?.test_id ?? ''
    }
    return testId ? api.testQuestions(testId) : []
  }, [id, testIdRecu])
  const [rang, setRang] = useState(0)
  const [reponses, setReponses] = useState<Record<string, string>>({})
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [resultat, setResultat] =
    useState<{ score: number; correctCount: number; totalQuestions: number }>()

  const rendre = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      setResultat(await concours.rendre(id, reponses))
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Votre copie n’est pas partie. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  if (resultat) {
    return (
      <>
        <AppBar title="Copie rendue" onBack />
        <div className="screen screen--narrow stack stack--loose">
          <h1 className="page-title">
            {resultat.correctCount} bonne{resultat.correctCount > 1 ? 's' : ''}{' '}
            réponse{resultat.correctCount > 1 ? 's' : ''} sur{' '}
            {resultat.totalQuestions}
          </h1>
          <p className="muted">
            Le classement et les points sont donnés à la fermeture du concours.
          </p>
          <Link className="btn btn--primary" to="/concours">
            Voir les concours
          </Link>
        </div>
      </>
    )
  }

  if (questions.loading) {
    return (
      <div className="screen">
        <Skeleton height={48} count={5} />
      </div>
    )
  }

  if (questions.error) {
    return (
      <div className="screen stack">
        <Banner tone="ko">{questions.error}</Banner>
        <Button onClick={questions.reload}>Réessayer</Button>
      </div>
    )
  }

  const liste = questions.data ?? []
  const question = liste[rang]
  if (!question) {
    return (
      <>
        <AppBar title="Concours" onBack />
        <div className="screen">
          <EmptyState
            icon="clipboard"
            title="Ce concours n’a pas encore de questions"
            description="Revenez plus tard : il s’ouvrira dès qu’elles seront prêtes."
            action={<AllerA vers="/concours">Voir les concours</AllerA>}
          />
        </div>
      </>
    )
  }

  const choisie = reponses[question.id]
  const derniere = rang === liste.length - 1

  return (
    <>
      <AppBar title={`Question ${rang + 1} sur ${liste.length}`} onBack />
      <div className="screen screen--narrow stack stack--loose">
        <Progress value={(rang + 1) / liste.length} label={`Question ${rang + 1} sur ${liste.length}`} />
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <h2>{question.statement}</h2>

        <div className="stack stack--tight">
          {question.options.map((option) => (
            <button
              key={option.key}
              type="button"
              className="choice"
              aria-pressed={choisie === option.key}
              onClick={() =>
                setReponses((avant) => ({ ...avant, [question.id]: option.key }))
              }
            >
              <span className="chip">{option.key}</span>
              {option.text}
            </button>
          ))}
        </div>

        <Button
          block
          disabled={!choisie}
          occupe={envoi}
          libelleOccupe="Envoi…"
          onClick={() => (derniere ? void rendre() : setRang((r) => r + 1))}
        >
          {derniere ? 'Rendre ma copie' : 'Question suivante'}
        </Button>
      </div>
    </>
  )
}
