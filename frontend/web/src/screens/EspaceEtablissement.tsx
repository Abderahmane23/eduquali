import { useState } from 'react'
import { Link } from 'react-router-dom'

import { classe as classeApi, ecole } from '../api/server'
import { PageHead, gnf } from '../components/kit'
import { Banner, Card, Chip, EmptyState, Skeleton, TextInput } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * L'espace de l'établissement, réorganisé (29/12, lot 4) : ses professeurs,
 * tous ses élèves, les vidéos de ses professeurs. Chaque liste dit ce qui la
 * remplit quand elle est vide.
 */

/* --- Ses professeurs --------------------------------------------------------- */

export function ProfesseursDeLEtablissement() {
  const lecture = useAsync(() => classeApi.professeurs(), [])
  const abo = useAsync(() => ecole.abonnement().catch(() => null), [])
  const liste = lecture.data?.teachers ?? []
  const formule = abo.data?.offres.find((f) => f.code === abo.data?.offre)
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Professeurs" />
      {formule ? (
        <p className="muted small">
          {liste.length} sur {formule.professeurs} avec l’abonnement {formule.nom}.
        </p>
      ) : null}
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Link className="btn btn--primary" to="/configuration" state={{ ouvrir: 'professeur' }}>
          Ajouter un professeur
        </Link>
        <Link className="btn btn--ghost" to="/professeurs">
          Recruter
        </Link>
      </div>
      {lecture.loading ? <Skeleton height={56} count={3} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {lecture.data && liste.length === 0 ? (
        <EmptyState
          icon="users"
          title="Aucun professeur pour l’instant"
          description="Ajoutez vos professeurs : ils enseignent dans vos classes et vous voyez leurs séances."
          action={
            <Link className="btn btn--primary" to="/configuration" state={{ ouvrir: 'professeur' }}>
              Ajouter un professeur
            </Link>
          }
        />
      ) : null}
      {liste.map((p) => (
        <Card key={p.id}>
          <div className="row row--between" style={{ gap: 'var(--espace-3)' }}>
            <div className="stack stack--tight" style={{ minWidth: 0 }}>
              <strong>{`${p.firstName} ${p.lastName}`.trim() || 'Professeur'}</strong>
              <span className="muted small">
                {[p.headline, p.phone, `depuis le ${formatDate(p.since)}`].filter(Boolean).join(' · ')}
              </span>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}

/* --- Tous ses élèves --------------------------------------------------------- */

export function ElevesDeLEtablissement() {
  const lecture = useAsync(() => ecole.eleves(), [])
  const [cherche, setCherche] = useState('')
  const tous = lecture.data?.eleves ?? []
  const filtre = cherche.trim().toLowerCase()
  const liste = filtre
    ? tous.filter((e) => `${e.nom} ${e.classe} ${e.numero ?? ''}`.toLowerCase().includes(filtre))
    : tous
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Élèves" />
      {lecture.loading ? <Skeleton height={56} count={4} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {lecture.data && tous.length === 0 ? (
        <EmptyState
          icon="users"
          title="Aucun élève pour l’instant"
          description="Vos élèves arrivent par leurs classes : créez une classe et collez-y leur liste."
          action={<Link className="btn btn--primary" to="/configuration">Ouvrir mes classes</Link>}
        />
      ) : null}
      {tous.length > 0 ? (
        <>
          <TextInput
            value={cherche}
            onChange={(e) => setCherche(e.target.value)}
            placeholder="Chercher un nom, une classe ou un numéro"
            aria-label="Chercher un élève"
          />
          <p className="muted small">
            {liste.length} élève{liste.length > 1 ? 's' : ''}
            {filtre ? ` sur ${tous.length}` : ''}
          </p>
          <div className="lignes">
            {liste.map((e) => (
              <Link key={e.id} className="ligne-eleve" to={`/presence/eleves/${e.id}`}>
                <span className="stack stack--tight" style={{ minWidth: 0 }}>
                  <strong>{e.nom}</strong>
                  <span className="muted small">{[e.classe, e.numero].filter(Boolean).join(' · ')}</span>
                </span>
                <Chip tone={e.compte ? 'ok' : 'attente'}>{e.compte ? 'Inscrit' : 'Invité'}</Chip>
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

/* --- Les vidéos de ses professeurs ------------------------------------------ */

const STATUTS_VIDEO: Record<string, string> = {
  PUBLISHED: 'En vente',
  EN_REVUE: 'En revue',
  DRAFT: 'Brouillon',
  HIDDEN: 'Masqué',
}

export function VideosDeLEtablissement() {
  const lecture = useAsync(() => ecole.videos(), [])
  const liste = lecture.data?.videos ?? []
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Vidéos" />
      {lecture.loading ? <Skeleton height={56} count={3} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {lecture.data && liste.length === 0 ? (
        <EmptyState
          icon="play"
          title="Aucune vidéo pour l’instant"
          description="Les cours vidéo de vos professeurs s’affichent ici dès qu’ils en créent."
          action={<Link className="btn btn--primary" to="/etablissement/professeurs">Voir mes professeurs</Link>}
        />
      ) : null}
      {liste.map((v) => (
        <Card key={v.id}>
          <div className="row row--between" style={{ gap: 'var(--espace-3)' }}>
            <div className="stack stack--tight" style={{ minWidth: 0 }}>
              <strong>{v.titre}</strong>
              <span className="muted small">
                {[v.professeur, v.matiere, v.prix === 0 ? 'Offert' : gnf(v.prix), formatDate(v.creeLe)].filter(Boolean).join(' · ')}
              </span>
            </div>
            <Chip tone={v.statut === 'PUBLISHED' ? 'ok' : 'attente'}>{STATUTS_VIDEO[v.statut] ?? v.statut}</Chip>
          </div>
        </Card>
      ))}
    </div>
  )
}
