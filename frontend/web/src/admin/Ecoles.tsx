import { Link } from 'react-router-dom'
import { useState } from 'react'

import { equipe, serveurDisponible, type EcoleAVerifier } from '../api/server'
import { PageHead, SegmentedToggle } from '../components/kit'
import { Banner, Button, Chip, Dialogue, EmptyState, Field, Skeleton } from '../components/ui'
import { formatDate, institutionTypeLabel } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * La vérification des établissements (23/12).
 *
 * Un établissement s'inscrit « en attente ». Aucune pièce n'est déposée :
 * l'équipe vérifie elle-même (un appel au responsable, une adresse, une
 * autorisation vue) et écrit comment. La carte porte de quoi le faire : le
 * responsable, le téléphone, l'adresse, et ce que l'établissement a déjà
 * saisi (classes, élèves).
 *
 * Un refus se motive, et le responsable lit le motif. La note d'une
 * vérification reste à l'équipe.
 *
 * Une vérification se retire (23/12) : c'est un refus motivé d'un
 * établissement vérifié. Il rejoint les refusés, d'où il se vérifie de nouveau.
 */
const ETATS = ['PENDING', 'REJECTED', 'VERIFIED'] as const
const ONGLETS = ['À vérifier', 'Refusés', 'Vérifiés']

// « École » et « Université » : les deux types dont l'adjectif prend un « e ».
const FEMININS = new Set(['SCHOOL', 'UNIVERSITY'])

const MOTIF_MIN = 10
const MOTIF_MAX = 300

const pluriel = (n: number, un: string, plusieurs: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`

export function Ecoles() {
  const [onglet, setOnglet] = useState(0)
  const etat = ETATS[onglet] ?? 'PENDING'
  const liste = useAsync(() => equipe.ecoles(etat), [etat])
  const [enCours, setEnCours] = useState<{ ecole: EcoleAVerifier; decision: 'VERIFIED' | 'REJECTED' } | null>(null)
  const [dernier, setDernier] = useState<string>()

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Établissements</h1>
        <Banner tone="attente">Cette page est indisponible pour le moment. Réessayez plus tard.</Banner>
      </div>
    )
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Établissements" />
      <SegmentedToggle
        label="L’état de vérification"
        labels={ONGLETS}
        selected={onglet}
        onSelect={(index) => {
          setDernier(undefined)
          setOnglet(index)
        }}
      />

      {dernier ? <Banner tone="violette">{dernier}</Banner> : null}

      {liste.loading ? (
        <Skeleton />
      ) : liste.error || !liste.data ? (
        <>
          <Banner tone="ko">{liste.error ?? 'Les établissements n’ont pas pu être lus.'}</Banner>
          <div className="row-actions">
            <Button onClick={liste.reload}>Réessayer</Button>
          </div>
        </>
      ) : liste.data.ecoles.length === 0 ? (
        <EmptyState
          icon="shield"
          title={
            etat === 'PENDING'
              ? 'Aucun établissement à vérifier'
              : etat === 'REJECTED'
                ? 'Aucun établissement refusé'
                : 'Aucun établissement vérifié pour l’instant'
          }
          description={
            etat === 'PENDING'
              ? 'Les établissements qui s’inscrivent arrivent ici, les plus anciens d’abord.'
              : 'Les décisions de l’équipe se retrouvent ici.'
          }
          action={
            <Button variant="ghost" onClick={liste.reload}>
              Relire la liste
            </Button>
          }
        />
      ) : (
        <div className="stack">
          {liste.data.ecoles.map((ecole) => (
            <CarteEcole key={ecole.id} ecole={ecole} onDecider={(decision) => setEnCours({ ecole, decision })} />
          ))}
          {liste.data.total > liste.data.ecoles.length ? (
            <p className="faint small">
              Les {liste.data.ecoles.length} premiers sur {liste.data.total} sont affichés.
            </p>
          ) : null}
        </div>
      )}

      {enCours ? (
        <FenetreDeDecision
          ecole={enCours.ecole}
          decision={enCours.decision}
          onFermer={() => setEnCours(null)}
          onTranchee={(phrase) => {
            setDernier(phrase)
            setEnCours(null)
            liste.reload()
          }}
        />
      ) : null}
    </div>
  )
}

function CarteEcole({
  ecole,
  onDecider,
}: {
  ecole: EcoleAVerifier
  onDecider: (decision: 'VERIFIED' | 'REJECTED') => void
}) {
  // « École privée », « Lycée privé » : l'adjectif s'accorde avec le type.
  const e = FEMININS.has(ecole.type) ? 'e' : ''
  const statut = ecole.statut === 'PUBLIC' ? (e ? 'publique' : 'public') : ecole.statut === 'PRIVATE' ? `privé${e}` : null
  const genre = [institutionTypeLabel(ecole.type || 'OTHER'), statut].filter(Boolean).join(' ')
  return (
    <section className="card stack stack--tight" aria-label={ecole.nom}>
      <div className="dossier__tete">
        <div className="rowitem__body">
          {/* La fiche (25/12) : ses documents, à lire avant de vérifier. */}
          <Link className="dossier__nom" to={`/ecoles/${ecole.id}`}>
            {ecole.nom}
          </Link>
          <span className="rowitem__sub">
            {genre} · {ecole.ville}
          </span>
        </div>
        <span className="faint small">Inscrit le {formatDate(ecole.creeLe)}</span>
      </div>

      {/* De quoi vérifier : qui appeler, où, et ce qui est déjà saisi. */}
      <dl className="equipe__fiche">
        <div>
          <dt>Responsable</dt>
          <dd>{ecole.responsable ?? 'Non renseigné'}</dd>
        </div>
        <div>
          <dt>Téléphone</dt>
          <dd>{ecole.telephone ? <a href={`tel:${ecole.telephone}`}>{ecole.telephone}</a> : 'Non renseigné'}</dd>
        </div>
        <div>
          <dt>Adresse</dt>
          <dd>{ecole.adresse ?? 'Non renseignée'}</dd>
        </div>
        {ecole.courriel ? (
          <div>
            <dt>Courriel</dt>
            <dd>
              <a href={`mailto:${ecole.courriel}`}>{ecole.courriel}</a>
            </dd>
          </div>
        ) : null}
        {ecole.site ? (
          <div>
            <dt>Site</dt>
            <dd>{ecole.site}</dd>
          </div>
        ) : null}
        <div>
          <dt>Déjà saisi</dt>
          <dd>
            {pluriel(ecole.classes, 'classe', 'classes')} · {pluriel(ecole.eleves, 'élève', 'élèves')}
          </dd>
        </div>
      </dl>

      {ecole.etat === 'VERIFIED' ? (
        <div className="row-actions">
          <Chip tone="ok">Vérifié</Chip>
          <Button variant="ghost" onClick={() => onDecider('REJECTED')}>
            Retirer la vérification
          </Button>
        </div>
      ) : (
        <div className="row-actions">
          <Button onClick={() => onDecider('VERIFIED')}>Vérifier l’établissement</Button>
          {ecole.etat === 'PENDING' ? (
            <Button variant="ghost" onClick={() => onDecider('REJECTED')}>
              Refuser
            </Button>
          ) : null}
        </div>
      )}
    </section>
  )
}

export function FenetreDeDecision({
  ecole,
  decision,
  onFermer,
  onTranchee,
}: {
  ecole: EcoleAVerifier
  decision: 'VERIFIED' | 'REJECTED'
  onFermer: () => void
  onTranchee: (phrase: string) => void
}) {
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const verifier = decision === 'VERIFIED'
  // Refuser un établissement vérifié, c'est lui retirer sa vérification.
  const retrait = !verifier && ecole.etat === 'VERIFIED'

  const envoyer = async () => {
    setOccupe(true)
    setErreur(undefined)
    try {
      await equipe.deciderEcole(ecole.id, { decision, motif: motif.trim() })
      onTranchee(
        verifier
          ? `L’établissement ${ecole.nom} est vérifié. Son responsable est prévenu.`
          : retrait
            ? `L’établissement ${ecole.nom} n’est plus vérifié. Son responsable est prévenu, avec votre motif.`
            : `L’établissement ${ecole.nom} est refusé. Son responsable est prévenu, avec votre motif.`,
      )
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La décision n’a pas pu être enregistrée. Réessayez.')
      setOccupe(false)
    }
  }

  return (
    <Dialogue
      titre={verifier ? `Vérifier ${ecole.nom}` : retrait ? `Retirer la vérification de ${ecole.nom}` : `Refuser ${ecole.nom}`}
      onFermer={onFermer}
    >
      <Field
        label={
          verifier
            ? 'Comment l’avez-vous vérifié ?'
            : retrait
              ? 'Pourquoi la vérification est-elle retirée ?'
              : 'Pourquoi est-il refusé ?'
        }
        hint={
          verifier
            ? `Note de l’équipe : l’établissement ne la lit pas. ${MOTIF_MIN} caractères au moins.`
            : `Le responsable lira ce motif. ${MOTIF_MIN} caractères au moins.`
        }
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
        <Button onClick={() => void envoyer()} disabled={occupe || motif.trim().length < MOTIF_MIN}>
          {occupe
            ? 'Enregistrement…'
            : verifier
              ? 'Vérifier et prévenir le responsable'
              : retrait
                ? 'Retirer et prévenir le responsable'
                : 'Refuser et prévenir le responsable'}
        </Button>
        <Button variant="ghost" onClick={onFermer} disabled={occupe}>
          Revenir à la liste
        </Button>
      </div>
    </Dialogue>
  )
}
