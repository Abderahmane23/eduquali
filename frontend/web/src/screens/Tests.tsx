import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, canGradeTests } from '../api'
import { useSession } from '../app/session'
import { AppGate } from '../components/AppGate'
import { MotDeChouette } from '../components/Chouette'
import { pasDuChrono } from '../lib/chronoDuTest'
import {
  AppBar,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Progress,
  Skeleton,
} from '../components/ui'
import { clock } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import type { TestResult } from '../api/types'
import { AllerA } from '../components/ActionVide'

/**
 * Les tests de competence (§10).
 *
 * **Le catalogue est public.** Un professeur qui n'a pas de compte doit pouvoir
 * voir qu'une certification existe dans sa matiere : c'est une des meilleures
 * raisons d'en ouvrir un, et la cacher derriere l'inscription revenait a la
 * garder pour ceux qui etaient deja convaincus.
 *
 * Passer le test, en revanche, se fait dans l'application. En acces direct a
 * Supabase, `submitTest` leve un 501 : corriger dans le navigateur
 * demanderait de lui livrer les bonnes reponses. Sans ce garde-fou, on
 * repondait a vingt questions avant d'apprendre que rien ne serait
 * enregistre.
 */
export function Tests() {
  const { session } = useSession()
  const navigate = useNavigate()
  const state = useAsync(
    () => api.tests(session?.teacherId),
    [session?.teacherId],
  )

  // Le test ne s'ouvre que si le backend sait le corriger *et* si le compte a
  // une fiche enseignant a certifier.
  const passable = canGradeTests && session?.teacherId != null

  return (
    <>
      <AppBar title="Tests de compétence" />
      <div className="screen stack">
        <p className="muted small">
          Une note au-dessus du seuil ajoute un badge « certifié » à votre fiche. C’est ce que les établissements regardent en premier.
        </p>

        {!passable ? (
          <AppGate action="passer un test" />
        ) : null}

        {state.loading ? (
          <Skeleton height={96} />
        ) : (state.data ?? []).length === 0 ? (
          <EmptyState
            title="Aucun test disponible"
            description="Les tests s’afficheront ici dès qu’un professeur en ouvre un."
            action={<AllerA vers="/profil/dossier">Compléter mon dossier</AllerA>}
          />
        ) : (
          <div className="stack grid-cards">
            {(state.data ?? []).map((test) => (
            <Card
              key={test.id}
              onClick={
                passable ? () => navigate(`/tests/${test.id}`) : undefined
              }
            >
              <div className="stack stack--tight">
                <div className="row row--between">
                  <strong>{test.title}</strong>
                  {test.certification ? (
                    <Chip tone="ok">{test.certification.score} %</Chip>
                  ) : null}
                </div>
                <div className="row muted small" style={{ gap: 'var(--espace-4)' }}>
                  <span className="row" style={{ gap: 'var(--espace-1)' }}>
                    <Icon name="clipboard" size={14} />
                    {test.questionCount} questions
                  </span>
                  <span className="row" style={{ gap: 'var(--espace-1)' }}>
                    <Icon name="clock" size={14} />
                    {test.durationMinutes} min
                  </span>
                </div>
              </div>
            </Card>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

/** L'échec d'envoi sans cause connue : la chouette le dit, sans bandeau. */
const ENVOI_RATE = 'Vos réponses ne sont pas parties. Réessayez.'

/** « 45 secondes », « 2 minutes » : le temps moyen laissé à une question. */
function tempsParQuestion(minutes: number, questions: number): string {
  const secondes = Math.round((minutes * 60) / questions)
  if (secondes < 90) return `${secondes} ${secondes > 1 ? 'secondes' : 'seconde'}`
  const m = Math.round(secondes / 60)
  return `${m} minutes`
}

/**
 * Passage du test (§10.3).
 *
 * Le chronomètre part au premier affichage des questions et la réponse n'est
 * plus modifiable une fois la question quittee.
 */
export function TestRunner() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const [started, setStarted] = useState(false)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  // `null` tant que le chronomètre n'est pas armé (21/12). Il valait zéro au
  // départ : au premier rendu après « Commencer le test », l'effet du temps
  // écoulé envoyait la copie vide, et le résultat s'affichait sans qu'une
  // seule question ait été vue.
  const [remaining, setRemaining] = useState<number | null>(null)
  const [result, setResult] = useState<TestResult>()
  const [submitting, setSubmitting] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const tests = useAsync(
    () => (session?.teacherId ? api.tests(session.teacherId) : Promise.resolve([])),
    [session?.teacherId],
  )
  const questions = useAsync(
    () => (started ? api.testQuestions(id) : Promise.resolve([])),
    [id, started],
  )

  const test = useMemo(
    () => (tests.data ?? []).find((t) => t.id === id),
    [tests.data, id],
  )

  // L'heure de fin fait foi : un onglet en arrière-plan ralentit les
  // minuteurs, pas l'horloge.
  const finA = useRef<number | null>(null)
  useEffect(() => {
    if (!started || !test) return
    finA.current = Date.now() + test.durationMinutes * 60_000
    setRemaining(test.durationMinutes * 60)
  }, [started, test])

  const submit = useMemo(
    () => async () => {
      setSubmitting(true)
      setErreur(undefined)
      try {
        setResult(await api.submitTest(id, answers))
      } catch (cause) {
        // Dit, et rattrapable (16/12) : sans cela, à la fin du chrono, le
        // professeur restait sur 0:00 sans savoir que rien n'était parti.
        setErreur(cause instanceof Error ? cause.message : ENVOI_RATE)
      } finally {
        setSubmitting(false)
      }
    },
    [id, answers],
  )

  // Un envoi en cours arrête le chronomètre : sans cela, le temps écoulé
  // relançait un second envoi par-dessus « Renvoyer mes réponses ».
  const pas = pasDuChrono({
    parti: started,
    fini: Boolean(result),
    bloque: Boolean(erreur) || submitting,
    reste: remaining,
  })
  // `submit` change à chaque réponse cochée : le décompte ne dépend pas de
  // lui, sinon chaque clic relançait la seconde en cours et figeait le temps.
  const envoyer = useRef(submit)
  useEffect(() => {
    envoyer.current = submit
  }, [submit])
  useEffect(() => {
    if (pas !== 'compter') return
    const minuteur = setInterval(() => {
      if (finA.current === null) return
      setRemaining(Math.max(0, Math.ceil((finA.current - Date.now()) / 1000)))
    }, 500)
    return () => clearInterval(minuteur)
  }, [pas])
  useEffect(() => {
    // Temps ecoule : la copie part en l'etat, comme en salle d'examen.
    if (pas === 'envoyer') void envoyer.current()
  }, [pas])

  if (result) return <Result test={test?.title ?? ''} result={result} />

  if (!started) {
    return (
      <>
        <AppBar title="Test" onBack titreDansLaPage />
        <div className="screen stack stack--loose">
          <h1 className="page-title">{test?.title ?? 'Test'}</h1>
          <div className="stack stack--tight">
            <Row icon="clipboard" label={`${test?.questionCount ?? 0} questions`} />
            <Row icon="clock" label={`${test?.durationMinutes ?? 0} minutes`} />
            <Row icon="check" label={`${test?.passingScore ?? 70} % pour valider`} />
          </div>
          {test?.rules ? <p className="muted small">{test.rules}</p> : null}
          {test && test.questionCount > 0 && test.durationMinutes > 0 ? (
            <MotDeChouette pose="chrono">
              Le chronomètre part dès que vous commencez : environ{' '}
              {tempsParQuestion(test.durationMinutes, test.questionCount)} par
              question. Une question passée ne se rouvre pas.
            </MotDeChouette>
          ) : null}
          {/* Sans le test, pas de durée : le chronomètre ne s'armerait pas. */}
          {tests.error ? (
            <div className="stack stack--tight">
              <Banner tone="ko">{tests.error}</Banner>
              <Button variant="ghost" onClick={tests.reload}>
                Réessayer
              </Button>
            </div>
          ) : null}
          <Button block disabled={!test} onClick={() => setStarted(true)}>
            Commencer le test
          </Button>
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

  const list = questions.data ?? []
  const question = list[index]
  if (!question) return <EmptyState
      title="Question indisponible"
      description="Cette question a été retirée du test."
      action={<AllerA vers="/tests">Revenir aux tests</AllerA>}
    />

  const selected = answers[question.id]
  const isLast = index === list.length - 1
  const nombreDeReponses = Object.keys(answers).length
  // Le temps affiché avant que le chronomètre soit armé : la durée entière.
  const reste = remaining ?? (test?.durationMinutes ?? 0) * 60

  return (
    <>
      <div className="appbar">
        <span className="appbar__title">
          Question {index + 1} / {list.length}
        </span>
        <div className="spacer" />
        <span className={reste < 60 ? 'strong' : 'muted'}>
          {clock(reste)}
        </span>
      </div>

      <div className="screen stack stack--loose">
        <Progress value={(index + 1) / list.length} label={`Question ${index + 1} sur ${list.length}`} />
        {erreur ? (
          <div className="stack stack--tight">
            {/* La cause, quand le serveur en donne une ; sinon la chouette
                suffit, elle dit quoi faire. */}
            {erreur === ENVOI_RATE ? null : <Banner tone="ko">{erreur}</Banner>}
            <MotDeChouette
              pose="oups"
              action={
                <Button variant="ghost" disabled={submitting} onClick={() => void submit()}>
                  Renvoyer mes réponses
                </Button>
              }
            >
              {erreur === ENVOI_RATE ? 'L’envoi n’a pas abouti. ' : ''}
              {nombreDeReponses > 1
                ? `Vos ${nombreDeReponses} réponses sont gardées. Renvoyez-les : le chronomètre est arrêté.`
                : nombreDeReponses === 1
                  ? 'Votre réponse est gardée. Renvoyez-la : le chronomètre est arrêté.'
                  : 'Le chronomètre est arrêté. Vous pouvez renvoyer votre copie.'}
            </MotDeChouette>
          </div>
        ) : null}
        <h2>{question.statement}</h2>

        <div className="stack stack--tight">
          {question.options.map((option) => (
            <button
              key={option.key}
              className="choice"
              aria-pressed={selected === option.key}
              onClick={() =>
                setAnswers((prev) => ({ ...prev, [question.id]: option.key }))
              }
            >
              <span className="chip">{option.key}</span>
              {option.text}
            </button>
          ))}
        </div>

        <Button
          block
          disabled={!selected || submitting}
          onClick={() => (isLast ? void submit() : setIndex((i) => i + 1))}
        >
          {isLast ? (submitting ? 'Correction…' : 'Terminer') : 'Question suivante'}
        </Button>
      </div>
    </>
  )
}

/** Résultat detaille par domaine (§12). */
function Result({ test, result }: { test: string; result: TestResult }) {
  const navigate = useNavigate()

  // La bulle compte (« 17 sur 20 »), elle ne parle jamais en « % ».
  const compte = `${result.correctCount} ${
    result.correctCount > 1 ? 'bonnes réponses' : 'bonne réponse'
  } sur ${result.totalQuestions}`
  const sansFaute =
    result.totalQuestions > 0 && result.correctCount === result.totalQuestions
  // Le domaine à revoir d'abord : celui où il reste le plus à gagner. Avec un
  // seul domaine, le nommer ne dirait rien de plus que le résultat.
  const aRevoir =
    result.domainScores.length > 1
      ? result.domainScores
          .filter((d) => d.total > 0 && d.correct < d.total)
          .sort((a, b) => a.correct / a.total - b.correct / b.total)[0]
      : undefined

  return (
    <>
      <AppBar title="Résultat" />
      <div className="screen stack stack--loose">
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '3.5rem',
              fontWeight: 700,
              letterSpacing: '-0.03em',
              color: result.passed ? 'var(--vert)' : 'var(--sur-surligneur)',
            }}
          >
            {result.score} %
          </div>
          {/* Réussi : le titre du test. Sous le seuil : le seuil, que la
              bulle ne dit pas (elle ne parle jamais en « % »). */}
          {!result.passed ? (
            <p className="muted" style={{ margin: '0 auto' }}>
              Il faut {result.passingScore} % pour valider.
            </p>
          ) : test ? (
            <p className="muted" style={{ margin: '0 auto' }}>
              {test}
            </p>
          ) : null}
        </div>

        {result.passed ? (
          <MotDeChouette pose={sansFaute ? 'fete' : 'bravo'}>
            {compte} : votre compétence est vérifiée. Le badge « certifié »
            s’ajoute à votre fiche.
          </MotDeChouette>
        ) : (
          <MotDeChouette pose="courage">
            {compte}.{' '}
            {aRevoir
              ? `Revoyez d’abord « ${aRevoir.domain} » (${aRevoir.correct} sur ${aRevoir.total}), puis repassez le test.`
              : 'Vous pourrez repasser ce test.'}
          </MotDeChouette>
        )}

        <section className="stack stack--tight">
          <h3 className="section-title">Par domaine</h3>
          {result.domainScores.map((domain) => (
            <div key={domain.domain} className="stack stack--tight">
              <div className="row row--between small">
                <span>{domain.domain}</span>
                <span className="strong">{domain.percentage} %</span>
              </div>
              <Progress value={domain.percentage / 100} label={domain.domain} />
            </div>
          ))}
        </section>

        <Button block onClick={() => navigate('/tests')}>
          Retour aux tests
        </Button>
      </div>
    </>
  )
}

function Row({
  icon,
  label,
}: {
  icon: 'clipboard' | 'clock' | 'check'
  label: string
}) {
  return (
    <div className="row muted small">
      <Icon name={icon} size={16} />
      <span>{label}</span>
    </div>
  )
}
