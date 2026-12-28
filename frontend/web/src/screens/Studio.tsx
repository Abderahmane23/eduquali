import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { ApiError } from '../api/client'
import {
  abonnement,
  studioIa,
  type AchatDeFormule,
  type BriefDeCours,
  type CoursConstruit,
  type EtatDuStudio,
  type PlanDeCours,
  type ScriptDuStudio,
  type SuiviDeFormule,
} from '../api/server'
import { numeroNational } from '../api/numero'
import { AideAuPaiement } from '../components/AideAuPaiement'
import { PageHead, gnf } from '../components/kit'
import { Banner, Button, Dialogue, Field, Select, Skeleton, TextInput } from '../components/ui'
import { useAttente } from '../lib/attente'
import { formatDate } from '../lib/format'
import { TARIFS } from '../lib/formules'
import { useAsync } from '../lib/useAsync'

/**
 * Le Studio IA du professeur (28/12, lot 2).
 *
 * Trois outils — un cours, le script d'un cours vidéo, un quiz — chacun avec
 * ses modèles, comme les labos ont leurs défis. Ouvert à tous : le plan d'un
 * cours se propose sans abonnement ; créer demande l'abonnement Studio,
 * après une création d'essai. Le prix est lu dans `formules.json`.
 */
type Outil = 'cours' | 'script' | 'quiz'

const OUTILS: { cle: Outil; titre: string; resume: string }[] = [
  { cle: 'cours', titre: 'Écrire un cours', resume: 'Le plan, puis les chapitres, les exercices et leurs corrigés.' },
  { cle: 'script', titre: 'Script de cours vidéo', resume: 'Ce que vous dites, scène par scène, et ce que montre l’écran.' },
  { cle: 'quiz', titre: 'Quiz avec l’IA', resume: 'Un brouillon de quiz, rangé dans vos quiz pour relecture.' },
]

const PRIX = TARIFS.studio.prixGnf

/** Le refus « abonnement requis » du serveur (402). */
const demandeLAbonnement = (cause: unknown) =>
  cause instanceof ApiError && cause.status === 402 && cause.details?.abonnement === true

const message = (cause: unknown, defaut: string) => (cause instanceof Error ? cause.message : defaut)

export function Studio() {
  const etat = useAsync(() => studioIa.etat(), [])
  const creations = useAsync(() => studioIa.creations().catch(() => ({ cours: [], scripts: [] })), [])
  const [outil, setOutil] = useState<Outil>('cours')
  const [paywall, setPaywall] = useState(false)
  const [ouvert, setOuvert] = useState<ReactNode>(null)

  const apres = () => {
    etat.reload()
    creations.reload()
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Studio IA" />
      {etat.loading ? <Skeleton height={48} /> : null}
      {etat.error ? <Banner tone="ko">{etat.error}</Banner> : null}
      {etat.data ? <EtatDuStudioBandeau etat={etat.data} onSAbonner={() => setPaywall(true)} /> : null}

      <div className="studio__outils" role="group" aria-label="Que voulez-vous créer ?">
        {OUTILS.map((o) => (
          <button
            key={o.cle}
            type="button"
            className="studio__outil"
            aria-pressed={outil === o.cle}
            onClick={() => setOutil(o.cle)}
          >
            <strong>{o.titre}</strong>
            <span>{o.resume}</span>
          </button>
        ))}
      </div>

      {outil === 'cours' ? (
        <OutilCours etat={etat.data} onAbonnement={() => setPaywall(true)} onCree={apres} />
      ) : outil === 'script' ? (
        <OutilScript etat={etat.data} onAbonnement={() => setPaywall(true)} onCree={apres} />
      ) : (
        <OutilQuiz etat={etat.data} onAbonnement={() => setPaywall(true)} onCree={apres} />
      )}

      {creations.data && (creations.data.cours.length > 0 || creations.data.scripts.length > 0) ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Mes créations</h2>
          {creations.data.cours.map((c) => (
            <div className="row row--between studio__creation" key={`${c.courseId}-${c.version}`}>
              <span className="small">
                <strong>{c.titre}</strong> · cours · {formatDate(c.creeLe)}
              </span>
              <Button variant="ghost" onClick={() => setOuvert(<CoursOuvert courseId={c.courseId} />)}>
                Ouvrir
              </Button>
            </div>
          ))}
          {creations.data.scripts.map((s) => (
            <div className="row row--between studio__creation" key={s.id}>
              <span className="small">
                <strong>{s.titre}</strong> · script · {formatDate(s.creeLe)}
              </span>
              <Button variant="ghost" onClick={() => setOuvert(<VueDuScript script={s} />)}>
                Ouvrir
              </Button>
            </div>
          ))}
        </section>
      ) : null}

      {ouvert ? (
        <Dialogue titre="Ma création" onFermer={() => setOuvert(null)}>
          {ouvert}
        </Dialogue>
      ) : null}
      {paywall ? (
        <Dialogue titre="Abonnez-vous au Studio IA" onFermer={() => setPaywall(false)}>
          <AbonnementStudio
            onActif={() => {
              apres()
            }}
          />
        </Dialogue>
      ) : null}
    </div>
  )
}

/* --- L'état : essai, abonnement, compteur ---------------------------------- */

function EtatDuStudioBandeau({ etat, onSAbonner }: { etat: EtatDuStudio; onSAbonner: () => void }) {
  if (etat.actif) {
    return (
      <p className="studio__etat">
        Abonné jusqu’au {etat.jusqua ? formatDate(etat.jusqua) : '—'} ·{' '}
        {etat.creationsCeMois} création{etat.creationsCeMois > 1 ? 's' : ''} sur {etat.creationsParMois} ce mois-ci
      </p>
    )
  }
  return (
    <div className="studio__etat studio__etat--offre">
      <p>
        {etat.essaisRestants > 0
          ? 'Votre première création est offerte. Le plan d’un cours se propose toujours sans abonnement.'
          : 'Votre création d’essai est faite. Le plan d’un cours se propose toujours sans abonnement.'}
      </p>
      <Button variant={etat.essaisRestants > 0 ? 'ghost' : 'primary'} onClick={onSAbonner}>
        {`S’abonner : ${gnf(etat.prixGnf)} par mois`}
      </Button>
    </div>
  )
}

/** Ce que coûte la création, dit sous le bouton. */
function CoutDeLaCreation({ etat }: { etat?: EtatDuStudio }) {
  if (!etat) return null
  return (
    <p className="faint micro">
      {etat.actif
        ? 'Compris dans votre abonnement.'
        : etat.essaisRestants > 0
          ? 'Création d’essai offerte.'
          : `Abonnement requis : ${gnf(etat.prixGnf)} par mois.`}
    </p>
  )
}

interface PropsOutil {
  etat?: EtatDuStudio
  onAbonnement: () => void
  onCree: () => void
}

/** Les modèles d'un outil : un clic remplit le formulaire. */
function Modeles<T>({ modeles, onChoisir }: { modeles: { nom: string; valeur: T }[]; onChoisir: (v: T) => void }) {
  return (
    <div className="studio__modeles" role="group" aria-label="Partir d’un modèle">
      <span className="faint micro">Partir d’un modèle :</span>
      {modeles.map((m) => (
        <button key={m.nom} type="button" className="studio__modele" onClick={() => onChoisir(m.valeur)}>
          {m.nom}
        </button>
      ))}
    </div>
  )
}

/* --- 1. Écrire un cours ------------------------------------------------------ */

interface SaisieCours {
  titre: string
  public: string
  matiere: string
  objectifs: string
  chapitres: number
  exercices: number
}

const COURS_VIDE: SaisieCours = { titre: '', public: '', matiere: '', objectifs: '', chapitres: 4, exercices: 6 }

const MODELES_COURS: { nom: string; valeur: SaisieCours }[] = [
  {
    nom: 'Un chapitre du programme',
    valeur: { titre: 'Les fonctions affines', public: '10e année', matiere: 'Mathématiques', objectifs: 'Reconnaître une fonction affine, tracer sa droite, lire son coefficient directeur.', chapitres: 3, exercices: 6 },
  },
  {
    nom: 'Une formation métier',
    valeur: { titre: 'Les bases de la maintenance industrielle', public: 'Techniciens débutants', matiere: 'Maintenance industrielle', objectifs: 'Distinguer maintenance préventive et corrective, lire un plan de maintenance.', chapitres: 5, exercices: 5 },
  },
  {
    nom: 'Une révision d’examen',
    valeur: { titre: 'Réviser l’énergie mécanique', public: '10e année (BEPC)', matiere: 'Physique', objectifs: 'Calculer l’énergie cinétique et l’énergie de position, et les comparer.', chapitres: 2, exercices: 10 },
  },
]

function OutilCours({ etat, onAbonnement, onCree }: PropsOutil) {
  const [saisie, setSaisie] = useState<SaisieCours>(COURS_VIDE)
  const [plan, setPlan] = useState<PlanDeCours>()
  const [cours, setCours] = useState<CoursConstruit>()
  const [envoi, setEnvoi] = useState<'plan' | 'cours'>()
  const [erreur, setErreur] = useState<string>()

  const brief = (): BriefDeCours => ({
    title: saisie.titre.trim(),
    levelNames: saisie.public.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 6),
    subject: saisie.matiere.trim() || undefined,
    objectives: saisie.objectifs.trim() || undefined,
    chapterCount: saisie.chapitres,
    exerciseCount: saisie.exercices,
    withDefinitions: true,
  })
  const pret = saisie.titre.trim().length >= 3 && saisie.public.trim().length >= 2
  const changer = (champ: keyof SaisieCours, valeur: string | number) => {
    setSaisie((s) => ({ ...s, [champ]: valeur }))
    setPlan(undefined)
  }

  const proposer = async () => {
    setEnvoi('plan')
    setErreur(undefined)
    try {
      setPlan(await studioIa.plan(brief()))
    } catch (cause) {
      setErreur(message(cause, 'Le plan n’a pas pu être proposé.'))
    } finally {
      setEnvoi(undefined)
    }
  }
  const rediger = async () => {
    if (!plan) return
    setEnvoi('cours')
    setErreur(undefined)
    try {
      setCours(await studioIa.cours(brief(), plan))
      onCree()
    } catch (cause) {
      if (demandeLAbonnement(cause)) onAbonnement()
      else setErreur(message(cause, 'Le cours n’a pas pu être rédigé.'))
    } finally {
      setEnvoi(undefined)
    }
  }

  if (cours) {
    return (
      <section className="stack studio__resultat">
        <Banner tone="violette">Votre cours est prêt : il est rangé dans « Mes créations ».</Banner>
        <VueDuCours cours={cours} />
        <Button variant="ghost" onClick={() => { setCours(undefined); setPlan(undefined); setSaisie(COURS_VIDE) }}>
          Écrire un autre cours
        </Button>
      </section>
    )
  }

  return (
    <section className="stack">
      <Modeles modeles={MODELES_COURS} onChoisir={(v) => { setSaisie(v); setPlan(undefined) }} />
      <Field label="Titre du cours">
        <TextInput value={saisie.titre} maxLength={200} onChange={(e) => changer('titre', e.target.value)} />
      </Field>
      <Field label="Pour qui" hint="Une classe ou un public : « 10e année », « Techniciens débutants ».">
        <TextInput value={saisie.public} maxLength={160} onChange={(e) => changer('public', e.target.value)} />
      </Field>
      <Field label="Matière ou domaine (facultatif)">
        <TextInput value={saisie.matiere} maxLength={80} onChange={(e) => changer('matiere', e.target.value)} />
      </Field>
      <Field label="Ce que l’apprenant saura faire (facultatif)">
        <textarea
          className="field__input"
          rows={3}
          value={saisie.objectifs}
          maxLength={2000}
          onChange={(e) => changer('objectifs', e.target.value)}
        />
      </Field>
      <div className="studio__deux">
        <Field label="Chapitres">
          <Select value={saisie.chapitres} onChange={(e) => changer('chapitres', Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </Select>
        </Field>
        <Field label="Exercices corrigés">
          <Select value={saisie.exercices} onChange={(e) => changer('exercices', Number(e.target.value))}>
            {[0, 3, 5, 6, 8, 10, 15, 20].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </Select>
        </Field>
      </div>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {plan ? (
        <div className="stack stack--tight studio__plan">
          <h2 className="section-title">Le plan proposé</h2>
          <strong>{plan.title}</strong>
          <ol>
            {plan.chapters.map((ch) => (
              <li key={ch.title}>
                <strong>{ch.title}</strong>
                {ch.summary ? <span className="muted small"> — {ch.summary}</span> : null}
              </li>
            ))}
          </ol>
          <Button block occupe={envoi === 'cours'} libelleOccupe="Rédaction… (une minute environ)" disabled={envoi !== undefined} onClick={() => void rediger()}>
            Rédiger le cours
          </Button>
          <CoutDeLaCreation etat={etat} />
        </div>
      ) : (
        <>
          <Button block disabled={!pret || envoi !== undefined} occupe={envoi === 'plan'} libelleOccupe="Le plan arrive…" onClick={() => void proposer()}>
            Proposer un plan
          </Button>
          <p className="faint micro">Le plan est gratuit. Vous le relisez avant de faire rédiger le cours.</p>
        </>
      )}
    </section>
  )
}

function VueDuCours({ cours }: { cours: CoursConstruit }) {
  const contenu = cours.course
  return (
    <div className="stack stack--tight">
      <h2 className="section-title">{cours.title}</h2>
      {contenu.chapters.map((ch) => (
        <details className="studio__chapitre" key={ch.number}>
          <summary>
            {ch.number}. {ch.title}
          </summary>
          <p className="studio__texte">{ch.content}</p>
          {contenu.exercises
            .filter((ex) => ex.chapter === ch.number)
            .map((ex) => (
              <div className="studio__exercice" key={ex.number}>
                <strong>Exercice {ex.number}</strong>
                <p className="studio__texte">{ex.statement}</p>
                <details>
                  <summary>Le corrigé</summary>
                  <p className="studio__texte">{ex.solution}</p>
                </details>
              </div>
            ))}
        </details>
      ))}
      {contenu.definitions.length > 0 ? (
        <details className="studio__chapitre">
          <summary>Lexique ({contenu.definitions.length} termes)</summary>
          <dl className="studio__lexique">
            {contenu.definitions.map((d) => (
              <div key={d.term}>
                <dt>{d.term}</dt>
                <dd>{d.definition}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </div>
  )
}

function CoursOuvert({ courseId }: { courseId: string }) {
  const lu = useAsync(() => studioIa.lireCours(courseId), [courseId])
  if (lu.loading) return <Skeleton height={56} count={3} />
  if (lu.error || !lu.data) return <Banner tone="ko">{lu.error ?? 'Ce cours est introuvable.'}</Banner>
  return <VueDuCours cours={lu.data} />
}

/* --- 2. Script de cours vidéo ------------------------------------------------ */

const FORMATS: { cle: ScriptDuStudio['format']; nom: string }[] = [
  { cle: 'COURS', nom: 'Cours vidéo de 10 minutes' },
  { cle: 'CLIP', nom: 'Clip de 60 secondes' },
  { cle: 'PRESENTATION', nom: 'Présentation de 2 minutes' },
]

interface SaisieScript {
  sujet: string
  public: string
  format: ScriptDuStudio['format']
  notes: string
}

const MODELES_SCRIPT: { nom: string; valeur: SaisieScript }[] = [
  { nom: 'Cours vidéo de 10 minutes', valeur: { sujet: 'Le théorème de Pythagore', public: '10e année', format: 'COURS', notes: '' } },
  { nom: 'Clip pour les réseaux', valeur: { sujet: 'Trois erreurs à éviter au BEPC de maths', public: 'Élèves de 10e année', format: 'CLIP', notes: '' } },
  { nom: 'Présentation de votre cours', valeur: { sujet: 'Mon cours de comptabilité pour débutants', public: 'Adultes en reconversion', format: 'PRESENTATION', notes: '' } },
]

function OutilScript({ etat, onAbonnement, onCree }: PropsOutil) {
  const [saisie, setSaisie] = useState<SaisieScript>({ sujet: '', public: '', format: 'COURS', notes: '' })
  const [script, setScript] = useState<ScriptDuStudio>()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const pret = saisie.sujet.trim().length >= 3 && saisie.public.trim().length >= 2

  const ecrire = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      setScript(
        await studioIa.script({
          sujet: saisie.sujet.trim(),
          public: saisie.public.trim(),
          format: saisie.format,
          notes: saisie.notes.trim() || undefined,
        }),
      )
      onCree()
    } catch (cause) {
      if (demandeLAbonnement(cause)) onAbonnement()
      else setErreur(message(cause, 'Le script n’a pas pu être écrit.'))
    } finally {
      setEnvoi(false)
    }
  }

  if (script) {
    return (
      <section className="stack studio__resultat">
        <Banner tone="violette">Votre script est prêt : il est rangé dans « Mes créations ».</Banner>
        <VueDuScript script={script} />
        <Button variant="ghost" onClick={() => setScript(undefined)}>
          Écrire un autre script
        </Button>
      </section>
    )
  }

  return (
    <section className="stack">
      <Modeles modeles={MODELES_SCRIPT} onChoisir={setSaisie} />
      <Field label="Sujet de la vidéo">
        <TextInput value={saisie.sujet} maxLength={200} onChange={(e) => setSaisie({ ...saisie, sujet: e.target.value })} />
      </Field>
      <Field label="Pour qui">
        <TextInput value={saisie.public} maxLength={120} onChange={(e) => setSaisie({ ...saisie, public: e.target.value })} />
      </Field>
      <div className="studio__modeles" role="radiogroup" aria-label="Format">
        {FORMATS.map((f) => (
          <button
            key={f.cle}
            type="button"
            role="radio"
            aria-checked={saisie.format === f.cle}
            className="studio__modele"
            onClick={() => setSaisie({ ...saisie, format: f.cle })}
          >
            {f.nom}
          </button>
        ))}
      </div>
      <Field label="Vos notes (facultatif)" hint="Un exemple à citer, un point à ne pas oublier.">
        <textarea
          className="field__input"
          rows={3}
          value={saisie.notes}
          maxLength={1500}
          onChange={(e) => setSaisie({ ...saisie, notes: e.target.value })}
        />
      </Field>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button block disabled={!pret || envoi} occupe={envoi} libelleOccupe="Écriture…" onClick={() => void ecrire()}>
        Écrire le script
      </Button>
      <CoutDeLaCreation etat={etat} />
    </section>
  )
}

function VueDuScript({ script }: { script: ScriptDuStudio }) {
  const [copie, setCopie] = useState(false)
  const texte = [
    script.titre,
    '',
    script.accroche,
    '',
    ...script.scenes.map((s, i) => `${i + 1}. ${s.titre} (${s.secondes} s)\nVoix : ${s.voix}\nÉcran : ${s.ecran}\n`),
    script.conclusion,
  ].join('\n')
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 2500)
    } catch {
      // Le presse-papiers refusé : le script reste lisible et se sélectionne.
    }
  }
  return (
    <div className="stack stack--tight">
      <h2 className="section-title">{script.titre}</h2>
      <p className="studio__texte"><strong>Accroche.</strong> {script.accroche}</p>
      <ol className="studio__scenes">
        {script.scenes.map((s, i) => (
          <li key={i} className="studio__scene">
            <strong>
              {s.titre} · {s.secondes} s
            </strong>
            <p className="studio__texte"><span className="faint micro">Voix</span> {s.voix}</p>
            <p className="studio__texte"><span className="faint micro">Écran</span> {s.ecran}</p>
          </li>
        ))}
      </ol>
      <p className="studio__texte"><strong>Pour finir.</strong> {script.conclusion}</p>
      <Button variant="ghost" onClick={() => void copier()}>
        {copie ? 'Script copié' : 'Copier le script'}
      </Button>
    </div>
  )
}

/* --- 3. Quiz avec l'IA ------------------------------------------------------- */

interface SaisieQuiz {
  sujet: string
  public: string
  type: 'QCM' | 'VRAI_FAUX' | 'MIXTE'
  questions: number
}

const MODELES_QUIZ: { nom: string; valeur: SaisieQuiz }[] = [
  { nom: 'Contrôle rapide', valeur: { sujet: 'Les nombres relatifs', public: '10e année', type: 'QCM', questions: 5 } },
  { nom: 'Révision BEPC', valeur: { sujet: 'L’énergie mécanique', public: '10e année (BEPC)', type: 'MIXTE', questions: 10 } },
  { nom: 'Vrai ou faux', valeur: { sujet: 'La sécurité au travail', public: 'Apprenants adultes', type: 'VRAI_FAUX', questions: 8 } },
  { nom: 'Évaluation de formation', valeur: { sujet: 'Les gestes de premiers secours', public: 'Auxiliaires de vie', type: 'QCM', questions: 10 } },
]

const TYPES: { cle: SaisieQuiz['type']; nom: string }[] = [
  { cle: 'QCM', nom: 'QCM' },
  { cle: 'VRAI_FAUX', nom: 'Vrai ou faux' },
  { cle: 'MIXTE', nom: 'Les deux' },
]

function OutilQuiz({ etat, onAbonnement, onCree }: PropsOutil) {
  const [saisie, setSaisie] = useState<SaisieQuiz>({ sujet: '', public: '', type: 'QCM', questions: 10 })
  const [cree, setCree] = useState<{ quizId: string; questions: number }>()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const pret = saisie.sujet.trim().length >= 3 && saisie.public.trim().length >= 2

  const creer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      setCree(await studioIa.quiz({ ...saisie, sujet: saisie.sujet.trim(), public: saisie.public.trim() }))
      onCree()
    } catch (cause) {
      if (demandeLAbonnement(cause)) onAbonnement()
      else setErreur(message(cause, 'Le quiz n’a pas pu être préparé.'))
    } finally {
      setEnvoi(false)
    }
  }

  if (cree) {
    return (
      <section className="stack studio__resultat">
        <Banner tone="violette">
          Votre quiz de {cree.questions} questions est prêt, en brouillon. Relisez chaque question avant de le publier.
        </Banner>
        <Link className="btn btn--primary" to={`/quiz/${cree.quizId}/gerer`}>
          Relire et publier le quiz
        </Link>
        <Button variant="ghost" onClick={() => setCree(undefined)}>
          Créer un autre quiz
        </Button>
      </section>
    )
  }

  return (
    <section className="stack">
      <Modeles modeles={MODELES_QUIZ} onChoisir={setSaisie} />
      <Field label="Sujet du quiz">
        <TextInput value={saisie.sujet} maxLength={200} onChange={(e) => setSaisie({ ...saisie, sujet: e.target.value })} />
      </Field>
      <Field label="Pour qui">
        <TextInput value={saisie.public} maxLength={120} onChange={(e) => setSaisie({ ...saisie, public: e.target.value })} />
      </Field>
      <div className="studio__modeles" role="radiogroup" aria-label="Type de questions">
        {TYPES.map((t) => (
          <button
            key={t.cle}
            type="button"
            role="radio"
            aria-checked={saisie.type === t.cle}
            className="studio__modele"
            onClick={() => setSaisie({ ...saisie, type: t.cle })}
          >
            {t.nom}
          </button>
        ))}
      </div>
      <Field label="Nombre de questions">
        <Select value={saisie.questions} onChange={(e) => setSaisie({ ...saisie, questions: Number(e.target.value) })}>
          {[5, 8, 10, 15, 20].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </Select>
      </Field>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button block disabled={!pret || envoi} occupe={envoi} libelleOccupe="Préparation…" onClick={() => void creer()}>
        Créer le quiz
      </Button>
      <CoutDeLaCreation etat={etat} />
    </section>
  )
}

/* --- L'abonnement, dans une fenêtre ------------------------------------------ */

function AbonnementStudio({ onActif }: { onActif: () => void }) {
  const [payerPhone, setPayerPhone] = useState('')
  const [demande, setDemande] = useState<AchatDeFormule>()
  const [envoi, setEnvoi] = useState<'OM' | 'MOMO'>()
  const [erreur, setErreur] = useState<string>()

  const { etat: suivi, epuise } = useAttente<SuiviDeFormule>(
    demande?.payment === 'awaiting_confirmation' ? demande.id : undefined,
    (id) => abonnement.suivre(id),
    (frais) => {
      const fini = frais.active || frais.status === 'FAILED' || frais.status === 'CANCELLED'
      if (frais.active) onActif()
      return fini
    },
  )

  const payer = async (method: 'OM' | 'MOMO') => {
    setEnvoi(method)
    setErreur(undefined)
    try {
      const resultat = await abonnement.acheter({
        plan: 'STUDIO',
        method,
        payerPhone: payerPhone.trim() === '' ? undefined : numeroNational(payerPhone),
      })
      setDemande(resultat)
      if (resultat.payment === 'redirect' && resultat.redirectUrl) window.location.assign(resultat.redirectUrl)
    } catch (cause) {
      setErreur(message(cause, 'La demande n’a pas pu être enregistrée.'))
    } finally {
      setEnvoi(undefined)
    }
  }

  if (suivi?.active) {
    return (
      <Banner tone="violette">
        Votre Studio IA est actif{suivi.renouvelleLe ? ` jusqu’au ${formatDate(suivi.renouvelleLe)}` : ''}. Vous pouvez créer.
      </Banner>
    )
  }

  if (demande) {
    const echec = suivi?.status === 'FAILED' || suivi?.status === 'CANCELLED'
    return (
      <div className="stack">
        {demande.sandbox ? <Banner tone="attente">Paiement de test : aucun argent n’est prélevé ni reçu.</Banner> : null}
        {demande.paymentError ? (
          <Banner tone="ko">{demande.paymentError}</Banner>
        ) : echec ? (
          <Banner tone="ko">Le paiement n’a pas abouti. Rien n’a été prélevé : vous pouvez réessayer.</Banner>
        ) : (
          <Banner tone="violette">
            Une demande de {gnf(demande.amount)} vient de partir vers votre portefeuille. Tapez votre code pour la
            valider : le Studio s’ouvre dès que le paiement est confirmé.
          </Banner>
        )}
        {echec || demande.paymentError || epuise ? (
          <Button variant="ghost" block onClick={() => setDemande(undefined)}>
            Réessayer
          </Button>
        ) : null}
        <AideAuPaiement />
      </div>
    )
  }

  return (
    <div className="stack">
      <ul className="studio__avantages">
        <li>{`${TARIFS.studio.creationsParMois} créations par mois : cours, scripts vidéo et quiz`}</li>
        <li>{`Pour ${TARIFS.studio.jours} jours, sans renouvellement automatique`}</li>
      </ul>
      <Field label="Le numéro qui paie" hint="Laissez vide pour payer avec le numéro de votre compte.">
        <TextInput
          inputMode="numeric"
          value={payerPhone}
          maxLength={12}
          placeholder="620 00 00 00"
          onChange={(e) => setPayerPhone(e.target.value)}
        />
      </Field>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button block occupe={envoi === 'OM'} disabled={envoi !== undefined} libelleOccupe="Envoi…" onClick={() => void payer('OM')}>
        {`Payer ${gnf(PRIX)} par Orange Money`}
      </Button>
      <Button variant="ghost" block occupe={envoi === 'MOMO'} disabled={envoi !== undefined} libelleOccupe="Envoi…" onClick={() => void payer('MOMO')}>
        {`Payer ${gnf(PRIX)} par MTN MoMo`}
      </Button>
      <p className="muted small">Sans carte bancaire. Votre téléphone vous demandera votre code : rien n’est débité avant.</p>
    </div>
  )
}
