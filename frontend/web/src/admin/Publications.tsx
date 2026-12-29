import { useState } from 'react'

import { panneau, type GenreRelu } from '../api/server'
import { PageHead } from '../components/kit'
import { Banner, Button, Card, Chip, Field, Skeleton } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Les publications à relire (29/12, lot 6).
 *
 * Les cours en direct, les quiz publics et les offres d'emploi paraissent
 * dès leur publication. L'équipe les relit ici, du plus ancien au plus
 * récent : valider les sort de la file ; retirer les dépublie, et l'auteur
 * reçoit le motif.
 */

const GENRES: Record<GenreRelu, string> = {
  COURS_DIRECT: 'Cours en direct',
  QUIZ: 'Quiz',
  OFFRE: 'Offre d’emploi',
  AVIS: 'Avis',
}

/** Le site public, où la publication se lit comme un visiteur la lit. */
const SITE = 'https://eduquali.com'

export function Publications() {
  const lecture = useAsync(() => panneau.publications(), [])
  const [filtre, setFiltre] = useState<GenreRelu | 'TOUT'>('TOUT')
  const [motifs, setMotifs] = useState<Record<string, string>>({})
  const [envoi, setEnvoi] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const decider = async (genre: GenreRelu, id: string, decision: 'VALIDEE' | 'RETIREE') => {
    const cle = `${genre}:${id}`
    setEnvoi(cle)
    setErreur(undefined)
    try {
      await panneau.deciderPublication(genre, id, { decision, motif: motifs[cle]?.trim() || undefined })
      lecture.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La décision n’a pas été enregistrée.')
    } finally {
      setEnvoi(undefined)
    }
  }

  const toutes = lecture.data?.aRelire ?? []
  const liste = filtre === 'TOUT' ? toutes : toutes.filter((p) => p.genre === filtre)
  const decidees = lecture.data?.decidees ?? []

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Publications à relire" />
      {lecture.loading ? <Skeleton height={120} count={3} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {lecture.data ? (
        <div className="filtres-relecture" role="group" aria-label="Filtrer">
          {(['TOUT', 'COURS_DIRECT', 'QUIZ', 'OFFRE', 'AVIS'] as const).map((g) => {
            const nombre = g === 'TOUT' ? toutes.length : toutes.filter((p) => p.genre === g).length
            return (
              <button
                key={g}
                type="button"
                className="filtres-relecture__bouton"
                aria-pressed={filtre === g}
                onClick={() => setFiltre(g)}
              >
                {g === 'TOUT' ? 'Tout' : GENRES[g]} · {nombre}
              </button>
            )
          })}
        </div>
      ) : null}

      {lecture.data && liste.length === 0 ? (
        <p className="muted">Rien à relire. Chaque nouvelle publication arrive ici.</p>
      ) : null}

      {liste.map((p) => {
        const cle = `${p.genre}:${p.id}`
        return (
          <Card key={cle}>
            <div className="stack">
              <div className="stack stack--tight">
                <span>
                  <Chip tone="violette">{GENRES[p.genre]}</Chip>
                </span>
                <strong>{p.titre}</strong>
                <span className="muted small">
                  {[p.auteur, p.matiere, `publié le ${formatDate(p.publieLe)}`].filter(Boolean).join(' · ')}
                </span>
                {p.detail ? <p className="small">{p.detail}</p> : null}
                <a className="small" href={`${SITE}${p.lien}`} target="_blank" rel="noreferrer">
                  Voir sur le site
                </a>
              </div>
              <Field label="Motif, si vous retirez" hint="Une phrase que l’auteur lira.">
                <textarea
                  className="field__input"
                  rows={2}
                  maxLength={300}
                  value={motifs[cle] ?? ''}
                  onChange={(e) => setMotifs({ ...motifs, [cle]: e.target.value })}
                />
              </Field>
              <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                <Button occupe={envoi === cle} disabled={envoi !== undefined} onClick={() => void decider(p.genre, p.id, 'VALIDEE')}>
                  Valider
                </Button>
                <Button
                  variant="ghost"
                  disabled={envoi !== undefined || !(motifs[cle] ?? '').trim()}
                  onClick={() => void decider(p.genre, p.id, 'RETIREE')}
                >
                  Retirer
                </Button>
              </div>
            </div>
          </Card>
        )
      })}

      {decidees.length > 0 ? (
        <section className="stack">
          <h2 className="carte-titre">Dernières décisions</h2>
          <div className="lignes">
            {decidees.map((d) => (
              <div key={`${d.genre}:${d.id}`} className="ligne-service ligne-service--ligne">
                <span className="stack stack--tight" style={{ minWidth: 0 }}>
                  <strong>{d.titre ?? GENRES[d.genre]}</strong>
                  <span className="muted small">
                    {[GENRES[d.genre], formatDate(d.decideeLe), d.motif].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Chip tone={d.decision === 'VALIDEE' ? 'ok' : 'ko'}>{d.decision === 'VALIDEE' ? 'Validée' : 'Retirée'}</Chip>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
