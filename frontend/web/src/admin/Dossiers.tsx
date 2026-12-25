import { Link } from 'react-router-dom'
import { useState } from 'react'

import {
  dossiersAVerifier,
  serveurDisponible,
  type DossierAVerifier,
  type PieceDeDossier,
} from '../api/server'
import { PageHead, SegmentedToggle, Statut } from '../components/kit'
import { Banner, Button, Chip, Dialogue, EmptyState, Field, Skeleton, TextInput } from '../components/ui'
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
 *
 * --- Une vérification se retire (23/12) -------------------------------------
 *
 * L'onglet « Vérifiés » liste les professeurs dont l'identité ou le diplôme
 * est vérifié. Le retrait porte sur l'un ou l'autre, pas sur une pièce : des
 * comptes ont été vérifiés à la main, sans pièce à refuser. Il se motive, le
 * professeur lit le motif, et ses cours en direct se ferment jusqu'à une
 * nouvelle vérification.
 */
const ONGLETS = ['À vérifier', 'Vérifiés']

type Groupe = 'identite' | 'diplome'

const DU_GROUPE: Record<Groupe, string> = {
  identite: 'de l’identité',
  diplome: 'du diplôme',
}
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
  const [onglet, setOnglet] = useState(0)
  const [dernier, setDernier] = useState<string>()

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Dossiers des professeurs</h1>
        <Banner tone="attente">Cette page est indisponible pour le moment. Réessayez plus tard.</Banner>
      </div>
    )
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Dossiers des professeurs" />
      <SegmentedToggle
        label="L’état des dossiers"
        labels={ONGLETS}
        selected={onglet}
        onSelect={(index) => {
          setDernier(undefined)
          setOnglet(index)
        }}
      />

      {dernier ? <Banner tone="violette">{dernier}</Banner> : null}

      {onglet === 0 ? <AVerifier onTranchee={setDernier} /> : <Verifies onRetiree={setDernier} />}
    </div>
  )
}

/** La file : les professeurs dont une pièce attend, les plus anciens d'abord. */
function AVerifier({ onTranchee }: { onTranchee: (phrase: string) => void }) {
  const file = useAsync(() => dossiersAVerifier.liste(), [])
  const [ouverte, setOuverte] = useState<{ dossier: DossierAVerifier; piece: PieceDeDossier } | null>(null)

  if (file.loading) return <Skeleton />
  if (file.error || !file.data) {
    return (
      <>
        <Banner tone="ko">{file.error ?? 'La file des dossiers n’a pas pu être lue.'}</Banner>
        <div className="row-actions">
          <Button onClick={file.reload}>Réessayer</Button>
        </div>
      </>
    )
  }

  const { dossiers, enAttente } = file.data
  return (
    <>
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
          <p className="faint small">
            {enAttente} {enAttente > 1 ? 'professeurs attendent' : 'professeur attend'}.
          </p>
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
            onTranchee(phrase)
            setOuverte(null)
            file.reload()
          }}
        />
      ) : null}
    </>
  )
}

/** Les professeurs vérifiés : on y cherche quelqu'un, et on y retire une vérification. */
function Verifies({ onRetiree }: { onRetiree: (phrase: string) => void }) {
  const [saisie, setSaisie] = useState('')
  const [q, setQ] = useState('')
  const liste = useAsync(() => dossiersAVerifier.verifies(q), [q])
  const [ouverte, setOuverte] = useState<{ dossier: DossierAVerifier; piece: PieceDeDossier } | null>(null)
  const [retrait, setRetrait] = useState<{ dossier: DossierAVerifier; groupe: Groupe } | null>(null)

  const effacer = () => {
    setSaisie('')
    setQ('')
  }

  return (
    <>
      <form
        className="stack stack--tight"
        onSubmit={(evenement) => {
          evenement.preventDefault()
          setQ(saisie.trim())
        }}
      >
        <Field label="Chercher un professeur vérifié" hint="Un prénom, un nom ou un numéro. Deux caractères au minimum.">
          <TextInput
            value={saisie}
            maxLength={60}
            placeholder="620 12 12 12, ou Mariama"
            onChange={(e) => setSaisie(e.target.value)}
          />
        </Field>
        <div className="row-actions">
          <Button type="submit" disabled={saisie.trim().length < 2}>
            Chercher
          </Button>
          {q ? (
            <Button variant="ghost" onClick={effacer}>
              Effacer la recherche
            </Button>
          ) : null}
        </div>
      </form>

      {liste.loading ? (
        <Skeleton />
      ) : liste.error || !liste.data ? (
        <>
          <Banner tone="ko">{liste.error ?? 'Les professeurs vérifiés n’ont pas pu être lus.'}</Banner>
          <div className="row-actions">
            <Button onClick={liste.reload}>Réessayer</Button>
          </div>
        </>
      ) : liste.data.dossiers.length === 0 ? (
        <EmptyState
          icon="shield"
          title={q ? 'Aucun professeur vérifié ne correspond' : 'Aucun professeur vérifié pour l’instant'}
          description={
            q
              ? 'Un numéro se cherche sur ses chiffres, avec ou sans espaces.'
              : 'Un professeur dont l’identité ou le diplôme est vérifié se retrouve ici.'
          }
          action={
            q ? (
              <Button variant="ghost" onClick={effacer}>
                Effacer la recherche
              </Button>
            ) : (
              <Button variant="ghost" onClick={liste.reload}>
                Relire la liste
              </Button>
            )
          }
        />
      ) : (
        <div className="stack">
          {liste.data.dossiers.map((dossier) => (
            <CarteDossier
              key={dossier.teacherId}
              dossier={dossier}
              onOuvrir={(piece) => setOuverte({ dossier, piece })}
              onRetirer={(groupe) => setRetrait({ dossier, groupe })}
            />
          ))}
          {liste.data.total > liste.data.dossiers.length ? (
            <p className="faint small">
              Les {liste.data.dossiers.length} premiers sur {liste.data.total} sont affichés. Cherchez un nom pour
              trouver les autres.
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
            onRetiree(phrase)
            setOuverte(null)
            liste.reload()
          }}
        />
      ) : null}

      {retrait ? (
        <FenetreDeRetrait
          dossier={retrait.dossier}
          groupe={retrait.groupe}
          onFermer={() => setRetrait(null)}
          onRetiree={(phrase) => {
            onRetiree(phrase)
            setRetrait(null)
            liste.reload()
          }}
        />
      ) : null}
    </>
  )
}

function CarteDossier({
  dossier,
  onOuvrir,
  onRetirer,
}: {
  dossier: DossierAVerifier
  onOuvrir: (piece: PieceDeDossier) => void
  /** Donné par l'onglet « Vérifiés » : ce qui est vérifié peut y être retiré. */
  onRetirer?: (groupe: Groupe) => void
}) {
  const identite = CONFIANCE[dossier.identite] ?? CONFIANCE.NONE!
  const diplome = CONFIANCE[dossier.diplome] ?? CONFIANCE.NONE!
  const lieu = [dossier.titre, dossier.ville].filter(Boolean).join(' · ')
  return (
    <section className="card stack stack--tight" aria-label={`Dossier de ${dossier.nom}`}>
      <div className="dossier__tete">
        <div className="rowitem__body">
          {/* La fiche complète (25/12) : on y arrive en touchant le nom. */}
          <Link className="dossier__nom" to={`/dossiers/${dossier.teacherId}`}>
            {dossier.nom}
          </Link>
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
      {onRetirer ? (
        <div className="row-actions">
          {dossier.identite === 'VERIFIED' ? (
            <Button variant="ghost" onClick={() => onRetirer('identite')}>
              Retirer la vérification de l’identité
            </Button>
          ) : null}
          {dossier.diplome === 'VERIFIED' ? (
            <Button variant="ghost" onClick={() => onRetirer('diplome')}>
              Retirer la vérification du diplôme
            </Button>
          ) : null}
        </div>
      ) : null}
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

export function FenetreDeLaPiece({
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
          ? 'Le professeur est prévenu, avec votre motif.'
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

function FenetreDeRetrait({
  dossier,
  groupe,
  onFermer,
  onRetiree,
}: {
  dossier: DossierAVerifier
  groupe: Groupe
  onFermer: () => void
  onRetiree: (phrase: string) => void
}) {
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const retirer = async () => {
    setOccupe(true)
    setErreur(undefined)
    try {
      await dossiersAVerifier.retirer(dossier.teacherId, { groupe, motif: motif.trim() })
      onRetiree(
        `La vérification ${DU_GROUPE[groupe]} de ${dossier.nom} est retirée. Le professeur est prévenu, avec votre motif.`,
      )
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le retrait n’a pas pu être enregistré. Réessayez.')
      setOccupe(false)
    }
  }

  return (
    <Dialogue titre={`Retirer la vérification ${DU_GROUPE[groupe]} · ${dossier.nom}`} onFermer={onFermer}>
      <p>Ses cours en direct se ferment jusqu’à une nouvelle vérification.</p>
      <Field
        label="Pourquoi la vérification est-elle retirée ?"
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
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <div className="row-actions">
        <Button onClick={() => void retirer()} disabled={occupe || motif.trim().length < MOTIF_MIN}>
          {occupe ? 'Enregistrement…' : 'Retirer et prévenir le professeur'}
        </Button>
        <Button variant="ghost" onClick={onFermer} disabled={occupe}>
          Revenir à la liste
        </Button>
      </div>
    </Dialogue>
  )
}
