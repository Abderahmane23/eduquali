import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Timer } from '@phosphor-icons/react/dist/csr/Timer'

import { api } from '../api'
import {
  examens as examensApi,
  quiz as quizApi,
  type ExamenBlanc,
  type ExamenCommence,
  type ExamenNational,
} from '../api/server'
import { Actions, AllerA, SEntrainerAvecLAssistant } from '../components/ActionVide'
import { EnteteQuizEleve } from '../components/EnteteEleve'
import { MotDeChouette } from '../components/Chouette'
import { MomentDeReussite } from '../components/Reussite'
import { PageHead, RowItem, SegmentedToggle, Statut } from '../components/kit'
import { FiltreMatiere, Sections, useMatiereChoisie, useMatieres } from '../components/Rangement'
import { Banner, Button, Card, EmptyState, Field, Icon, Select, Skeleton, TextInput } from '../components/ui'
import { deLaMatiere } from '../lib/format'
import { compteDe, ranger } from '../lib/rangement'
import { useAsync } from '../lib/useAsync'

/**
 * Les examens blancs du BEPC et du BAC (20/12).
 *
 * Façon uLesson : un vrai chronomètre, la correction à la fin seulement, une
 * note sur 20. Le chronomètre est celui du serveur : quitter la page ne le
 * remet pas à zéro, et une réponse arrivée trop tard n'est pas comptée.
 */

function minutes(n: number): string {
  if (n < 60) return `${n} min`
  const h = Math.floor(n / 60)
  const m = n % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

function sur20(note: number): string {
  return `${String(note).replace('.', ',')} sur 20`
}

export function ExamensBlancs() {
  const etat = useAsync(() => examensApi.liste(), [])
  const { matieres, charge } = useMatieres()
  // L'examen choisi vit dans l'adresse, comme la matière (23/12) : en revenant
  // d'un examen, la liste est celle qu'on a quittée.
  const [params, setParams] = useSearchParams()
  const demande = params.get('examen')
  const choix: ExamenNational | null = demande === 'BEPC' || demande === 'BAC' ? demande : null
  const examen: ExamenNational = choix ?? etat.data?.monExamen ?? 'BAC'
  const setChoix = (suivant: ExamenNational) => {
    const suite = new URLSearchParams(params)
    suite.set('examen', suivant)
    setParams(suite, { replace: true })
  }

  const liste = (etat.data?.examens ?? []).filter((e) => e.examen === examen)
  // Rangés : une section par matière ; en cours, à passer, puis passés.
  const groupes = ranger(
    liste,
    (e) => ({
      titre: e.titre,
      matiere: e.matiereId,
      etat: e.termine && e.note !== null ? 'fait' : e.commence ? 'cours' : 'afaire',
    }),
    matieres,
  )
  const { matiere, choisir, visibles } = useMatiereChoisie(groupes)
  const enCours = (etat.data?.examens ?? []).find(
    (e) => e.commence && !e.termine && (e.secondesRestantes ?? 0) > 0,
  )
  const passes = liste.filter((e) => e.termine && e.note !== null)
  const moyenne = passes.length
    ? Math.round((passes.reduce((t, e) => t + (e.note ?? 0), 0) / passes.length) * 2) / 2
    : null

  return (
    <div className="screen stack stack--loose">
      <EnteteQuizEleve
        stats={[
          { label: 'Examens passés', value: String(passes.length) },
          { label: 'Votre moyenne', value: moyenne === null ? '—' : sur20(moyenne) },
        ]}
      />

      <div className="rangement__barre">
        <SegmentedToggle
          label="Examen"
          labels={['BEPC', 'BAC']}
          selected={examen === 'BEPC' ? 0 : 1}
          onSelect={(i) => setChoix(i === 0 ? 'BEPC' : 'BAC')}
        />
        <FiltreMatiere groupes={groupes} matiere={matiere} onChoisir={choisir} />
      </div>

      {(etat.loading || charge) && <Skeleton />}
      {etat.error && <Banner tone="ko">{etat.error}</Banner>}

      {/*
        La chouette au chronomètre (21/12). Un examen commencé et pas fini
        passe d'abord : le temps qui reste vient du serveur, sur toute la
        liste (BEPC et BAC). Sinon, la règle du chronomètre, tant qu'il reste
        un examen à passer.
      */}
      {enCours ? (
        <MotDeChouette
          pose="chrono"
          action={
            <Link className="btn btn--primary" to={`/examens/${encodeURIComponent(enCours.id)}`}>
              Reprendre l’examen
            </Link>
          }
        >
          Un examen blanc est en cours : il vous reste {minutes(Math.max(1, Math.ceil((enCours.secondesRestantes ?? 0) / 60)))}.
        </MotDeChouette>
      ) : (
        liste.some((e) => !(e.termine && e.note !== null)) && (
          <MotDeChouette pose="chrono">
            Le chronomètre démarre à l’ouverture de l’examen. Il ne s’arrête pas si vous quittez la page.
          </MotDeChouette>
        )
      )}

      {!etat.loading && !etat.error && liste.length === 0 && (
        <EmptyState
          icon="clipboard"
          // Une seule chouette par vue : celle de l'examen en cours passe devant.
          chouette={enCours ? undefined : 'dort'}
          title={`Aucun examen blanc du ${examen} pour l’instant`}
          description="Les professeurs n’en ont pas encore publié. En attendant, l’assistant vous pose des questions et corrige vos réponses."
          action={
            <Actions>
              <SEntrainerAvecLAssistant sujet={`préparation au ${examen}`} />
              <AllerA vers="/professeurs" second>Demander à un professeur</AllerA>
            </Actions>
          }
        />
      )}

      {/* Les sections attendent le référentiel : sans lui, la liste se
          dessinerait à plat puis se rangerait sous les yeux. */}
      {charge ? null : (
        <Sections
          groupes={visibles}
          compte={(g) => compteDe(g, { fait: 'passé', faits: 'passés' })}
          className="stack stack--tight"
        >
          {(e) => <CarteExamen key={e.id} examen={e} />}
        </Sections>
      )}
    </div>
  )
}

function CarteExamen({ examen: e }: { examen: ExamenBlanc }) {
  const fait = e.termine && e.note !== null
  // Le bouton sous le titre, et non à côté : sur un téléphone, il écrasait
  // le nom de la matière en une colonne de syllabes.
  return (
    <Card>
      <div className="stack stack--tight">
        <RowItem
          title={e.titre}
          sub={`${e.etapes} questions · ${minutes(e.dureeMinutes)}`}
          end={fait ? <Statut ton={(e.note ?? 0) >= 10 ? 'ok' : 'attente'}>{sur20(e.note ?? 0)}</Statut> : undefined}
        />
        {!fait && (
          <Link className="btn btn--primary" to={`/examens/${encodeURIComponent(e.id)}`}>
            {e.commence ? 'Reprendre l’examen' : 'Commencer l’examen'}
          </Link>
        )}
      </div>
    </Card>
  )
}

interface Reponse {
  question: string
  juste: boolean
  choisies: string[]
  correctes: string[]
}

/** Le chronomètre, en « 42:05 ». */
function chrono(secondes: number): string {
  const m = Math.floor(secondes / 60)
  const s = secondes % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function PasserExamen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const etat = useAsync<ExamenCommence>(() => examensApi.commencer(id), [id])

  const [index, setIndex] = useState<number | null>(null)
  const [cochees, setCochees] = useState<string[]>([])
  const [reponses, setReponses] = useState<Reponse[]>([])
  const [restant, setRestant] = useState<number | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fini, setFini] = useState(false)
  const [pointsGagnes, setPointsGagnes] = useState(0)
  const fin = useRef<number | null>(null)

  const data = etat.data
  const etapes = data?.quiz.steps ?? []
  const forme = data?.quiz.kind ?? 'QA'

  // Le départ : là où l'élève s'était arrêté, avec le temps du serveur.
  useEffect(() => {
    if (!data) return
    fin.current = Date.now() + data.secondesRestantes * 1000
    setRestant(data.secondesRestantes)
    setIndex(Math.min(data.dejaRepondues, data.quiz.steps.length))
    if (data.secondesRestantes <= 0 || data.dejaRepondues >= data.quiz.steps.length) setFini(true)
  }, [data])

  useEffect(() => {
    if (fini || fin.current === null) return
    const horloge = window.setInterval(() => {
      const reste = Math.max(0, Math.round(((fin.current ?? 0) - Date.now()) / 1000))
      setRestant(reste)
      if (reste <= 0) {
        window.clearInterval(horloge)
        setFini(true)
      }
    }, 1000)
    return () => window.clearInterval(horloge)
  }, [fini, data])

  const etape = index === null ? undefined : etapes[index]
  const plusieurs = useMemo(() => forme === 'QA', [forme])

  if (etat.loading) return <Skeleton />
  if (etat.error || !data) {
    return (
      <div className="screen screen--narrow stack">
        <Banner tone="ko">{etat.error ?? 'Cet examen n’a pas pu être ouvert.'}</Banner>
        <AllerA vers="/examens">Revenir aux examens blancs</AllerA>
      </div>
    )
  }

  if (forme === 'ORDER' || forme === 'MATCH') {
    return (
      <div className="screen screen--narrow stack">
        <Banner>Cet examen se passe dans le lecteur de quiz.</Banner>
        <AllerA vers={`/quiz/${encodeURIComponent(id)}`}>Ouvrir le quiz</AllerA>
      </div>
    )
  }

  async function valider() {
    if (!etape || envoi || cochees.length === 0) return
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await quizApi.corriger(etape.id, cochees)
      if (r.pointsGagnes) setPointsGagnes(r.pointsGagnes)
      const nom = (rid: string) => etape.answers.find((a) => a.id === rid)?.libelle ?? '?'
      setReponses((liste) => [
        ...liste,
        {
          question: etape.question,
          juste: r.juste,
          choisies: cochees.map(nom),
          correctes: r.correctes.map((c) => (typeof c === 'string' ? nom(c) : c.libelle)),
        },
      ])
      setCochees([])
      if ((index ?? 0) + 1 >= etapes.length) setFini(true)
      else setIndex((n) => (n ?? 0) + 1)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'La réponse n’a pas été enregistrée.'
      setErreur(message)
      if (/écoulé/.test(message)) setFini(true)
    } finally {
      setEnvoi(false)
    }
  }

  if (fini) {
    return <FinDExamen data={data} reponses={reponses} points={pointsGagnes} onRetour={() => navigate('/examens')} />
  }

  if (!etape) return <Skeleton />

  return (
    <div className="screen screen--narrow stack stack--loose">
      <div className="examen-entete">
        {/* La sortie (25/12) : la barre et le menu sont masqués pendant
            l'examen. Le chronomètre est celui du serveur, il continue ; la
            carte « En cours » de la liste fait reprendre. */}
        <Link className="fermer-page" to="/examens" aria-label="Quitter l’examen : le chronomètre continue">
          <Icon name="close" size={22} />
        </Link>
        <p className="examen-entete__titre">{data.titre}</p>
        <p
          className={`examen-chrono${(restant ?? 0) < 300 ? ' examen-chrono--fin' : ''}${(restant ?? 0) < 60 ? ' examen-chrono--urgent' : ''}`}
          role="timer"
          aria-label={`Temps restant : ${chrono(restant ?? 0)}`}
        >
          <Timer weight="duotone" aria-hidden="true" />
          {chrono(restant ?? 0)}
        </p>
      </div>
      <p className="examen-progression">
        Question {(index ?? 0) + 1} sur {etapes.length}
      </p>

      <Card>
        <div className="stack">
          <p className="examen-question">{etape.question}</p>
          {etape.imageUrl && <img className="examen-image" src={etape.imageUrl} alt="" />}
          <div className="examen-choix" role={plusieurs ? 'group' : 'radiogroup'}>
            {etape.answers.map((a) => {
              const choisie = cochees.includes(a.id)
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`examen-choix__ligne${choisie ? ' examen-choix__ligne--choisie' : ''}`}
                  aria-pressed={choisie}
                  onClick={() =>
                    setCochees((liste) =>
                      plusieurs
                        ? choisie ? liste.filter((x) => x !== a.id) : [...liste, a.id]
                        : [a.id])
                  }
                >
                  {a.libelle}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      {erreur && <Banner tone="ko">{erreur}</Banner>}
      <Button onClick={() => void valider()} disabled={envoi || cochees.length === 0}>
        {(index ?? 0) + 1 >= etapes.length ? 'Valider et terminer l’examen' : 'Valider et continuer'}
      </Button>
      <p className="examen-aide">La correction s’affiche à la fin. Une réponse validée ne se change plus.</p>
    </div>
  )
}

function FinDExamen({
  data,
  reponses,
  points,
  onRetour,
}: {
  data: ExamenCommence
  reponses: Reponse[]
  points: number
  onRetour: () => void
}) {
  // La note vient du serveur : elle compte aussi les réponses d'une visite
  // précédente, que cet écran n'a pas vues.
  const liste = useAsync(() => examensApi.liste(), [])
  const moi = liste.data?.examens.find((e) => e.id === data.id)
  const note = moi?.note ?? null

  return (
    <div className="screen screen--narrow stack stack--loose">
      {liste.loading ? (
        <Skeleton />
      ) : (
        <MomentDeReussite
          titre={`Examen blanc du ${data.examen} terminé`}
          chiffre={note === null ? '—' : { valeur: note, ecrire: (n) => sur20(Math.round(n * 2) / 2) }}
          detail={moi?.mention ?? undefined}
          fete={note !== null && note >= 10}
          grand={note !== null && note >= 16}
          points={points}
        >
          <Button variant="ghost" onClick={onRetour}>Revenir aux examens blancs</Button>
        </MomentDeReussite>
      )}

      {reponses.length > 0 && (
        <div className="stack stack--tight">
          <h2 className="examen-correction__titre">La correction</h2>
          {reponses.map((r, rang) => (
            <Card key={`${rang}-${r.question}`}>
              <div className="stack stack--tight">
                <div className="row row--between">
                  <strong>{rang + 1}. {r.question}</strong>
                  <Statut ton={r.juste ? 'ok' : 'ko'} icon={r.juste ? 'check' : undefined}>
                    {r.juste ? 'Juste' : 'Faux'}
                  </Statut>
                </div>
                <RowItem icon="check" title="Bonne réponse" sub={r.correctes.join(' · ') || '—'} />
                {!r.juste && <RowItem title="Votre réponse" sub={r.choisies.join(' · ') || '—'} />}
              </div>
            </Card>
          ))}
        </div>
      )}

      {moi && reponses.length < moi.etapes && (
        <Banner>
          {moi.etapes - reponses.length} question{moi.etapes - reponses.length > 1 ? 's' : ''} sans réponse
          {' '}ou validées lors d’une visite précédente : elles comptent dans la note.
        </Banner>
      )}
      <SEntrainerAvecLAssistant sujet={`préparation au ${data.examen}`} second />
    </div>
  )
}

/**
 * Préparer un examen blanc, côté professeur (20/12).
 *
 * Deux chemins : l'assistant prépare un brouillon que le professeur relit,
 * ou le professeur écrit tout lui-même. Dans les deux cas rien ne part chez
 * un élève avant « Lancer le quiz ».
 */
export function NouvelExamen() {
  const navigate = useNavigate()
  const matieres = useAsync(() => api.subjects(), [])
  const [examen, setExamen] = useState<ExamenNational>('BAC')
  const [matiereId, setMatiereId] = useState('')
  const [questions, setQuestions] = useState('10')
  const [duree, setDuree] = useState('60')
  const [consigne, setConsigne] = useState('')
  const [occupe, setOccupe] = useState<'assistant' | 'main' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const matiere = matieres.data?.find((m) => m.id === matiereId)

  function verifier(): string | null {
    if (!matiere) return 'Choisissez la matière de l’examen.'
    const n = Number(questions)
    if (!Number.isInteger(n) || n < 5 || n > 20) return 'Entre 5 et 20 questions.'
    const d = Number(duree)
    if (!Number.isInteger(d) || d < 5 || d > 240) return 'Une durée entre 5 et 240 minutes.'
    return null
  }

  async function avecLAssistant() {
    const manque = verifier()
    if (manque || !matiere) return setErreur(manque)
    setOccupe('assistant')
    setErreur(null)
    try {
      const r = await examensApi.brouillon({
        examen,
        matiereId: matiere.id,
        matiere: matiere.name,
        questions: Number(questions),
        dureeMinutes: Number(duree),
        consigne: consigne.trim() || undefined,
      })
      navigate(`/quiz/${encodeURIComponent(r.quizId)}/gerer`)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le brouillon n’a pas pu être préparé.')
    } finally {
      setOccupe(null)
    }
  }

  async function aLaMain() {
    const manque = verifier()
    if (manque || !matiere) return setErreur(manque)
    setOccupe('main')
    setErreur(null)
    try {
      const { quizId } = await quizApi.creer({
        titre: `${matiere.name} · examen blanc du ${examen}`,
        kind: 'QA',
        matiereId: matiere.id,
        niveauIds: [examen === 'BEPC' ? 'lvl_10' : 'lvl_terminale'],
      })
      await examensApi.regler(quizId, examen, Number(duree))
      navigate(`/quiz/${encodeURIComponent(quizId)}/saisie?type=QA&depart=1`)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'L’examen n’a pas pu être créé.')
    } finally {
      setOccupe(null)
    }
  }

  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title="Préparer un examen blanc" onBack />
      <Card>
        <div className="stack">
          <SegmentedToggle
            label="Examen"
            labels={['BEPC', 'BAC']}
            selected={examen === 'BEPC' ? 0 : 1}
            onSelect={(i) => setExamen(i === 0 ? 'BEPC' : 'BAC')}
          />
          <Field label="Matière">
            <Select value={matiereId} onChange={(e) => setMatiereId(e.target.value)}>
              <option value="">Choisir…</option>
              {(matieres.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
          </Field>
          <div className="row" style={{ gap: 'var(--espace-3)', flexWrap: 'wrap' }}>
            <Field label="Questions" hint="Entre 5 et 20">
              <TextInput inputMode="numeric" value={questions} onChange={(e) => setQuestions(e.target.value)} />
            </Field>
            <Field label="Durée (minutes)" hint="Le chronomètre de l’élève">
              <TextInput inputMode="numeric" value={duree} onChange={(e) => setDuree(e.target.value)} />
            </Field>
          </div>
          <Field label="Consigne pour l’assistant (facultatif)" hint="Par exemple : les fonctions et les suites">
            <TextInput value={consigne} maxLength={300} onChange={(e) => setConsigne(e.target.value)} />
          </Field>
          {erreur && <Banner tone="ko">{erreur}</Banner>}
          <Button onClick={() => void avecLAssistant()} occupe={occupe === 'assistant'} libelleOccupe="L’assistant prépare…" disabled={occupe !== null}>
            Préparer le brouillon avec l’assistant
          </Button>
          <Button variant="ghost" onClick={() => void aLaMain()} occupe={occupe === 'main'} disabled={occupe !== null}>
            Écrire l’examen moi-même
          </Button>
          {occupe === 'assistant' && matiere ? (
            <MotDeChouette pose="reflechit">
              L’assistant prépare {Number(questions)} questions
              {deLaMatiere(matiere.name)} pour le {examen}. Vous les relirez avant
              de lancer l’examen.
            </MotDeChouette>
          ) : (
            <p className="examen-aide">
              Le brouillon arrive dans vos quiz : relisez chaque question avant de le lancer.
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}
