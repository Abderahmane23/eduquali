import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { coursEcrits, studioIa } from '../api/server'
import { useSession } from '../app/session'
import { PageHead, SegmentedToggle } from '../components/kit'
import { Banner, Button, Card, Field, Select, Skeleton, TextInput } from '../components/ui'
import { NIVEAUX_DES_COURS, NOMS_DES_MATIERES } from '../lecons/chargement'
import {
  coursAEnvoyer,
  exerciceVide,
  exercicesIncomplets,
  sectionVide,
  type ExerciceSaisi,
  type SectionSaisie,
} from '../lecons/coursEcrit'
import { useAsync } from '../lib/useAsync'

/**
 * Écrire un cours pour ses élèves (31/12).
 *
 * Demande du propriétaire : le professeur et l'école ajoutent leurs propres
 * cours écrits. Un cours a la forme d'un chapitre des cours d'EduQuali —
 * des sections, « à retenir », des exercices à choix — et le même lecteur
 * l'affiche chez l'élève. Privé par défaut (décision du 31/12) : il paraît
 * chez les élèves de ses classes ; « Toute la communauté » l'ouvre à tous.
 *
 * Un cours du Studio IA se reprend en un geste : ses chapitres deviennent les
 * sections, ses définitions le « à retenir ». Ses exercices sont à réponse
 * libre : les questions à choix restent à écrire ici.
 */

export function CoursEcritEditeur() {
  const { session } = useSession()
  // Seuls le professeur et l'établissement écrivent des cours.
  if (session && session.role !== 'TEACHER' && session.role !== 'INSTITUTION') {
    return <Navigate to="/lecons" replace />
  }
  return <Editeur />
}

function Editeur() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const existant = useAsync(() => (id ? coursEcrits.lire(id) : Promise.resolve(null)), [id])
  const studio = useAsync(() => studioIa.creations().catch(() => ({ cours: [], scripts: [] })), [])

  const [titre, setTitre] = useState('')
  const [resume, setResume] = useState('')
  const [matiere, setMatiere] = useState('maths')
  const [niveau, setNiveau] = useState(() => {
    const demande = params.get('niveau') ?? '10e'
    return NIVEAUX_DES_COURS.some((n) => n.id === demande) ? demande : '10e'
  })
  const [visibilite, setVisibilite] = useState<'PRIVE' | 'PUBLIC'>('PRIVE')
  const [sections, setSections] = useState<SectionSaisie[]>([sectionVide()])
  const [aRetenir, setARetenir] = useState('')
  const [exercices, setExercices] = useState<ExerciceSaisi[]>([])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  // Un cours existant remplit le formulaire, une fois.
  useEffect(() => {
    const c = existant.data
    if (!c) return
    setTitre(c.titre)
    setResume(c.resume ?? '')
    setMatiere(c.matiere in NOMS_DES_MATIERES ? c.matiere : 'autre')
    setNiveau(c.niveau)
    setVisibilite(c.visibilite)
    setSections(c.contenu.sections.map((s) => ({ titre: s.titre, texte: s.paragraphes.join('\n\n') })))
    setARetenir(c.contenu.aRetenir.join('\n'))
    setExercices(
      c.contenu.exercices.map((e) => ({
        question: e.question,
        choix: [e.choix[0] ?? '', e.choix[1] ?? '', e.choix[2] ?? '', e.choix[3] ?? ''],
        bonne: e.bonne,
        explication: e.explication,
      })),
    )
  }, [existant.data])

  const reprendreDuStudio = async (courseId: string) => {
    setErreur(undefined)
    try {
      const cours = await studioIa.lireCours(courseId)
      setTitre(cours.title.slice(0, 160))
      setSections(
        cours.course.chapters
          .slice(0, 15)
          .map((ch) => ({ titre: ch.title.slice(0, 160), texte: ch.content.replace(/^#+\s*/gm, '') })),
      )
      setARetenir(cours.course.definitions.slice(0, 8).map((d) => `${d.term} : ${d.definition}`).join('\n'))
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Ce cours du Studio n’a pas pu être repris.')
    }
  }

  const pret = coursAEnvoyer({ titre, resume, matiere, niveau, visibilite, sections, aRetenir, exercices })
  const incompletes = exercicesIncomplets(exercices)

  const publier = async () => {
    if (!pret) {
      setErreur('Donnez un titre et au moins une section, avec son titre et son texte.')
      return
    }
    setEnvoi(true)
    setErreur(undefined)
    try {
      const { id: cree } = id ? await coursEcrits.modifier(id, pret) : await coursEcrits.creer(pret)
      navigate(`/lecons/perso/${cree}`, { replace: true })
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le cours n’a pas été enregistré.')
    } finally {
      setEnvoi(false)
    }
  }

  const retirer = async () => {
    if (!id || !window.confirm('Retirer ce cours ? Vos élèves ne le verront plus.')) return
    try {
      await coursEcrits.retirer(id)
      navigate(`/lecons?niveau=${encodeURIComponent(niveau)}`, { replace: true })
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le cours n’a pas été retiré.')
    }
  }

  if (id && existant.loading && !existant.data) return <div className="screen"><Skeleton height={320} count={1} /></div>
  if (id && existant.error) return <div className="screen"><Banner tone="ko">{existant.error}</Banner></div>

  const coursDuStudio = studio.data?.cours ?? []

  return (
    <div className="screen stack stack--loose editeur-cours">
      <PageHead title={id ? 'Modifier le cours' : 'Ajouter un cours écrit'} onBack />
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {!id && coursDuStudio.length > 0 ? (
        <Card>
          <div className="stack stack--tight">
            <strong>Reprendre un cours du Studio IA</strong>
            <Select
              id="editeur-studio"
              value=""
              onChange={(e) => {
                if (e.target.value) void reprendreDuStudio(e.target.value)
              }}
            >
              <option value="">Choisir un cours…</option>
              {coursDuStudio.map((c) => (
                <option key={c.courseId} value={c.courseId}>
                  {c.titre}
                </option>
              ))}
            </Select>
            <span className="muted small">Ses chapitres deviennent les sections. Ajoutez ensuite vos questions.</span>
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="stack">
          <Field label="Titre du cours">
            <TextInput id="editeur-titre" value={titre} maxLength={160} onChange={(e) => setTitre(e.target.value)} />
          </Field>
          <div className="editeur-cours__deux">
            <Field label="Matière">
              <Select id="editeur-matiere" value={matiere} onChange={(e) => setMatiere(e.target.value)}>
                {Object.entries(NOMS_DES_MATIERES).map(([cle, nom]) => (
                  <option key={cle} value={cle}>
                    {nom}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Niveau">
              <Select id="editeur-niveau" value={niveau} onChange={(e) => setNiveau(e.target.value)}>
                {NIVEAUX_DES_COURS.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.nom}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Résumé" hint="Facultatif. Une phrase : ce que le cours apprend.">
            <TextInput id="editeur-resume" value={resume} maxLength={300} onChange={(e) => setResume(e.target.value)} />
          </Field>
        </div>
      </Card>

      <section className="stack" aria-labelledby="editeur-sections">
        <h2 id="editeur-sections" className="section-title">La leçon</h2>
        {sections.map((s, i) => (
          <Card key={i}>
            <div className="stack stack--tight">
              <Field label={`Section ${i + 1} · titre`}>
                <TextInput
                  id={`editeur-section-${i}`}
                  value={s.titre}
                  maxLength={160}
                  onChange={(e) => setSections(sections.map((x, k) => (k === i ? { ...x, titre: e.target.value } : x)))}
                />
              </Field>
              <Field label="Texte" hint="Une ligne vide entre deux paragraphes.">
                <textarea
                  className="field__input"
                  rows={6}
                  value={s.texte}
                  onChange={(e) => setSections(sections.map((x, k) => (k === i ? { ...x, texte: e.target.value } : x)))}
                />
              </Field>
              {sections.length > 1 ? (
                <Button variant="quiet" onClick={() => setSections(sections.filter((_, k) => k !== i))}>
                  Retirer cette section
                </Button>
              ) : null}
            </div>
          </Card>
        ))}
        <Button variant="ghost" onClick={() => setSections([...sections, sectionVide()])}>
          Ajouter une section
        </Button>
      </section>

      <Card>
        <Field label="À retenir" hint="Facultatif. Une phrase par ligne, huit au plus.">
          <textarea className="field__input" rows={4} value={aRetenir} onChange={(e) => setARetenir(e.target.value)} />
        </Field>
      </Card>

      <section className="stack" aria-labelledby="editeur-exercices">
        <h2 id="editeur-exercices" className="section-title">Les exercices (facultatif)</h2>
        {exercices.map((ex, i) => (
          <Card key={i}>
            <div className="stack stack--tight">
              <Field label={`Question ${i + 1}`}>
                <TextInput
                  id={`editeur-question-${i}`}
                  value={ex.question}
                  maxLength={400}
                  onChange={(e) => setExercices(exercices.map((x, k) => (k === i ? { ...x, question: e.target.value } : x)))}
                />
              </Field>
              <fieldset className="editeur-cours__choix">
                <legend className="field__label">Les réponses : cochez la bonne (trois au moins)</legend>
                {ex.choix.map((choix, j) => (
                  <label key={j} className="editeur-cours__reponse">
                    <input
                      type="radio"
                      name={`bonne-${i}`}
                      checked={ex.bonne === j}
                      onChange={() => setExercices(exercices.map((x, k) => (k === i ? { ...x, bonne: j } : x)))}
                      aria-label={`Réponse ${j + 1} juste`}
                    />
                    <input
                      className="field__input"
                      value={choix}
                      maxLength={200}
                      placeholder={`Réponse ${j + 1}`}
                      onChange={(e) =>
                        setExercices(
                          exercices.map((x, k) =>
                            k === i
                              ? { ...x, choix: x.choix.map((c, n) => (n === j ? e.target.value : c)) as ExerciceSaisi['choix'] }
                              : x,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
              </fieldset>
              <Field label="La correction">
                <TextInput
                  id={`editeur-correction-${i}`}
                  value={ex.explication}
                  maxLength={600}
                  onChange={(e) => setExercices(exercices.map((x, k) => (k === i ? { ...x, explication: e.target.value } : x)))}
                />
              </Field>
              <Button variant="quiet" onClick={() => setExercices(exercices.filter((_, k) => k !== i))}>
                Retirer cette question
              </Button>
            </div>
          </Card>
        ))}
        {exercices.length < 12 ? (
          <Button variant="ghost" onClick={() => setExercices([...exercices, exerciceVide()])}>
            Ajouter une question
          </Button>
        ) : null}
      </section>

      <Card>
        <div className="stack stack--tight">
          <strong>Qui lit ce cours ?</strong>
          <SegmentedToggle
            label="Qui lit ce cours"
            labels={['Vos élèves seulement', 'Toute la communauté']}
            selected={visibilite === 'PRIVE' ? 0 : 1}
            onSelect={(i) => setVisibilite(i === 0 ? 'PRIVE' : 'PUBLIC')}
          />
          <span className="muted small">
            {visibilite === 'PRIVE'
              ? 'Il paraît chez les élèves de vos classes.'
              : 'Il paraît chez tous les élèves d’EduQuali de ce niveau, avec votre nom.'}
          </span>
        </div>
      </Card>

      {incompletes.length > 0 ? (
        <p className="muted small" role="status">
          {incompletes.length === 1
            ? `La question ${incompletes[0]} est incomplète : elle ne sera pas publiée.`
            : `Les questions ${incompletes.join(', ')} sont incomplètes : elles ne seront pas publiées.`}
        </p>
      ) : null}
      <div className="gestes">
        <Button disabled={envoi || !pret} onClick={() => void publier()}>
          {envoi ? 'Enregistrement…' : id ? 'Enregistrer les changements' : 'Publier ce cours'}
        </Button>
        {id ? (
          <Button variant="quiet" onClick={() => void retirer()}>
            Retirer ce cours
          </Button>
        ) : null}
      </div>
    </div>
  )
}
