/**
 * Le cours en direct, après sa publication (28/12) : la page « publié » avec
 * son lien à partager, la liste de ses cours et la modification de l'un
 * d'eux.
 */
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { parrainage, studioIa } from '../api/server'
import type { LiveCourse } from '../api/types'
import { useSession } from '../app/session'
import { MotDeChouette } from '../components/Chouette'
import { AppBar, Banner, Button, Card, Field, Select, Skeleton, TextInput } from '../components/ui'
import { LABOS, MATIERES_DU_LABO } from '../labo/defis'
import { useAsync } from '../lib/useAsync'

/** Le nom lisible d'un labo, ou `null`. Un labo à soi est celui du professeur. */
export function nomDuLabo(id: string | undefined | null): string | null {
  if (!id) return null
  if (id.startsWith('perso:')) return 'le labo de votre professeur'
  return LABOS.find((l) => l.id === id)?.sujet ?? null
}

/** L'adresse où l'élève ouvre un labo joint. */
export function cheminDuLabo(id: string): string {
  return id.startsWith('perso:') ? `/labo/perso/${id.slice('perso:'.length)}` : `/labo?labo=${id}`
}

/**
 * Le choix d'un labo : ceux du site, groupés par matière, puis les siens
 * (lot 3), et de quoi en créer un dans le Studio IA. Partagé par le direct
 * et les cours vidéo.
 */
export function ChoixDuLabo({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const miens = useAsync(() => studioIa.labos().catch(() => ({ labos: [] })), [])
  const utilisables = (miens.data?.labos ?? []).filter((l) => l.statut !== 'REFUSE')
  return (
    <div className="stack stack--tight">
      <Field label="Labo">
        <Select value={valeur} onChange={(e) => onChange(e.target.value)}>
          <option value="">Aucun</option>
          {utilisables.length > 0 ? (
            <optgroup label="Mes labos">
              {utilisables.map((l) => (
                <option key={l.id} value={`perso:${l.id}`}>
                  {l.statut === 'VALIDE' ? l.titre : `${l.titre} (en vérification)`}
                </option>
              ))}
            </optgroup>
          ) : null}
          {MATIERES_DU_LABO.map((m) => (
            <optgroup key={m.id} label={m.nom}>
              {LABOS.filter((l) => l.matiere === m.id).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.sujet}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      <Link className="small" to="/studio?outil=labo">
        Créer votre labo dans le Studio IA
      </Link>
    </div>
  )
}

/* --- Publié : le lien, et de quoi le partager ------------------------------ */

export function CoursPublie() {
  const { session } = useSession()
  const location = useLocation()
  const titre = (location.state as { titre?: string } | null)?.titre ?? ''
  const lien = useAsync(() => parrainage.lire().catch(() => null), [])
  const [copie, setCopie] = useState(false)

  const teacherId = session?.teacherId
  if (!teacherId) return <Navigate to="/tableau" replace />

  const adresse = `https://eduquali.com/professeurs/${teacherId}${
    lien.data?.code ? `?ref=${lien.data.code}` : ''
  }#seances`
  const message = `${titre ? `« ${titre} » : ` : ''}mon cours en direct est ouvert sur EduQuali. Réservez votre place : ${adresse}`

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(adresse)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 2500)
    } catch {
      // Le presse-papiers refusé : le lien reste lisible, et se sélectionne.
    }
  }
  const partager = () => {
    void navigator.share?.({ title: 'EduQuali', text: message }).catch(() => undefined)
  }

  return (
    <>
      <AppBar title="Cours publié" />
      <div className="screen screen--narrow stack stack--loose">
        <MotDeChouette pose="fete">
          Votre cours est publié. Vos élèves peuvent réserver leur place.
        </MotDeChouette>

        <section className="stack stack--tight">
          <h2 className="section-title">Partagez-le</h2>
          <p className="muted small">
            Ce lien ouvre votre page, sur vos prochaines séances.
          </p>
          <input
            className="field__input"
            value={adresse}
            readOnly
            aria-label="Le lien de votre page"
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="gestes-du-partage">
            <a
              className="btn btn--primary"
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
            >
              Partager sur WhatsApp
            </a>
            <button type="button" className="btn btn--ghost" onClick={() => void copier()}>
              {copie ? 'Lien copié' : 'Copier le lien'}
            </button>
            {typeof navigator.share === 'function' ? (
              <button type="button" className="btn btn--ghost" onClick={partager}>
                Autres applications
              </button>
            ) : null}
          </div>
        </section>

        <div className="gestes-du-partage">
          <Link className="btn btn--ghost" to="/direct/mes-seances">
            Voir mes séances
          </Link>
          <Link className="btn btn--ghost" to="/direct/nouveau">
            Programmer une autre séance
          </Link>
        </div>
      </div>
    </>
  )
}

/* --- Ses cours, avec « Modifier » ------------------------------------------ */

export function VosCoursEnDirect() {
  const { session } = useSession()
  const cours = useAsync(
    () =>
      session?.teacherId ? api.myLiveCourses(session.teacherId) : Promise.resolve([]),
    [session?.teacherId],
  )
  const publies = (cours.data ?? []).filter((c) => c.status === 'PUBLISHED')
  if (publies.length === 0) return null

  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Vos cours</h2>
      {publies.map((c) => {
        const labo = nomDuLabo(c.labo)
        return (
          <Card key={c.id}>
            <div className="row row--between" style={{ gap: 'var(--espace-3)' }}>
              <div className="stack stack--tight" style={{ minWidth: 0 }}>
                <strong>{c.title || c.subject.name}</strong>
                <span className="muted small">
                  {[c.subject.name, c.level.name, labo ? `Labo : ${labo}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <Link className="btn btn--ghost" to={`/direct/cours/${c.id}/modifier`}>
                Modifier
              </Link>
            </div>
          </Card>
        )
      })}
    </section>
  )
}

/* --- Modifier un cours publié ---------------------------------------------- */

export function ModifierLeCours() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const cours = useAsync(
    () =>
      session?.teacherId ? api.myLiveCourses(session.teacherId) : Promise.resolve([]),
    [session?.teacherId],
  )
  const actuel = cours.data?.find((c) => c.id === id)

  return (
    <>
      <AppBar title="Modifier le cours" onBack />
      <div className="screen screen--narrow stack stack--loose">
        {cours.loading ? <Skeleton height={56} count={3} /> : null}
        {cours.error ? <Banner tone="ko">{cours.error}</Banner> : null}
        {cours.data && !actuel ? (
          <Banner tone="ko">Ce cours est introuvable parmi les vôtres.</Banner>
        ) : null}
        {actuel ? <FormulaireDeModification cours={actuel} /> : null}
      </div>
    </>
  )
}

function FormulaireDeModification({ cours }: { cours: LiveCourse }) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(cours.title ?? '')
  const [description, setDescription] = useState(cours.description ?? '')
  const [labo, setLabo] = useState(cours.labo ?? '')
  const [erreur, setErreur] = useState<string>()
  const [envoi, setEnvoi] = useState(false)

  const titreCourt = title.trim().length > 0 && title.trim().length < 3

  const enregistrer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await api.updateLiveCourse(cours.id, {
        ...(title.trim() ? { title: title.trim() } : {}),
        description: description.trim() || null,
        labo: labo || null,
      })
      navigate('/direct/mes-seances', { replace: true })
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'L’enregistrement n’a pas abouti.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <>
      <p className="muted small">
        {cours.subject.name} · {cours.level.name}. Le prix et les séances ne
        changent pas : vos élèves ont pu réserver à ce prix et à ces heures.
      </p>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Field
        label="Titre du cours"
        hint={titreCourt ? 'Trois caractères au moins.' : 'Sans titre, l’élève lit le nom de la matière.'}
      >
        <TextInput value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Description du cours">
        <textarea
          className="field__input"
          rows={4}
          value={description}
          maxLength={2000}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <section className="stack stack--tight">
        <h2 className="section-title">Exercice de labo</h2>
        <ChoixDuLabo valeur={labo} onChange={setLabo} />
      </section>
      <Button
        block
        disabled={titreCourt || envoi}
        occupe={envoi}
        libelleOccupe="Enregistrement…"
        onClick={() => void enregistrer()}
      >
        Enregistrer les modifications
      </Button>
    </>
  )
}
