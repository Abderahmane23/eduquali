import { useState } from 'react'
import { Link } from 'react-router-dom'

import { avisDesCours } from '../api/server'
import { useSession } from '../app/session'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { Banner, Button, Field, Skeleton } from './ui'

/** « 4,6 » : une décimale, à la française. */
export const noteLue = (moyenne: number) => moyenne.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

/**
 * Cinq étoiles, pleines jusqu'à la note ; lues comme « 4,6 sur 5 ». Une
 * étoile ne se remplit qu'à partir de ,75 : 4,6 ne s'affiche pas comme 5.
 */
export function Etoiles({ note }: { note: number }) {
  const pleines = Math.floor(note + 0.25)
  return (
    <span className="etoiles" role="img" aria-label={`${noteLue(note)} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= pleines ? 'etoile etoile--pleine' : 'etoile'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  )
}

/**
 * Les avis d'un cours vidéo (29/12, lot 7) : la moyenne, les derniers avis
 * avec les initiales de leur auteur, et le formulaire pour qui a acheté.
 */
export function AvisDuCours({ coursId }: { coursId: string }) {
  const { session } = useSession()
  const lecture = useAsync(() => avisDesCours.lire(coursId), [coursId, session?.userId])
  const a = lecture.data
  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [modifier, setModifier] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const ouvrir = () => {
    setNote(a?.monAvis?.note ?? 0)
    setCommentaire(a?.monAvis?.commentaire ?? '')
    setModifier(true)
  }

  const publier = async () => {
    if (note < 1) {
      setErreur('Choisissez une note de 1 à 5 étoiles.')
      return
    }
    setEnvoi(true)
    setErreur(undefined)
    try {
      await avisDesCours.noter(coursId, { note, commentaire: commentaire.trim() || undefined })
      setModifier(false)
      lecture.reload()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Votre avis n’a pas été enregistré.')
    } finally {
      setEnvoi(false)
    }
  }

  if (lecture.loading) return <Skeleton height={64} />
  if (!a) return null

  return (
    <section className="avis stack" aria-labelledby="avis-titre">
      <h2 id="avis-titre" className="section-title">
        Avis des élèves
        {a.moyenne != null ? (
          <span className="avis__moyenne">
            <Etoiles note={a.moyenne} />
            {noteLue(a.moyenne)} sur 5 · {a.nombre} avis
          </span>
        ) : null}
      </h2>

      {session && a.nombre === 0 && !a.peutNoter ? (
        <p className="muted small">Pas encore d’avis. Les élèves qui achètent ce cours peuvent le noter.</p>
      ) : null}

      {a.peutNoter && !modifier ? (
        <div className="avis__mien">
          {a.monAvis ? (
            <>
              <span className="small">
                Votre avis : <Etoiles note={a.monAvis.note} />
                {a.monAvis.masque ? ' · masqué par l’équipe' : ''}
              </span>
              <Button variant="ghost" onClick={ouvrir}>
                Modifier mon avis
              </Button>
            </>
          ) : (
            <Button onClick={ouvrir}>Noter ce cours</Button>
          )}
        </div>
      ) : null}

      {modifier ? (
        <form
          className="avis__formulaire stack"
          onSubmit={(e) => {
            e.preventDefault()
            void publier()
          }}
        >
          <fieldset className="avis__choix">
            <legend className="field__label">Votre note</legend>
            {[1, 2, 3, 4, 5].map((i) => (
              <label key={i} className="avis__etoile">
                <input type="radio" name="note" value={i} checked={note === i} onChange={() => setNote(i)} />
                <span className={i <= note ? 'etoile etoile--pleine' : 'etoile'} aria-hidden="true">
                  ★
                </span>
                <span className="sr-only">{`${i} sur 5`}</span>
              </label>
            ))}
          </fieldset>
          <Field label="Votre commentaire" hint="Facultatif. Seules vos initiales seront affichées.">
            <textarea
              className="field__input"
              rows={3}
              maxLength={500}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
          </Field>
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button type="submit" occupe={envoi} libelleOccupe="Envoi…">
              Publier mon avis
            </Button>
            <Button variant="quiet" onClick={() => setModifier(false)}>
              Annuler
            </Button>
          </div>
        </form>
      ) : null}

      {a.avis.length > 0 ? (
        <ul className="avis__liste">
          {a.avis.map((un, i) => (
            <li key={`${un.initiales}-${un.le}-${i}`} className="avis__ligne">
              <span className="avis__tete">
                <strong>{un.initiales}</strong>
                <Etoiles note={un.note} />
                <span className="muted small">{formatDate(un.le)}</span>
              </span>
              {un.commentaire ? <p>{un.commentaire}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {!session ? (
        <p className="muted small">
          <Link to="/connexion">Connectez-vous</Link> pour noter un cours que vous avez acheté.
        </p>
      ) : null}
    </section>
  )
}
