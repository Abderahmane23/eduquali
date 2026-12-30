import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { ApiError } from '../api/client'
import {
  abonnement,
  studioIa,
  type AchatDeFormule,
  type BriefDeCours,
  type CoursConstruit,
  type EtatDuStudio,
  type LaboASoi,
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
import { LABOS, MATIERES_DU_LABO } from '../labo/defis'
import { LaboOuvert } from '../components/LaboOuvert'
import { useAsync } from '../lib/useAsync'

/**
 * Le Studio IA du professeur (28/12, lot 2).
 *
 * Trois outils — un cours, le script d'un cours vidéo, un quiz — chacun avec
 * ses modèles, comme les labos ont leurs défis. Ouvert à tous : le plan d'un
 * cours se propose sans abonnement ; créer demande l'abonnement Studio,
 * après une création d'essai. Le prix est lu dans `formules.json`.
 */
type Outil = 'cours' | 'script' | 'quiz' | 'labo' | 'clips'

const OUTILS: { cle: Outil; titre: string; resume: string }[] = [
  { cle: 'cours', titre: 'Écrire un cours', resume: 'Le plan, puis les chapitres, les exercices et leurs corrigés.' },
  { cle: 'script', titre: 'Script de cours vidéo', resume: 'Ce que vous dites, scène par scène, et ce que montre l’écran.' },
  { cle: 'quiz', titre: 'Quiz avec l’IA', resume: 'Un brouillon de quiz, rangé dans vos quiz pour relecture.' },
  { cle: 'labo', titre: 'Créer un labo', resume: 'Votre expérience, animée par l’IA, à partir d’un de nos labos.' },
  { cle: 'clips', titre: 'Clips courts', resume: 'Trois extraits de vos vidéos, à publier sur les réseaux.' },
]

const PRIX = TARIFS.studio.prixGnf

/** Le refus « abonnement requis » du serveur (402). */
const demandeLAbonnement = (cause: unknown) =>
  cause instanceof ApiError && cause.status === 402 && cause.details?.abonnement === true

const message = (cause: unknown, defaut: string) => (cause instanceof Error ? cause.message : defaut)

export function Studio() {
  const etat = useAsync(() => studioIa.etat(), [])
  const creations = useAsync(() => studioIa.creations().catch(() => ({ cours: [], scripts: [] })), [])
  // `?outil=labo` : « Créer votre labo » depuis un cours mène ici (lot 3).
  const [recherche] = useSearchParams()
  const demande = recherche.get('outil')
  const [outil, setOutil] = useState<Outil>(
    OUTILS.some((o) => o.cle === demande) ? (demande as Outil) : 'cours',
  )
  const [paywall, setPaywall] = useState<'STUDIO' | 'LABO' | null>(null)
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
      {etat.data ? <EtatDuStudioBandeau etat={etat.data} onSAbonner={() => setPaywall('STUDIO')} /> : null}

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
        <OutilCours etat={etat.data} onAbonnement={() => setPaywall('STUDIO')} onCree={apres} />
      ) : outil === 'script' ? (
        <OutilScript etat={etat.data} onAbonnement={() => setPaywall('STUDIO')} onCree={apres} />
      ) : outil === 'quiz' ? (
        <OutilQuiz etat={etat.data} onAbonnement={() => setPaywall('STUDIO')} onCree={apres} />
      ) : outil === 'labo' ? (
        <OutilLabo
          etat={etat.data}
          onAbonnement={() => setPaywall('STUDIO')}
          onAchatLabo={() => setPaywall('LABO')}
          onCree={apres}
        />
      ) : (
        <OutilClips etat={etat.data} onAbonnement={() => setPaywall('STUDIO')} onCree={apres} />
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
      {paywall === 'STUDIO' ? (
        <Dialogue titre="Abonnez-vous au Studio IA" onFermer={() => setPaywall(null)}>
          <AbonnementStudio
            plan="STUDIO"
            prix={PRIX}
            lignes={[
              `${TARIFS.studio.creationsParMois} créations par mois : cours, scripts vidéo et quiz`,
              `${TARIFS.studio.labosCompris} labo à vous compris chaque mois`,
              `Pour ${TARIFS.studio.jours} jours, sans renouvellement automatique`,
            ]}
            onActif={apres}
          />
        </Dialogue>
      ) : paywall === 'LABO' ? (
        <Dialogue titre="Un labo de plus" onFermer={() => setPaywall(null)}>
          <AbonnementStudio
            plan="LABO"
            prix={TARIFS.studio.prixLaboGnf}
            lignes={['Un labo à vous, écrit par l’IA et vérifié par l’équipe', 'Il reste dans vos labos, même après l’abonnement']}
            onActif={apres}
          />
        </Dialogue>
      ) : null}
    </div>
  )
}

/* --- L'état : essai, abonnement, compteur ---------------------------------- */

function EtatDuStudioBandeau({ etat, onSAbonner }: { etat: EtatDuStudio; onSAbonner: () => void }) {
  if (etat.actif && etat.parLEcole) {
    return (
      <p className="studio__etat">
        Studio de {etat.parLEcole} · {etat.creationsCeMois} création{etat.creationsCeMois > 1 ? 's' : ''} sur{' '}
        {etat.creationsParMois} ce mois-ci, pour tous ses professeurs
      </p>
    )
  }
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

/* --- 4. Créer un labo (lot 3) ------------------------------------------------ */

interface SaisieLabo {
  titre: string
  modele: string
  notion: string
  reglages: string
  mesure: string
  defis: string
}

const LABO_VIDE: SaisieLabo = { titre: '', modele: 'ohm', notion: '', reglages: '', mesure: '', defis: '' }

const MODELES_LABO: { nom: string; valeur: SaisieLabo }[] = [
  {
    nom: 'Un circuit électrique',
    valeur: {
      titre: 'Le circuit de la maison',
      modele: 'ohm',
      notion: 'Dans un circuit en série, le courant est le même partout. Plus la résistance est grande, plus le courant est faible.',
      reglages: 'La tension de la pile, de 1,5 à 12 V, et deux résistances, de 10 à 500 ohms.',
      mesure: 'L’intensité du courant en milliampères, et si la lampe s’allume.',
      defis: 'Allumer la lampe avec 4,5 V ; obtenir 20 mA ; éteindre la lampe en changeant une seule résistance.',
    },
  },
  {
    nom: 'La chute d’un objet',
    valeur: {
      titre: 'Lâcher une mangue du manguier',
      modele: 'chute',
      notion: 'Sans frottement, un objet tombe de plus en plus vite. Sa vitesse dépend de la hauteur, pas de sa masse.',
      reglages: 'La hauteur de départ, de 1 à 20 m, et la masse de l’objet, de 0,1 à 2 kg.',
      mesure: 'La durée de la chute et la vitesse à l’arrivée.',
      defis: 'Une chute de plus de 2 s ; une arrivée à 10 m/s ; montrer que la masse ne change rien.',
    },
  },
  {
    nom: 'Le rendement d’un moteur',
    valeur: {
      titre: 'Le rendement d’un moteur électrique',
      modele: 'fonctions',
      notion: 'Le rendement compare l’énergie utile à l’énergie consommée. Les pertes chauffent le moteur.',
      reglages: 'La puissance absorbée, de 100 à 2 000 W, et les pertes, de 0 à 50 %.',
      mesure: 'La puissance utile en watts, et le rendement en pourcentage.',
      defis: 'Un rendement de 80 % ; une puissance utile de 1 000 W ; trouver les pertes d’un moteur à 60 %.',
    },
  },
]

const STATUT_DU_LABO: Record<LaboASoi['statut'], string> = {
  BROUILLON: 'Brouillon',
  A_VALIDER: 'En vérification',
  VALIDE: 'Validé',
  REFUSE: 'Refusé',
}

function OutilLabo({ etat, onAbonnement, onAchatLabo, onCree }: PropsOutil & { onAchatLabo: () => void }) {
  const [saisie, setSaisie] = useState<SaisieLabo>(LABO_VIDE)
  const [cree, setCree] = useState<LaboASoi & { html: string }>()
  const [envoye, setEnvoye] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [vu, setVu] = useState<string>()
  const miens = useAsync(() => studioIa.labos().catch(() => ({ labos: [] as LaboASoi[] })), [])
  const pret =
    saisie.titre.trim().length >= 3 && saisie.notion.trim().length >= 10
    && saisie.reglages.trim().length >= 3 && saisie.mesure.trim().length >= 3

  const creer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      setCree(
        await studioIa.labo({
          titre: saisie.titre.trim(),
          modele: saisie.modele,
          notion: saisie.notion.trim(),
          reglages: saisie.reglages.trim(),
          mesure: saisie.mesure.trim(),
          defis: saisie.defis.trim() || undefined,
        }),
      )
      setEnvoye(false)
      onCree()
      miens.reload()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 402 && cause.details?.achatLabo === true) onAchatLabo()
      else if (demandeLAbonnement(cause)) onAbonnement()
      else setErreur(message(cause, 'Le labo n’a pas pu être créé.'))
    } finally {
      setEnvoi(false)
    }
  }

  const soumettre = async (id: string) => {
    setErreur(undefined)
    try {
      await studioIa.soumettreLabo(id)
      if (cree?.id === id) setEnvoye(true)
      miens.reload()
    } catch (cause) {
      setErreur(message(cause, 'Le labo n’a pas pu être envoyé.'))
    }
  }

  const cout = !etat
    ? null
    : !etat.actif
      ? `Le labo à soi fait partie du Studio IA, à ${gnf(etat.prixGnf)} par mois.`
      : etat.labosComprisRestants > 0
        ? 'Compris dans votre abonnement : un labo par mois.'
        : etat.labosRestants > 0
          ? 'Payé par un labo déjà acheté.'
          : `Ce labo : ${gnf(etat.prixLaboGnf)}.`

  return (
    <section className="stack">
      {cree ? (
        <div className="stack studio__resultat">
          <Banner tone="violette">
            {envoye
              ? 'Envoyé à l’équipe. Vous pouvez déjà le joindre à vos cours ; vos élèves le verront une fois validé.'
              : 'Votre labo est prêt. Essayez-le ci-dessous, puis envoyez-le à l’équipe pour qu’elle le vérifie.'}
          </Banner>
          <iframe className="labo-perso__cadre" title={`Aperçu : ${cree.titre}`} sandbox="allow-scripts" srcDoc={cree.html} />
          {envoye ? null : (
            <Button block onClick={() => void soumettre(cree.id)}>
              Envoyer à l’équipe
            </Button>
          )}
          <Button variant="ghost" onClick={() => { setCree(undefined); setSaisie(LABO_VIDE) }}>
            Créer un autre labo
          </Button>
        </div>
      ) : (
        <>
          <Modeles modeles={MODELES_LABO} onChoisir={setSaisie} />
          <Field label="Le labo de départ" hint="L’IA garde son esprit et change le contenu.">
            <Select value={saisie.modele} onChange={(e) => setSaisie({ ...saisie, modele: e.target.value })}>
              {MATIERES_DU_LABO.map((m) => (
                <optgroup key={m.id} label={m.nom}>
                  {LABOS.filter((l) => l.matiere === m.id).map((l) => (
                    <option key={l.id} value={l.id}>{l.sujet}</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Titre du labo">
            <TextInput value={saisie.titre} maxLength={120} onChange={(e) => setSaisie({ ...saisie, titre: e.target.value })} />
          </Field>
          <Field label="La notion, en deux phrases">
            <textarea className="field__input" rows={3} maxLength={800} value={saisie.notion} onChange={(e) => setSaisie({ ...saisie, notion: e.target.value })} />
          </Field>
          <Field label="Ce que l’élève règle" hint="Chaque réglage, avec ses bornes et son unité.">
            <textarea className="field__input" rows={2} maxLength={600} value={saisie.reglages} onChange={(e) => setSaisie({ ...saisie, reglages: e.target.value })} />
          </Field>
          <Field label="Ce qu’il mesure">
            <textarea className="field__input" rows={2} maxLength={600} value={saisie.mesure} onChange={(e) => setSaisie({ ...saisie, mesure: e.target.value })} />
          </Field>
          <Field label="Vos défis (facultatif)" hint="Sans défi, l’IA en propose trois.">
            <textarea className="field__input" rows={2} maxLength={800} value={saisie.defis} onChange={(e) => setSaisie({ ...saisie, defis: e.target.value })} />
          </Field>
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <Button block disabled={!pret || envoi} occupe={envoi} libelleOccupe="L’IA écrit votre labo… (une à deux minutes)" onClick={() => void creer()}>
            Créer l’animation
          </Button>
          {cout ? <p className="faint micro">{cout}</p> : null}
        </>
      )}

      {(miens.data?.labos ?? []).length > 0 ? (
        <div className="stack stack--tight">
          <h2 className="section-title">Mes labos</h2>
          {(miens.data?.labos ?? []).map((l) => (
            <div className="row row--between studio__creation" key={l.id}>
              <span className="small">
                <strong>{l.titre}</strong> · {STATUT_DU_LABO[l.statut]}
                {l.statut === 'REFUSE' && l.motif ? ` : ${l.motif}` : ''}
              </span>
              <span className="row" style={{ gap: 'var(--espace-2)' }}>
                <Button variant="ghost" onClick={() => setVu(l.id)}>Voir</Button>
                {l.statut === 'BROUILLON' || l.statut === 'REFUSE' ? (
                  <Button variant="ghost" onClick={() => void soumettre(l.id)}>Envoyer</Button>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {vu ? (
        <Dialogue titre="Mon labo" onFermer={() => setVu(undefined)}>
          <LaboOuvert id={vu} />
        </Dialogue>
      ) : null}
    </section>
  )
}

/* --- 5. Clips courts (lot 3) ------------------------------------------------ */

function OutilClips({ etat, onAbonnement, onCree }: PropsOutil) {
  const lecture = useAsync(() => studioIa.clipsVideos(), [])
  const [itemId, setItemId] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [attente, setAttente] = useState<string>()
  const [erreur, setErreur] = useState<string>()
  const [lot, setLot] = useState<string>()

  const videos = lecture.data?.videos ?? []
  const choisie = itemId || videos[0]?.itemId || ''

  const trouver = async () => {
    if (!choisie) return
    setEnvoi(true)
    setErreur(undefined)
    setAttente(undefined)
    try {
      const reponse = await studioIa.clips(choisie)
      if (reponse.etat === 'TRANSCRIPTION') setAttente(reponse.message)
      else if (reponse.id) {
        setLot(reponse.id)
        onCree()
        lecture.reload()
      }
    } catch (cause) {
      if (demandeLAbonnement(cause)) onAbonnement()
      else setErreur(message(cause, 'Les clips n’ont pas pu être préparés.'))
    } finally {
      setEnvoi(false)
    }
  }

  if (lot) {
    return (
      <section className="stack studio__resultat">
        <VueDesClips id={lot} />
        <Button variant="ghost" onClick={() => setLot(undefined)}>
          Choisir une autre vidéo
        </Button>
      </section>
    )
  }

  return (
    <section className="stack">
      {lecture.loading ? <Skeleton height={48} /> : null}
      {lecture.data && videos.length === 0 ? (
        <div className="stack stack--tight">
          <p className="muted">
            Les clips se taillent dans vos vidéos. Déposez d’abord une vidéo dans un de vos cours.
          </p>
          <Link className="btn btn--ghost" to="/cours/mes-cours">
            Ouvrir mes cours vidéo
          </Link>
        </div>
      ) : null}
      {videos.length > 0 ? (
        <>
          <Field label="La vidéo" hint="L’IA lit ce que vous y dites et choisit trois passages de 20 à 60 secondes.">
            <Select value={choisie} onChange={(e) => setItemId(e.target.value)}>
              {videos.map((v) => (
                <option key={v.itemId} value={v.itemId}>
                  {v.cours ? `${v.cours} · ${v.titre}` : v.titre}
                </option>
              ))}
            </Select>
          </Field>
          {attente ? <Banner tone="attente">{attente}</Banner> : null}
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <Button block disabled={!choisie || envoi} occupe={envoi} libelleOccupe="L’IA écoute la vidéo…" onClick={() => void trouver()}>
            {attente ? 'Relancer' : 'Trouver trois extraits'}
          </Button>
          <CoutDeLaCreation etat={etat} />
        </>
      ) : null}

      {(lecture.data?.lots ?? []).length > 0 ? (
        <div className="stack stack--tight">
          <h2 className="section-title">Mes clips</h2>
          {(lecture.data?.lots ?? []).map((l) => (
            <div className="row row--between studio__creation" key={l.id}>
              <span className="small">
                <strong>{l.titre}</strong> · {formatDate(l.creeLe)}
              </span>
              <Button variant="ghost" onClick={() => setLot(l.id)}>Ouvrir</Button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}

function VueDesClips({ id }: { id: string }) {
  const lu = useAsync(() => studioIa.lotDeClips(id), [id])
  const [fichier, setFichier] = useState<Record<string, string>>({})
  const [copie, setCopie] = useState<string>()

  const telecharger = async (videoId: string) => {
    try {
      const reponse = await studioIa.telechargerClip(id, videoId)
      if (reponse.pret && reponse.url) {
        setFichier((f) => ({ ...f, [videoId]: '' }))
        window.location.assign(reponse.url)
      } else {
        setFichier((f) => ({ ...f, [videoId]: `Le fichier se prépare : ${reponse.pourcent ?? 0} %. Réessayez dans un instant.` }))
      }
    } catch (cause) {
      setFichier((f) => ({ ...f, [videoId]: message(cause, 'Le fichier n’a pas pu être préparé.') }))
    }
  }
  const copier = async (videoId: string, texte: string) => {
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(videoId)
      window.setTimeout(() => setCopie(undefined), 2500)
    } catch {
      // Le presse-papiers refusé : la légende reste lisible et se sélectionne.
    }
  }

  if (lu.loading) return <Skeleton height={120} count={3} />
  if (lu.error || !lu.data) return <Banner tone="ko">{lu.error ?? 'Ces clips sont introuvables.'}</Banner>
  const enPreparation = lu.data.clips.some((c) => c.etat === 'PREPARATION')
  return (
    <div className="stack">
      <h2 className="section-title">{lu.data.titre}</h2>
      {enPreparation ? (
        <div className="row row--between">
          <span className="muted small">Cloudflare découpe les clips : une à deux minutes.</span>
          <Button variant="ghost" onClick={lu.reload}>Actualiser</Button>
        </div>
      ) : null}
      {lu.data.clips.map((c) => (
        <div className="studio__clip" key={c.videoId}>
          <strong>{c.titre}</strong>
          <span className="faint micro">{c.secondes} secondes</span>
          {c.etat === 'PRET' && c.lecture ? (
            <iframe className="studio__lecteur" src={c.lecture} title={c.titre} allow="fullscreen" />
          ) : (
            <p className="muted small">{c.etat === 'ECHEC' ? 'Ce clip n’a pas pu être découpé.' : 'En préparation…'}</p>
          )}
          <p className="studio__texte">{c.legende}</p>
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button variant="ghost" onClick={() => void copier(c.videoId, `${c.titre}\n\n${c.legende}`)}>
              {copie === c.videoId ? 'Légende copiée' : 'Copier la légende'}
            </Button>
            {c.etat === 'PRET' ? (
              <Button variant="ghost" onClick={() => void telecharger(c.videoId)}>
                Télécharger le MP4
              </Button>
            ) : null}
          </div>
          {fichier[c.videoId] ? <p className="faint micro">{fichier[c.videoId]}</p> : null}
        </div>
      ))}
    </div>
  )
}

/* --- L'abonnement, dans une fenêtre ------------------------------------------ */

function AbonnementStudio({
  plan,
  prix,
  lignes,
  onActif,
}: {
  plan: 'STUDIO' | 'LABO'
  prix: number
  lignes: string[]
  onActif: () => void
}) {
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
        plan,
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
        {plan === 'LABO'
          ? 'Votre labo de plus est disponible. Vous pouvez le créer.'
          : `Votre Studio IA est actif${suivi.renouvelleLe ? ` jusqu’au ${formatDate(suivi.renouvelleLe)}` : ''}. Vous pouvez créer.`}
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
            valider : {plan === 'LABO' ? 'votre labo' : 'le Studio'} s’ouvre dès que le paiement est confirmé.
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
        {lignes.map((l) => (
          <li key={l}>{l}</li>
        ))}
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
      <Button block occupe={envoi === 'OM'} disabled={envoi !== undefined} libelleOccupe="Envoi de la demande…" onClick={() => void payer('OM')}>
        {`Payer ${gnf(prix)} par Orange Money`}
      </Button>
      <Button variant="ghost" block occupe={envoi === 'MOMO'} disabled={envoi !== undefined} libelleOccupe="Envoi de la demande…" onClick={() => void payer('MOMO')}>
        {`Payer ${gnf(prix)} par MTN MoMo`}
      </Button>
      <p className="muted small">Sans carte bancaire. Votre téléphone vous demandera votre code : rien n’est débité avant.</p>
    </div>
  )
}
