import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { api } from '../api'
import { domicile } from '../api/server'
import { useSession } from '../app/session'
import { AppGate } from '../components/AppGate'
import { EnteteRecrutement } from '../components/EnteteRecrutement'
import { PageHead } from '../components/kit'
import {
  AppBar,
  Avatar,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Icon,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { availabilityLabel, experienceLabel, hourlyRange } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { mentionDeVerification } from '../lib/verification'
import { prixDuCours } from '../lib/format'
import { CarteVideo } from '../components/Vignette'
import { DemanderAuProfesseur } from '../components/Demander'
import { SeancesDuProfesseur } from './Live'

/**
 * Les professeurs.
 *
 * **Publique, comme sur le telephone.** On regarde avant d'ouvrir un compte,
 * et c'est ce que l'accueil promet deja : « le compte n'est reclame qu'au
 * moment de contacter quelqu'un ». Derriere une authentification, cette liste
 * demandait de s'inscrire pour savoir s'il y avait une raison de s'inscrire.
 *
 * Ce qui s'affiche est ce qu'un professeur publie de lui-meme. Le telephone et
 * le courriel n'y sont pas : ils ne circulent qu'apres mise en relation (§30),
 * et c'est RLS qui le garantit — pas cet ecran.
 *
 * La ville vient du compte quand il y en a un : un parent cherche quelqu'un
 * qui peut venir chez lui, et proposer un professeur de Kankan a une famille
 * de Conakry ne sert personne. Un visiteur, lui, choisit sa ville dans la
 * liste.
 */
export function Teachers() {
  const { session } = useSession()
  const [chosenCity, setChosenCity] = useState<string | null>(null)

  // La ville du compte sert de depart, pas de prison : on peut l'elargir.
  const city = chosenCity ?? session?.city ?? ''

  /*
   * Les cours a domicile d'abord, pour une famille.
   *
   * Un parent cherche quelqu'un qui vient a la maison : lui presenter d'abord
   * des offres a distance ou « chez l'enseignant » lui fait parcourir une liste
   * dont la moitie ne lui convient pas — et c'est la premiere liste qu'il voit
   * du produit.
   *
   * Un defaut, pas une prison : le bouton l'elargit, exactement comme la ville.
   */
  const estEleve = session?.role === 'STUDENT'
  const [domicileSeulement, setDomicileSeulement] = useState(estEleve)

  const cities = useAsync(() => api.cities(), [])
  const state = useAsync(
    () =>
      api.searchTeachers({
        city: city || undefined,
        mode: domicileSeulement ? 'AT_STUDENT' : undefined,
      }),
    [city, domicileSeulement],
  )

  const available = (state.data ?? []).filter(
    ({ profile }) => profile.availability !== 'UNAVAILABLE',
  )

  return (
    <>
      <div className="screen stack stack--loose">
        {/* Une école recrute, un élève cherche un cours : même annuaire,
            deux rubriques. */}
        {session?.role === 'INSTITUTION' ? (
          <EnteteRecrutement />
        ) : (
          <PageHead title="Professeurs" />
        )}
        <Select
          value={city}
          onChange={(e) => setChosenCity(e.target.value)}
          aria-label="Filtrer par ville"
        >
          <option value="">Toutes les villes</option>
          {(cities.data ?? []).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>

        {/* Le defaut se voit et se desactive : une liste filtree en silence fait
            croire qu'il n'y a que trois professeurs dans la ville. */}
        {estEleve ? (
          <label className="row" style={{ gap: 'var(--espace-2)' }}>
            <input
              type="checkbox"
              checked={domicileSeulement}
              onChange={(e) => setDomicileSeulement(e.target.checked)}
            />
            <span className="small">
              Seulement ceux qui se déplacent à domicile
            </span>
          </label>
        ) : null}

        {state.loading ? (
          <Skeleton height={88} count={3} />
        ) : state.error ? (
          <Banner tone="ko">{state.error}</Banner>
        ) : available.length === 0 ? (
          <EmptyState
            chouette="cherche"
            title="Aucun professeur disponible"
            description={
              city || domicileSeulement
                ? 'Aucun professeur ne correspond à ces filtres pour l’instant.'
                : 'Les professeurs s’affichent ici dès que leur fiche est publiée.'
            }
            action={
              city || domicileSeulement ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setChosenCity('')
                    setDomicileSeulement(false)
                  }}
                >
                  Voir tous les professeurs
                </Button>
              ) : (
                <Link className="btn btn--ghost" to="/cours">
                  Voir les cours vidéo
                </Link>
              )
            }
          />
        ) : (
          <div className="stack grid-cards">
            {available.map(({ profile, tarif }) => (
            // La carte entiere mene a la fiche : sur un telephone, viser un
            // lien de la taille d'un mot fait manquer la cible.
            <Link
              key={profile.id}
              to={`/professeurs/${profile.id}`}
              className="card-link"
            >
              <Card>
                <div className="row">
                  <Avatar
                    first={profile.firstName}
                    last={profile.lastName}
                    src={profile.photoUrl}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{profile.fullName}</strong>
                    <div className="muted small">
                      {profile.subjects.map((s) => s.name).join(' · ') ||
                        profile.headline}
                    </div>
                    <div
                      className="row faint micro"
                      style={{ gap: 'var(--espace-1)' }}
                    >
                      <Icon name="place" size={12} />
                      {profile.city}
                    </div>
                    {/* Le prix sur la carte (19/12) : sans lui, chaque
                        famille ouvrait chaque fiche pour savoir. */}
                    {tarif && hourlyRange(tarif.min, tarif.max) ? (
                      <div className="small">
                        <strong>{hourlyRange(tarif.min, tarif.max)}</strong>
                      </div>
                    ) : null}
                  </div>
                  {/* Ce qui a été contrôlé, et seulement cela (19/12) :
                      « Vérifié » s'affichait sur la seule pièce d'identité,
                      et le site promet « Identité et diplôme vérifiés ». */}
                  {profile.badges.identity ? (
                    <Chip tone="ok">{mentionDeVerification(profile.badges)}</Chip>
                  ) : null}
                </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

/**
 * La fiche publique d'un professeur.
 *
 * `api.teacher(id)` existait dans le contrat et aucune route ne l'appelait :
 * la liste affichait des noms sur lesquels on ne pouvait pas cliquer, ce qui
 * est le contraire d'un annuaire.
 *
 * Meme contenu que l'ecran du telephone, dans le meme ordre : qui, ce qu'il
 * enseigne, ce qui est verifie, son parcours. Le bouton « Contacter » est
 * remplace par [AppGate] et non masque.
 */
export function TeacherDetail() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const state = useAsync(() => api.teacher(id), [id])
  // Ses cours vidéo, et ceux de sa matière quand il n'en a pas (20/12).
  const catalogue = useAsync(() => api.videoCourses(), [])

  if (state.loading) {
    return (
      <>
        <AppBar title="Professeur" onBack />
        <div className="screen">
          <Skeleton height={40} count={5} />
        </div>
      </>
    )
  }

  if (state.error) {
    return (
      <>
        <AppBar title="Professeur" onBack />
        <div className="screen">
          <Banner tone="ko">{state.error}</Banner>
        </div>
      </>
    )
  }

  const profile = state.data
  if (!profile) {
    return (
      <>
        <AppBar title="Professeur" onBack />
        <EmptyState
          chouette="cherche"
          title="Profil introuvable"
          description="Ce professeur n’est plus inscrit, ou le lien est périmé."
          action={
            <Link className="btn btn--ghost" to="/professeurs">
              Voir les professeurs
            </Link>
          }
        />
      </>
    )
  }

  const verifies = [
    profile.badges.identity || profile.badges.diploma
      ? mentionDeVerification(profile.badges)
      : null,
    profile.badges.competency ? 'Certifié par un test' : null,
  ].filter((v): v is string => v != null)

  return (
    <>
      <AppBar title={profile.fullName} onBack />
      {/*
        Deux colonnes a partir de 1024 px : le parcours a gauche, l'identite et
        l'action a droite, cette derniere collee en haut. Sur un ordinateur,
        une fiche fait plusieurs ecrans de haut et le bouton « contacter »
        disparaissait en haut de page des le premier defilement.

        Sous 1024 px, `.detail` reste une pile et l'ordre du DOM s'applique :
        identite, action, puis le reste — ce qui est l'ordre voulu sur un
        telephone.
      */}
      <div className="screen detail stack stack--loose">
        <aside className="detail__aside stack">
          <Card>
            <div className="row">
              <Avatar
                first={profile.firstName}
                last={profile.lastName}
                src={profile.photoUrl}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{profile.fullName}</strong>
                <div className="muted small">{profile.headline}</div>
                <div className="row faint micro" style={{ gap: 'var(--espace-1)' }}>
                  <Icon name="place" size={12} />
                  {profile.city ?? 'Ville non précisée'}
                </div>
              </div>
            </div>

            <div
              className="row"
              style={{
                gap: 'var(--espace-2)',
                flexWrap: 'wrap',
                marginTop: 'var(--espace-3)',
              }}
            >
              <Chip>{experienceLabel(profile.yearsExperience)}</Chip>
              <Chip>{availabilityLabel(profile.availability)}</Chip>
            </div>
          </Card>

          {/* Un élève demande un cours sous l'offre elle-même (17/12) ; les
              autres comptes gardent le renvoi vers l'application. */}
          {session?.studentId ? null : <AppGate action="contacter ce professeur" />}
          {/* Demander un quiz, un cours vidéo, une séance (20/12). */}
          {session?.studentId ? (
            <DemanderAuProfesseur teacherId={profile.id} prenom={profile.firstName} />
          ) : null}
        </aside>

        <div className="detail__main stack stack--loose">
        {/* Ses séances d'abord (28/12) : c'est là que mène le lien qu'il partage. */}
        <SeancesDuProfesseur teacherId={profile.id} />
        <TutoringOffers teacherId={profile.id} peutDemander={session?.studentId != null} />

        <CoursDuProfesseur
          profil={profile}
          catalogue={catalogue.data ?? []}
        />

        {verifies.length > 0 ? (
          <section className="stack stack--tight">
            <h2 className="section-title">Vérification</h2>
            {verifies.map((label) => (
              <div className="row" key={label} style={{ gap: 'var(--espace-2)' }}>
                <Icon name="check" size={16} />
                <span className="small">{label}</span>
              </div>
            ))}
          </section>
        ) : null}

        {profile.subjects.length > 0 || profile.levels.length > 0 ? (
          <section className="stack stack--tight">
            <h2 className="section-title">Compétences</h2>
            <div className="tags">
              {profile.subjects.map((s) => (
                <span className="tag" key={s.id}>
                  {s.name}
                </span>
              ))}
            </div>
            {profile.levels.length > 0 ? (
              <p className="muted small">
                Classes : {profile.levels.map((l) => l.name).join(', ')}
              </p>
            ) : null}
          </section>
        ) : null}

        {profile.bio ? (
          <section className="stack stack--tight">
            <h2 className="section-title">Présentation</h2>
            <p className="muted small">{profile.bio}</p>
          </section>
        ) : null}

        {profile.experiences.length > 0 ? (
          <section className="stack stack--tight">
            <h2 className="section-title">Parcours</h2>
            {profile.experiences.map((xp) => (
              <Card key={xp.id}>
                <div className="row row--between">
                  <strong className="small">{xp.position}</strong>
                  {/* Une experience verifiee n'a pas le meme poids qu'une
                      ligne saisie : la distinguer est tout l'interet. */}
                  {xp.verified ? <Chip tone="ok">Vérifiée</Chip> : null}
                </div>
                <div className="muted small">
                  {xp.institutionName}
                  {xp.city ? ` · ${xp.city}` : ''}
                </div>
                <div className="faint micro">
                  {xp.startYear} – {xp.endYear ?? 'aujourd’hui'}
                </div>
              </Card>
            ))}
          </section>
        ) : null}

        {profile.certifications.length > 0 ? (
          <section className="stack stack--tight">
            <h2 className="section-title">Tests réussis</h2>
            {profile.certifications.map((cert) => (
              <div
                className="row row--between small"
                key={`${cert.subject.id}-${cert.level.id}`}
              >
                <span>
                  {cert.subject.name} — {cert.level.name}
                </span>
                <Chip tone="ok">{cert.score} %</Chip>
              </div>
            ))}
          </section>
        ) : null}
        </div>
      </div>
    </>
  )
}

/**
 * Les cours a domicile proposes par ce professeur.
 *
 * C'est la premiere chose qu'une famille vient chercher, et c'etait absent de
 * la fiche : on voyait un professeur de mathematiques sans savoir s'il se
 * deplace, ou, ni a quel tarif. Les offres actives sont publiques cote serveur
 * depuis le debut (migration 0002) — la donnee etait la, l'ecran pour la lire
 * manquait.
 *
 * Le tarif s'affiche. Le cacher obligerait a ecrire pour le demander, ce qui
 * est exactement le geste qu'on ne veut pas imposer avant d'avoir choisi.
 *
 * Rien ne s'affiche quand il n'y a aucune offre : une section vide intitulee
 * « Cours a domicile » laisse croire que le professeur refuse de se deplacer.
 */
function TutoringOffers({
  teacherId,
  peutDemander,
}: {
  teacherId: string
  peutDemander: boolean
}) {
  const state = useAsync(() => api.tutoringOffers(teacherId), [teacherId])
  const offres = state.data ?? []

  if (state.loading) return <Skeleton height={80} count={1} />
  if (offres.length === 0) return null

  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Cours à domicile</h2>
      {offres.map((offre) => (
        <Card key={offre.id}>
          <div className="stack stack--tight">
            <div className="row row--between">
              <strong className="small">{offre.subject.name}</strong>
              {hourlyRange(offre.hourlyRate, offre.hourlyRateMax) ? (
                <Chip tone="violette">
                  {hourlyRange(offre.hourlyRate, offre.hourlyRateMax)}
                </Chip>
              ) : null}
            </div>

            <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
              <Chip>{tutoringModeLabel(offre.mode)}</Chip>
              {offre.levels.length > 0 ? (
                <Chip>{offre.levels.map((l) => l.name).join(' · ')}</Chip>
              ) : null}
            </div>

            {/* Les quartiers decident si le professeur peut venir : c'est
                l'information la plus concrete de la fiche pour une famille de
                Conakry. */}
            {offre.districts.length > 0 ? (
              <div className="row small faint" style={{ gap: 'var(--espace-2)' }}>
                <Icon name="place" size={14} />
                {offre.districts.join(', ')}
              </div>
            ) : null}

            {offre.availabilityNote ? (
              <div className="row small faint" style={{ gap: 'var(--espace-2)' }}>
                <Icon name="clock" size={14} />
                {offre.availabilityNote}
              </div>
            ) : null}

            {offre.description ? (
              <p className="muted small">{offre.description}</p>
            ) : null}

            {peutDemander ? <DemanderCeCours serviceId={offre.id} /> : null}
          </div>
        </Card>
      ))}
    </section>
  )
}

/**
 * Demander ce cours (17/12) : un mot, une date si l'on veut, et rien à payer
 * maintenant. Le professeur est prévenu et accepte ou non.
 */
function DemanderCeCours({ serviceId }: { serviceId: string }) {
  const [ouvert, setOuvert] = useState(false)
  const [mot, setMot] = useState('')
  const [debut, setDebut] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [envoyee, setEnvoyee] = useState(false)

  if (envoyee) {
    return (
      <Banner tone="violette">
        Demande envoyée. Le professeur vous répond ici et dans vos notifications.
      </Banner>
    )
  }
  if (!ouvert) {
    return (
      <Button variant="ghost" onClick={() => setOuvert(true)}>
        Demander ce cours
      </Button>
    )
  }

  const envoyer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await domicile.demander({
        serviceId,
        message: mot.trim() || undefined,
        preferredStart: debut || undefined,
      })
      setEnvoyee(true)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La demande n’est pas partie. Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="stack stack--tight">
      <Field label="Un mot pour le professeur (facultatif)">
        <TextInput
          value={mot}
          maxLength={300}
          placeholder="La classe, les difficultés, les jours qui vous arrangent."
          onChange={(e) => setMot(e.target.value)}
        />
      </Field>
      <Field label="À partir du (facultatif)">
        <TextInput type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
      </Field>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button occupe={envoi} libelleOccupe="Envoi…" onClick={envoyer}>
        Envoyer ma demande
      </Button>
      <p className="faint micro">Rien à payer maintenant.</p>
    </div>
  )
}

const tutoringModeLabel = (mode: string): string =>
  ({
    AT_STUDENT: 'Se déplace chez l’élève',
    AT_TEACHER: 'Chez le professeur',
    ONLINE: 'En ligne',
  })[mode] ?? 'À convenir'

/**
 * Les cours vidéo d'un professeur, sur sa fiche (20/12).
 *
 * S'il n'en a publié aucun, la fiche le dit, et montre à la place les cours
 * les plus suivis de sa matière : de vrais cours d'autres professeurs, jamais
 * un exemple inventé. Un écran ne reste jamais vide.
 */
function CoursDuProfesseur({
  profil,
  catalogue,
}: {
  profil: { id: string; fullName: string; subjects: { id: string; name: string }[] }
  catalogue: Awaited<ReturnType<typeof api.videoCourses>>
}) {
  const siens = catalogue.filter((c) => c.teacherId === profil.id)
  const matiere = profil.subjects[0]
  const ailleurs =
    siens.length > 0 || !matiere
      ? []
      : catalogue
          .filter((c) => c.subject?.id === matiere.id && c.teacherId !== profil.id)
          .sort((a, b) => b.sales + b.views - (a.sales + a.views))
          .slice(0, 3)
  const carte = (c: (typeof catalogue)[number]) => (
    <CarteVideo
      key={c.id}
      coursId={c.id}
      titre={c.title}
      auteur={c.teacherName}
      photo={c.teacherPhotoUrl}
      sujet={c.subject?.name}
      secondes={c.totalSeconds}
      vues={c.views}
      publieLe={c.createdAt}
      actions={{ coursId: c.id, titre: c.title, teacherId: c.teacherId, prix: c.price }}
      details={[prixDuCours(c.price), c.subject?.name].filter(Boolean).join(' · ')}
      vers={`/cours/${c.id}`}
    />
  )
  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Ses cours vidéo</h2>
      {siens.length > 0 ? (
        <div className="grille-videos">{siens.map(carte)}</div>
      ) : (
        <p className="muted small">{profil.fullName} n’a pas encore publié de cours vidéo.</p>
      )}
      {ailleurs.length > 0 ? (
        <>
          <p className="muted small">En attendant, les cours de {matiere?.name} les plus suivis :</p>
          <div className="grille-videos">{ailleurs.map(carte)}</div>
        </>
      ) : null}
    </section>
  )
}
