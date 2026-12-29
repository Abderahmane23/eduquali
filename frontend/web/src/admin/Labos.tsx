import { useState } from 'react'

import { panneau } from '../api/server'
import { PageHead } from '../components/kit'
import { Banner, Button, Card, Field, Skeleton } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Les labos à soi à valider (28/12, lot 3).
 *
 * Un professeur a décrit son labo, l'IA a écrit l'animation. L'équipe
 * l'essaie ici, dans le même cadre isolé que les élèves, et décide : validé,
 * il s'ouvre aux élèves de ce professeur ; refusé, le motif lui est montré.
 */
export function Labos() {
  const lecture = useAsync(() => panneau.labos(), [])
  const [motifs, setMotifs] = useState<Record<string, string>>({})
  const [envoi, setEnvoi] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const decider = async (id: string, decision: 'VALIDE' | 'REFUSE') => {
    setEnvoi(id)
    setErreur(undefined)
    try {
      await panneau.deciderLabo(id, { decision, motif: motifs[id]?.trim() || undefined })
      lecture.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La décision n’a pas été enregistrée.')
    } finally {
      setEnvoi(undefined)
    }
  }

  const liste = lecture.data?.labos ?? []
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Labos à valider" />
      {lecture.loading ? <Skeleton height={120} count={2} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {lecture.data && liste.length === 0 ? (
        <p className="muted">Aucun labo n’attend de décision. Ils arrivent ici quand un professeur envoie le sien.</p>
      ) : null}
      {liste.map((l) => (
        <Card key={l.id}>
          <div className="stack">
            <div className="stack stack--tight">
              <strong>{l.titre}</strong>
              <span className="muted small">
                {l.auteur} · d’après le labo « {l.modele} » · {formatDate(l.creeLe)}
              </span>
              <p className="small">
                <strong>Notion :</strong> {l.consigne.notion}
              </p>
              <p className="small">
                <strong>Réglages :</strong> {l.consigne.reglages} · <strong>Mesure :</strong> {l.consigne.mesure}
              </p>
            </div>
            <iframe className="labo-perso__cadre" title={`Labo à valider : ${l.titre}`} sandbox="allow-scripts" srcDoc={l.html} />
            <Field label="Motif, si vous refusez" hint="Une phrase que le professeur lira.">
              <textarea
                className="field__input"
                rows={2}
                maxLength={500}
                value={motifs[l.id] ?? ''}
                onChange={(e) => setMotifs({ ...motifs, [l.id]: e.target.value })}
              />
            </Field>
            <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
              <Button occupe={envoi === l.id} disabled={envoi !== undefined} onClick={() => void decider(l.id, 'VALIDE')}>
                Valider
              </Button>
              <Button
                variant="ghost"
                disabled={envoi !== undefined || !(motifs[l.id] ?? '').trim()}
                onClick={() => void decider(l.id, 'REFUSE')}
              >
                Refuser
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}
