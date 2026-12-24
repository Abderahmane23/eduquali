import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { type QuizDuCatalogue } from '../api/server'
import { Dialogue } from './ui'

/**
 * Ouvrir un quiz depuis une liste (24/12).
 *
 * Un quiz à faire s'ouvre d'un toucher. Un quiz déjà fait demande d'abord ce
 * qu'on vient y chercher : relire son résultat, ou le refaire. Avant, le
 * toucher relançait le chronomètre sans prévenir, et le résultat du premier
 * passage n'était plus lisible nulle part.
 *
 * La même pièce sert la liste des quiz et le carrousel de l'accueil : un quiz
 * fait se comporte pareil partout.
 */
export function OuvrirUnQuiz({
  quiz,
  className,
  children,
}: {
  quiz: QuizDuCatalogue
  className: string
  children: ReactNode
}) {
  const [ouvert, setOuvert] = useState(false)
  if (!quiz.passe) {
    return (
      <Link className={className} to={`/quiz/${quiz.id}`}>
        {children}
      </Link>
    )
  }
  return (
    <>
      <button type="button" className={`${className} carte-bouton`} aria-haspopup="dialog" onClick={() => setOuvert(true)}>
        {children}
      </button>
      {ouvert ? <QuizDejaFait quiz={quiz} onFermer={() => setOuvert(false)} /> : null}
    </>
  )
}

export function QuizDejaFait({ quiz, onFermer }: { quiz: QuizDuCatalogue; onFermer: () => void }) {
  return (
    <Dialogue titre={quiz.title} onFermer={onFermer}>
      {/* Le serveur garde la première réponse de chaque question (17/12) : on le dit avant de proposer de refaire. */}
      <p>
        Vous avez eu {quiz.passe?.justes ?? 0} sur {quiz.etapes}. Le refaire vous entraîne : c’est votre première
        réponse à chaque question qui compte.
      </p>
      <div className="row-actions">
        <Link className="btn btn--primary" to={`/quiz/${quiz.id}/mon-resultat`}>
          Voir le résultat
        </Link>
        <Link className="btn btn--ghost" to={`/quiz/${quiz.id}`}>
          Refaire le quiz
        </Link>
      </div>
    </Dialogue>
  )
}
