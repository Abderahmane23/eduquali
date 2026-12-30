import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { AjoutRapide } from '../components/AjoutRapide'
import { useSession } from '../app/session'
import { AppGate } from '../components/AppGate'
import {
  AppBar,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Skeleton,
} from '../components/ui'
import {
  contractLabel,
  experienceLabel,
  publishedOn,
  salaryRange,
} from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { ecole } from '../api/server'
import type { JobOffer } from '../api/types'
import { RecrutementEcole } from './Recrutement'
import { AllerA } from '../components/ActionVide'
import { ChiffreDActivite } from '../components/Activite'
import { MotDeChouette } from '../components/Chouette'

/**
 * Liste des opportunites (§17).
 *
 * Par defaut, seules les offres correspondant aux matières declarees par
 * l'enseignant sont affichees : proposer des offres hors de son domaine
 * n'apporte rien et noie les offres pertinentes.
 */
/**
 * Offres d'emploi (§17).
 *
 * Un enseignant ne voit que les offres de ses matières. Pas de barre de
 * recherche ni de filtre : le profil dit déjà ce qu'il enseigne, redemander
 * la même chose à chaque visite est du travail rendu à l'utilisateur.
 *
 * Le filtrage se fait côté serveur dès que l'API réelle est branchée ; ici
 * la liste est réduite aux matières déclarées.
 */
/**
 * Les offres, selon qui les ouvre.
 *
 * Une école y lit SES offres et leurs candidats ; un professeur, celles des
 * écoles dans ses matières. Même adresse, deux écrans : jusqu'au 14/12 il n'y
 * en avait qu'un, celui du professeur, et une école y lisait les annonces de
 * ses concurrentes avec une invitation à postuler.
 */
export function Offers() {
  const { session } = useSession()
  return session?.role === 'INSTITUTION' ? (
    <RecrutementEcole />
  ) : (
    <OffresDuProfesseur />
  )
}

function OffresDuProfesseur() {
  const { session } = useSession()
  const navigate = useNavigate()

  const profile = useAsync(
    () =>
      session?.teacherId ? api.teacher(session.teacherId) : Promise.resolve(null),
    [session?.teacherId],
  )
  const offers = useAsync(() => api.jobs(), [])

  const mySubjectIds = (profile.data?.subjects ?? []).map((s) => s.id)

  // Tant que le profil ne declare aucune matière, tout afficher vaut mieux
  // qu'une liste vide qui ressemble a une panne.
  const visible =
    mySubjectIds.length > 0
      ? (offers.data ?? []).filter((offer) =>
          mySubjectIds.includes(offer.subject.id),
        )
      : (offers.data ?? [])

  const loading = offers.loading || profile.loading

  return (
    <>
      <AppBar title="Offres d’emploi" />
      <div className="screen stack">
        {loading ? (
          <Skeleton height={120} />
        ) : offers.error ? (
          <Banner tone="ko">{offers.error}</Banner>
        ) : visible.length === 0 ? (
          <EmptyState
            title="Aucune offre pour l’instant"
            description="Les établissements publient ici les postes qu’ils cherchent à pourvoir."
            action={
              <div className="stack stack--tight">
                <ChiffreDActivite quoi="ecolesQuiRecrutent" />
                {mySubjectIds.length === 0 ? (
                  <Button variant="ghost" onClick={() => navigate('/profil')}>
                    Ajouter mes matières
                  </Button>
                ) : (
                  // Un dossier vérifié se remarque des écoles (20/12).
                  <AllerA vers="/profil/dossier">Compléter mon dossier</AllerA>
                )}
              </div>
            }
          />
        ) : (
          <div className="stack grid-cards">
            {visible.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                onOpen={() => navigate(`/offres/${offer.id}`)}
              />
            ))}
          </div>
        )}
      </div>

      {/*
        Le bouton (+), demande du 07/12.

        Cet ecran est l'accueil d'une ecole (`accueilDe('INSTITUTION')`), et
        c’est donc la qu’il va. Un professeur le voit aussi — il lit la meme
        liste d’offres — et le menu lui propose ses trois creations a lui :
        `AjoutRapide` choisit sur le role, pas sur l’ecran.
      */}
      <AjoutRapide role={session?.role} />
    </>
  )
}

function OfferCard({
  offer,
  onOpen,
}: {
  offer: JobOffer
  onOpen: () => void
}) {
  return (
    <Card onClick={onOpen}>
      <div className="stack stack--tight">
        <strong>{offer.title}</strong>
        <span className="muted small">{offer.institution.name}</span>
        <div className="row small faint" style={{ gap: 'var(--espace-2)' }}>
          <Icon name="place" size={14} />
          {offer.city}
        </div>
        <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
          <Chip tone="violette">{offer.levels.map((l) => l.name).join(' · ')}</Chip>
          <Chip>{contractLabel(offer.contractType)}</Chip>
          {offer.requiresCertification ? (
            <Chip tone="ok">Certification requise</Chip>
          ) : null}
        </div>
        <span className="micro faint">{publishedOn(offer.publishedAt)}</span>
      </div>
    </Card>
  )
}

/** Detail d'une offre et candidature (§18). */
export function OfferDetail() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const navigate = useNavigate()
  const [applying, setApplying] = useState(false)
  const [applied, setApplied] = useState(false)
  const [error, setError] = useState<string>()

  const offer = useAsync(() => api.job(id), [id])

  const apply = async () => {
    if (!session?.teacherId) return
    setApplying(true)
    setError(undefined)
    try {
      await api.apply(session.teacherId, id)
      setApplied(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Votre candidature n’est pas partie. Réessayez.')
    } finally {
      setApplying(false)
    }
  }

  if (offer.loading) {
    return (
      <>
        <AppBar title="Offre" onBack />
        <div className="screen">
          <Skeleton height={40} count={5} />
        </div>
      </>
    )
  }

  if (!offer.data) {
    return (
      <>
        <AppBar title="Offre" onBack />
        <EmptyState
      chouette="cherche"
      title="Offre introuvable"
      description="Elle a peut-être été pourvue, ou retirée par l’établissement."
      action={<AllerA vers="/offres">Voir les offres</AllerA>}
    />
      </>
    )
  }

  const job = offer.data
  const salary = salaryRange(job.salaryMin, job.salaryMax, job.salaryPublished)

  return (
    <>
      <AppBar title={job.institution.name} onBack titreDansLaPage />
      <div className="screen stack stack--loose">
        <div className="stack stack--tight">
          <h1 className="page-title">{job.title}</h1>
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Chip tone="violette">{job.subject.name}</Chip>
            <Chip>{job.levels.map((l) => l.name).join(' · ')}</Chip>
            <Chip>{contractLabel(job.contractType)}</Chip>
          </div>
        </div>

        <div className="stack stack--tight">
          <Row icon="place" label={job.city} />
          <Row icon="clock" label={publishedOn(job.publishedAt)} />
          {salary ? <Row icon="briefcase" label={salary} /> : null}
          {job.minExperience > 0 ? (
            <Row icon="user" label={experienceLabel(job.minExperience)} />
          ) : null}
        </div>

        {job.description ? <p className="muted">{job.description}</p> : null}

        {error ? <Banner tone="ko">{error}</Banner> : null}

        {applied ? (
          <MotDeChouette
            pose="bravo"
            action={
              <Button variant="ghost" onClick={() => navigate('/candidatures')}>
                Voir mes candidatures
              </Button>
            }
          >
            Votre candidature est partie chez {job.institution.name}. Vous
            serez prévenu dès qu’elle est consultée.
          </MotDeChouette>
        ) : session?.teacherId ? (
          <Button block onClick={apply} occupe={applying}
        libelleOccupe="Envoi…">
            Envoyer ma candidature
          </Button>
        ) : !session ? (
          // Un visiteur : la porte lui dit d'ouvrir un compte.
          <AppGate action="postuler" />
        ) : session.role === 'INSTITUTION'
          && session.institutionId === job.institution.id ? (
          /*
           * Son offre : elle y lit ses candidats, elle n'y postule pas.
           *
           * La porte « Pour postuler, ouvre l'application » s'affichait à
           * tout compte sans fiche professeur — donc à l'école qui avait
           * publié l'offre. Un élève et une autre école ne voient plus rien
           * ici : il n'y a aucun geste à leur proposer.
           */
          <div className="stack stack--tight">
            <Button block onClick={() => navigate('/candidatures')}>
              Voir les candidatures
            </Button>
            <ClotureOffre job={job} />
          </div>
        ) : null}
      </div>
    </>
  )
}

function Row({ icon, label }: { icon: 'place' | 'clock' | 'briefcase' | 'user'; label: string }) {
  return (
    <div className="row muted small">
      <Icon name={icon} size={16} />
      <span>{label}</span>
    </div>
  )
}

/**
 * Clôturer son offre (17/12). La route existait, rien ne l'appelait : une
 * offre pourvue continuait de recevoir des candidatures. Clôturée, elle n'en
 * reçoit plus (0088) ; celles déjà reçues restent lisibles.
 */
function ClotureOffre({ job }: { job: JobOffer }) {
  const [confirmer, setConfirmer] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [close, setClose] = useState(job.status === 'CLOSED')

  if (close) {
    return <p className="faint micro">Offre clôturée : elle ne reçoit plus de candidature.</p>
  }
  if (!confirmer) {
    return (
      <Button variant="quiet" block onClick={() => setConfirmer(true)}>
        Clôturer l’offre
      </Button>
    )
  }
  const cloturer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.cloturerOffre(job.id)
      setClose(true)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }
  return (
    <div className="stack stack--tight">
      <p className="small">Plus personne ne pourra postuler. Les candidatures reçues restent.</p>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button variant="ghost" block occupe={envoi} libelleOccupe="Clôture…" onClick={cloturer}>
        Confirmer la clôture
      </Button>
      <Button variant="quiet" block onClick={() => setConfirmer(false)}>
        Garder l’offre ouverte
      </Button>
    </div>
  )
}
