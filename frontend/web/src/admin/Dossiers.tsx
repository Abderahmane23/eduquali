import { useState } from 'react'

import {
  dossiersAVerifier,
  serveurDisponible,
  type DossierAVerifier,
  type PieceDeDossier,
} from '../api/server'
import { PageHead, Statut } from '../components/kit'
import { Banner, Button, Chip, Dialogue, EmptyState, Field, Skeleton } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Les dossiers à vérifier (22/12) : le premier écran de l'équipe.
 *
 * Un professeur dépose quatre pièces ; un cours en direct ne s'ouvre que
 * lorsque son identité (recto, verso, photo) et son diplôme sont vérifiés.
 * Ici, l'équipe ouvre chaque pièce et la vérifie ou la refuse.
 *
 * --- On regarde avant de trancher -------------------------------------------
 *
 * Les deux boutons de décision ne sont que dans la fenêtre de la pièce : on
 * ne vérifie pas une pièce d'identité depuis une liste, sans l'avoir à
 * l'écran. L'adresse de la pièce se demande à l'ouverture et vit cinq
 * minutes ; chaque ouverture est tracée par le serveur.
 *
 * --- Un refus se motive -----------------------------------------------------
 *
 * Le motif part au professeur, dans sa notification et à côté de la pièce.
 * « Refusé » sans raison le renverrait redéposer la même photo.
 */
const NOMS: Record<string, string> = {
  ID_FRONT: 'Pièce d’identité, recto',
  ID_BACK: 'Pièce d’identité, verso',
  SELFIE: 'Photo du professeur',
  DIPLOMA: 'Diplôme',
  CV: 'CV',
}

const ETAT_DE_LA_PIECE: Record<string, { mot: string; ton: 'ok' | 'ko' | 'attente' }> = {
  UPLOADED: { mot: 'À vérifier', ton: 'attente' },
  VERIFIED: { mot: 'Vérifiée', ton: 'ok' },
  REJECTED: { mot: 'Refusée', ton: 'ko' },
}

const CONFIANCE: Record<string, { mot: string; ton: 'neutre' | 'ok' | 'attente' | 'ko' }> = {
  NONE: { mot: 'rien de déposé', ton: 'neutre' },
  PENDING: { mot: 'en attente', ton: 'attente' },
  VERIFIED: { mot: 'vérifié', ton: 'ok' },
  REJECTED: { mot: 'à reprendre', ton: 'ko' },
}

const MOTIF_MIN = 10
const MOTIF_MAX = 300

const poids = (octets: number) =>
  octets >= 1024 * 1024
    ? `${(octets / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
    : `${Math.max(1, Math.round(octets / 1024))} Ko`

export function Dossiers() {
  const file = useAsync(() => dossiersAVerifier.liste(), [])
  const [ouverte, setOuverte] = useState<{ dossier: DossierAVerifier; piece: PieceDeDossier } | null>(null)
  const [dernier, setDernier] = useState<string>()

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Dossiers à vérifier</h1>
        <Banner tone="attente">Cette page est indisponible pour le moment. Réessayez plus tard.</Banner>
      </div>
    )
  }
  if (file.loading) return <Skeleton />
  if (file.error || !file.data) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Dossiers à vérifier</h1>
        <Banner tone="ko">{file.error ?? 'La file des dossiers n’a pas pu être lue.'}</Banner>
        <div className="row-actions">
          <Button onClick={file.reload}>Réessayer</Button>
        </div>
      </div>
    )
  }

  const { dossiers, enAttente } = file.data
  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Dossiers à vérifier"
        stats={[
          {
            value: String(enAttente),
            label: enAttente > 1 ? 'professeurs attendent' : 'professeur attend',
          },
        ]}
      />

      {dernier ? <Banner tone="violette">{dernier}</Banner> : null}

      {dossiers.length === 0 ? (
        <EmptyState
          icon="shield"
          title="Aucune pièce à vérifier"
          description="Les pièces déposées par les professeurs arrivent ici, les plus anciennes d’abord."
          action={
            <Button variant="ghost" onClick={file.reload}>
              Relire la file
            </Button>
          }
        />
      ) : (
        <div className="stack">
          {dossiers.map((dossier) => (
            <CarteDossier key={dossier.teacherId} dossier={dossier} onOuvrir={(piece) => setOuverte({ dossier, piece })} />
          ))}
          {enAttente > dossiers.length ? (
            <p className="faint small">
              Les {dossiers.length} plus anciens sont affichés. Les suivants arrivent à mesure que la file avance.
            </p>
          ) : null}
        </div>
      )}

      {ouverte ? (
        <FenetreDeLaPiece
          dossier={ouverte.dossier}
          piece={ouverte.piece}
          onFermer={() => setOuverte(null)}
          onTranchee={(phrase) => {
            setDernier(phrase)
            setOuverte(null)
            file.reload()
          }}
        />
      ) : null}
    </div>
  )
}

function CarteDossier({
  dossier,
  onOuvrir,
}: {
  dossier: DossierAVerifier
  onOuvrir: (piece: PieceDeDossier) => void
}) {
  const identite = CONFIANCE[dossier.identite] ?? CONFIANCE.NONE!
  const diplome = CONFIANCE[dossier.diplome] ?? CONFIANCE.NONE!
  const lieu = [dossier.titre, dossier.ville].filter(Boolean).join(' · ')
  return (
    <section className="card stack stack--tight" aria-label={`Dossier de ${dossier.nom}`}>
      <div className="dossier__tete">
        <div className="rowitem__body">
          <strong>{dossier.nom}</strong>
          {lieu ? <span className="rowitem__sub">{lieu}</span> : null}
        </div>
        {dossier.depuis ? (
          <span className="faint small">En attente depuis le {formatDate(dossier.depuis)}</span>
        ) : null}
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Chip tone={identite.ton}>Identité : {identite.mot}</Chip>
        <Chip tone={diplome.ton}>Diplôme : {diplome.mot}</Chip>
      </div>
      <ul className="dossier__pieces">
        {dossier.pieces.map((piece) => {
          const etat = ETAT_DE_LA_PIECE[piece.status]
          return (
            <li key={piece.id} className="dossier__piece">
              <div className="rowitem__body">
                <strong>{NOMS[piece.type] ?? piece.type}</strong>
                <span className="rowitem__sub">
                  Reçue le {formatDate(piece.recueLe)}
                  {piece.sizeBytes ? ` · ${poids(piece.sizeBytes)}` : ''}
                </span>
                {piece.status === 'REJECTED' && piece.motif ? (
                  <span className="rowitem__sub">Motif du refus : {piece.motif}</span>
                ) : null}
              </div>
              {etat ? <Statut ton={etat.ton}>{etat.mot}</Statut> : null}
              <Button variant="ghost" onClick={() => onOuvrir(piece)}>
                {piece.status === 'UPLOADED' ? 'Ouvrir pour vérifier' : 'Revoir la pièce'}
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function FenetreDeLaPiece({
  dossier,
  piece,
  onFermer,
  onTranchee,
}: {
  dossier: DossierAVerifier
  piece: PieceDeDossier
  onFermer: () => void
  onTranchee: (phrase: string) => void
}) {
  const lien = useAsync(() => dossiersAVerifier.lien(piece.id), [piece.id])
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const nom = NOMS[piece.type] ?? piece.type

  const trancher = async (decision: 'VERIFIED' | 'REJECTED') => {
    setOccupe(true)
    setErreur(undefined)
    try {
      const rendu = await dossiersAVerifier.decider(piece.id, {
        decision,
        ...(decision === 'REJECTED' ? { motif: motif.trim() } : {}),
      })
      const suite =
        decision === 'REJECTED'
          ? `${dossier.nom} est prévenu, avec votre motif.`
          : rendu.identite === 'VERIFIED' && rendu.diplome === 'VERIFIED'
            ? `Le dossier de ${dossier.nom} est vérifié : ses cours en direct sont ouverts.`
            : `Il reste des pièces à vérifier pour ${dossier.nom}.`
      onTranchee(`${nom} : ${decision === 'VERIFIED' ? 'vérifiée' : 'refusée'}. ${suite}`)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La décision n’a pas pu être enregistrée. Réessayez.')
      setOccupe(false)
    }
  }

  const motifCourt = motif.trim().length < MOTIF_MIN
  return (
    <Dialogue titre={`${nom} · ${dossier.nom}`} onFermer={onFermer}>
      {lien.loading ? (
        <p className="faint">Ouverture de la pièce…</p>
      ) : lien.error || !lien.data ? (
        <>
          <Banner tone="ko">{lien.error ?? 'La pièce n’a pas pu être ouverte.'}</Banner>
          <div className="row-actions">
            <Button variant="ghost" onClick={lien.reload}>
              Rouvrir la pièce
            </Button>
          </div>
        </>
      ) : lien.data.genre === 'pdf' ? (
        <p>
          Cette pièce est un PDF.{' '}
          <a href={lien.data.url} target="_blank" rel="noreferrer">
            Ouvrir le PDF dans un nouvel onglet
          </a>
        </p>
      ) : (
        <>
          <img
            className="dossier__image"
            src={lien.data.url}
            alt={`${nom} de ${dossier.nom}`}
            referrerPolicy="no-referrer"
          />
          <a className="small" href={lien.data.url} target="_blank" rel="noreferrer">
            Ouvrir en grand dans un nouvel onglet
          </a>
        </>
      )}

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {piece.status !== 'UPLOADED' ? (
        <p className="faint small">
          Cette pièce est déjà {piece.status === 'VERIFIED' ? 'vérifiée' : 'refusée'}.
          {piece.motif ? ` Motif : ${piece.motif}` : ''}
        </p>
      ) : refus ? (
        <>
          <Field
            label="Pourquoi cette pièce est-elle refusée ?"
            hint={`Le professeur lira ce motif. ${MOTIF_MIN} caractères au moins.`}
          >
            <textarea
              className="field__input dossier__motif"
              rows={3}
              maxLength={MOTIF_MAX}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
            />
          </Field>
          <div className="row-actions">
            <Button onClick={() => void trancher('REJECTED')} disabled={occupe || motifCourt}>
              {occupe ? 'Enregistrement…' : 'Refuser et prévenir le professeur'}
            </Button>
            <Button variant="ghost" onClick={() => setRefus(false)} disabled={occupe}>
              Revenir à la pièce
            </Button>
          </div>
        </>
      ) : (
        <div className="row-actions">
          <Button onClick={() => void trancher('VERIFIED')} disabled={occupe || !lien.data}>
            {occupe ? 'Enregistrement…' : 'Vérifier cette pièce'}
          </Button>
          <Button variant="ghost" onClick={() => setRefus(true)} disabled={occupe}>
            Refuser cette pièce
          </Button>
        </div>
      )}
    </Dialogue>
  )
}
