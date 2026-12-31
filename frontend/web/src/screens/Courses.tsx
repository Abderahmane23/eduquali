import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { api } from '../api'
import { useSession } from '../app/session'
import { AppGate } from '../components/AppGate'
import { MotDeChouette } from '../components/Chouette'
import { PageHead, Statut } from '../components/kit'
import { VuesDuCours } from '../components/VuesDuCours'
import {
  AppBar,
  Banner,
  Button,
  Card,
  Field,
  Chip,
  EmptyState,
  Icon,
  Skeleton,
  TextInput,
} from '../components/ui'
import { dureeSecondes, money, prixDuCours } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useAttente } from '../lib/attente'
import { AideAuPaiement } from '../components/AideAuPaiement'
import { parrainage } from '../api/server'
import { Partager } from '../components/Partager'
import { cheminDuLabo, nomDuLabo } from './CoursEnDirect'
import { CarteVideo, VignetteDeCours } from '../components/Vignette'
import { AvisDuCours, noteLue } from '../components/AvisDuCours'
import { avisDesCours, coursVideo } from '../api/server'
import { derniereVisite, nouveaux, noterLaVisite } from '../lib/nouveautes'
import type {
  CourseChapterPreview,
  PurchaseRequest,
  PurchaseState,
  VideoCourse,
  WalletMethod,
} from '../api/types'

/**
 * Les cours video en vente.
 *
 * **La vitrine est publique, la lecture non**, et ce n'est pas une
 * restriction arbitraire : un cours s'achete, et le fichier video vit dans
 * l'application, ou il se garde hors ligne. Ce que le web montre est ce qu'un
 * eleve veut savoir avant de payer — le programme, chapitre par chapitre.
 *
 * C'est aussi le meilleur argument qu'ait le site : on lit la table des
 * matieres entiere, puis il faut l'application pour regarder.
 */
export function Courses() {
  const { session } = useSession()
  const eleve = session?.role === 'STUDENT'

  /*
   * Les nouveautés (19/12) : la date de la visite d'avant est lue une fois,
   * puis cette visite est retenue. Le badge garde son nombre le temps de la
   * page ; il repart de zéro à la prochaine.
   */
  const [depuis] = useState(() => derniereVisite())
  const [seulementNouveaux, setSeulementNouveaux] = useState(false)
  useEffect(() => {
    if (eleve) noterLaVisite()
  }, [eleve])

  const courses = useAsync(() => api.videoCourses({}), [])
  // La note moyenne de chaque carte (lot 7) : un appel pour tout le catalogue.
  const idsDesCours = (courses.data ?? []).map((cours) => cours.id).join(',')
  const notes = useAsync(
    () => (idsDesCours ? avisDesCours.notes(idsDesCours.split(',')).catch(() => null) : Promise.resolve(null)),
    [idsDesCours],
  )
  // Ce que l'élève a vu de chaque cours (31/12) : la barre sous la miniature.
  // Un appel pour tout le catalogue, et rien pour un visiteur.
  const avancement = useAsync(
    () => (eleve ? coursVideo.avancement().catch(() => null) : Promise.resolve(null)),
    [eleve],
  )
  const vuDuCours = new Map(
    (avancement.data?.cours ?? []).map((a) => [a.coursId, a.total > 0 ? a.vues / a.total : 0]),
  )
  const recents = nouveaux(courses.data ?? [], depuis)
  const affiches = seulementNouveaux ? recents : (courses.data ?? [])
  const rangees = parMatiere(affiches)

  return (
    <>
      <div className="screen stack stack--loose">
        <PageHead
          title={eleve ? 'Cours' : 'Cours vidéo'}
          action={
            eleve && recents.length > 0 ? (
              <button
                type="button"
                className="badge-nouveaux"
                aria-pressed={seulementNouveaux}
                onClick={() => setSeulementNouveaux((v) => !v)}
              >
                <Icon name="bell" size={18} />
                {recents.length} {recents.length > 1 ? 'nouveaux' : 'nouveau'}
              </button>
            ) : undefined
          }
        />
        {eleve ? <VuesDuCours actuelle="videos" /> : null}

        {courses.loading ? (
          <Skeleton height={120} count={3} />
        ) : courses.error ? (
          <Banner tone="ko" onReessayer={courses.reload}>{courses.error}</Banner>
        ) : affiches.length === 0 ? (
          <EmptyState
            chouette={eleve ? 'dort' : undefined}
            title="Aucun cours ici"
            description={
              seulementNouveaux
                ? 'Aucun nouveau cours depuis votre dernière visite.'
                : 'Les cours vidéo s’affichent ici dès qu’un professeur en publie.'
            }
            action={
              seulementNouveaux ? (
                <Button variant="ghost" onClick={() => setSeulementNouveaux(false)}>
                  Voir tous les cours
                </Button>
              ) : (
                <Link className="btn btn--ghost" to="/direct">
                  Voir les séances en direct
                </Link>
              )
            }
          />
        ) : (
          /*
           * Une rangée par matière (20/12), à la place du sélecteur : on voit
           * tout d'un coup d'œil, et une matière riche défile vers la
           * gauche. La carte suivante dépasse au bord : elle dit qu'il y en a
           * d'autres.
           */
          <div className="stack stack--loose">
            {rangees.map(({ matiere, cours }) => (
              <section className="rangee" key={matiere} aria-label={matiere}>
                <h2 className="section-title">
                  {matiere}
                  <span className="section-title__points"> · {cours.length} cours</span>
                </h2>
                <div className="rangee__defilement">
                  {cours.map((course) => (
                    <CarteVideo
                      key={course.id}
                      coursId={course.id}
                      titre={course.title}
                      auteur={course.teacherName}
                      photo={course.teacherPhotoUrl}
                      sujet={course.subject?.name}
                      secondes={course.totalSeconds}
                      vues={course.views}
                      publieLe={course.createdAt}
                      avancement={vuDuCours.get(course.id)}
                      actions={{
                        coursId: course.id,
                        titre: course.title,
                        teacherId: course.teacherId,
                        prix: course.price,
                        commence: (vuDuCours.get(course.id) ?? 0) > 0,
                      }}
                      details={[
                        notes.data?.notes[course.id]
                          ? `★ ${noteLue(notes.data.notes[course.id].moyenne)} (${notes.data.notes[course.id].nombre})`
                          : null,
                        prixDuCours(course.price),
                        volume(course.chapterCount, course.videoCount),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      vers={`/cours/${course.id}`}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

/** Les cours rangés par matière : l'ordre alphabétique, « Autres matières » à la fin. */
function parMatiere(cours: VideoCourse[]): { matiere: string; cours: VideoCourse[] }[] {
  const groupes = new Map<string, VideoCourse[]>()
  for (const c of cours) {
    const matiere = c.subject?.name ?? 'Autres matières'
    groupes.set(matiere, [...(groupes.get(matiere) ?? []), c])
  }
  return [...groupes.entries()]
    .map(([matiere, liste]) => ({ matiere, cours: liste }))
    .sort((a, b) =>
      a.matiere === 'Autres matières' ? 1 : b.matiere === 'Autres matières' ? -1 : a.matiere.localeCompare(b.matiere, 'fr'))
}

/**
 * Le programme d'un cours.
 *
 * Tout le sommaire, sans rien cacher : chapitres, titres des videos, durees,
 * ressources. Masquer la seconde moitie pour « donner envie » ferait douter
 * qu'il y ait une seconde moitie.
 */
export function CourseDetail() {
  const { id = '' } = useParams()
  const course = useAsync(() => api.videoCourse(id), [id])
  const programme = useAsync(() => api.courseProgramme(id), [id])
  const { session } = useSession()
  // Seul un compte connecte peut avoir achete : on evite une lecture a
  // chaque visiteur du catalogue.
  const lecture = useAsync(
    () => (session ? api.courseLecture(id) : Promise.resolve([])),
    [id, session?.userId],
  )
  const aLui = (lecture.data ?? []).length > 0
  // Le code de qui partage (19/12) : un ami inscrit par ce lien lui
  // rapporte des points.
  const parrain = useAsync(
    () => (session ? parrainage.lire().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )

  if (course.loading) {
    return (
      <>
        <AppBar title="Cours" onBack />
        <div className="screen">
          <Skeleton height={40} count={5} />
        </div>
      </>
    )
  }

  if (course.error) {
    return (
      <>
        <AppBar title="Cours" onBack />
        <div className="screen">
          <Banner tone="ko" onReessayer={course.reload}>{course.error}</Banner>
        </div>
      </>
    )
  }

  if (!course.data) {
    return (
      <>
        <AppBar title="Cours" onBack />
        <EmptyState
          chouette="cherche"
          title="Cours introuvable"
          description="Le lien est peut-être périmé, ou le cours a été retiré de la vente."
          action={
            <Link className="btn btn--ghost" to="/cours">
              Voir les cours
            </Link>
          }
        />
      </>
    )
  }

  const c = course.data
  const chapitres = programme.data ?? []

  return (
    <>
      <AppBar title={c.title} onBack titreDansLaPage />
      {/* Le programme a gauche, le prix et l'action a droite : sur un
          programme de dix chapitres, le prix doit rester sous les yeux. */}
      <div className="screen detail stack stack--loose">
        <aside className="detail__aside stack">
          <VignetteDeCours
            coursId={c.id}
            sujet={c.subject?.name}
            secondes={c.totalSeconds}
          />
          <div className="stack stack--tight">
            <h1 className="page-title">{c.title}</h1>
            <p className="muted small">Par {c.teacherName}</p>
            <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
              <Chip tone="violette">{prixDuCours(c.price)}</Chip>
              {c.subject ? <Chip>{c.subject.name}</Chip> : null}
              {c.levels.length > 0 ? (
                <Chip>{c.levels.map((l) => l.name).join(' · ')}</Chip>
              ) : null}
            </div>
          </div>

          {c.description ? (
            <p className="muted measure">{c.description}</p>
          ) : null}

          {/* Partager ce cours (19/12, revue marketing). */}
          <Partager
            lien={`https://eduquali.com/cours/${c.id}${
              parrain.data?.code ? `?ref=${parrain.data.code}` : ''
            }`}
            texte={`${c.title}, sur EduQuali :`}
          />

          {/*
            Deja achete ? On ouvre, on ne revend pas.

            La reponse vient de `courseLecture` : RLS rend une liste vide a
            qui n'a pas paye, et des chapitres a qui a paye. C'est la base
            qui tranche, pas un drapeau pose par le client — et c'est la
            seule reponse qu'on ne peut pas contourner depuis un navigateur.
          */}
          {aLui ? <Ouvrir courseId={c.id} /> : <BuyCourse course={c} />}
        </aside>

        <section className="detail__main stack stack--tight">
          {/* L'exercice de labo joint par le professeur (lot 3). */}
          {c.labo && nomDuLabo(c.labo) ? (
            <Link className="card-link" to={cheminDuLabo(c.labo)}>
              Exercice de labo : {nomDuLabo(c.labo)}
            </Link>
          ) : null}
          <h2 className="section-title">
            Programme
            <span className="faint micro" style={{ marginLeft: 'var(--espace-2)' }}>
              {volume(c.chapterCount, c.videoCount)}
            </span>
          </h2>

          {programme.loading ? (
            <Skeleton height={64} count={3} />
          ) : chapitres.length === 0 ? (
            <p className="muted small">
              Le professeur n’a pas encore publié le programme de ce cours.
            </p>
          ) : (
            chapitres.map((chapitre) => (
              <Chapitre key={chapitre.id} chapitre={chapitre} />
            ))
          )}

          {/* Les avis des élèves (lot 7). */}
          <AvisDuCours coursId={c.id} />
        </section>
      </div>
    </>
  )
}

/** Un chapitre, deplie : on lit le programme, on ne le fouille pas. */
function Chapitre({ chapitre }: { chapitre: CourseChapterPreview }) {
  return (
    <Card>
      <div className="stack stack--tight">
        <strong className="small">
          {chapitre.position + 1}. {chapitre.title}
        </strong>
        {chapitre.description ? (
          <p className="muted small">{chapitre.description}</p>
        ) : null}

        {chapitre.items.map((item) => (
          <div className="row row--between small" key={item.id}>
            <span className="row" style={{ gap: 'var(--espace-2)' }}>
              <Icon
                name={item.kind === 'VIDEO' ? 'play' : 'file'}
                size={14}
              />
              <span>{item.title}</span>
            </span>
            {item.durationSeconds ? (
              <span className="faint micro">{dureeSecondes(item.durationSeconds)}</span>
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  )
}

const volume = (chapitres: number, videos: number): string =>
  [
    `${chapitres} chapitre${chapitres > 1 ? 's' : ''}`,
    `${videos} vidéo${videos > 1 ? 's' : ''}`,
  ].join(' · ')


/**
 * Acheter un cours.
 *
 * Le parcours suit ce que Djomy fait reellement pour Orange Money et MTN MoMo :
 * l'acheteur choisit son portefeuille, confirme le numero qui paie, et **le
 * telephone sonne**. Il valide sur son propre appareil ; nous attendons la
 * confirmation. Personne ne quitte la page, et aucune coordonnee de paiement ne
 * passe par nous.
 *
 * Le numero du compte est propose par defaut mais reste modifiable : on paie
 * souvent avec le portefeuille d'un parent, d'un oncle, d'un voisin. L'imposer
 * ferait echouer la moitie des paiements.
 *
 * **Rien ici ne decide qu'un cours est paye.** L'etat vient du serveur, qui le
 * tient d'un webhook signe. Cet ecran interroge et affiche ; il ne conclut pas.
 */
/** Le cours est deja paye : une seule action, et elle ouvre. */
function Ouvrir({ courseId }: { courseId: string }) {
  const navigate = useNavigate()
  return (
    <div className="stack stack--tight">
      <Statut ton="ok" icon="check">
        Ce cours est à vous
      </Statut>
      <Button block onClick={() => navigate(`/cours/${courseId}/lecture`)}>
        Lire le cours
      </Button>
      <p className="faint micro">
        Payé une fois, revu autant de fois qu’il faut pendant votre abonnement.
      </p>
    </div>
  )
}

function BuyCourse({ course }: { course: VideoCourse }) {
  const { session } = useSession()
  const [method, setMethod] = useState<WalletMethod>()
  const [payerPhone, setPayerPhone] = useState('')
  const [demande, setDemande] = useState<PurchaseRequest>()
  const [erreur, setErreur] = useState<string>()
  const [envoi, setEnvoi] = useState(false)

  const peutAcheter = session?.studentId != null

  /** Relit l'etat tant que la demande est en attente (lib/attente). */
  const { etat, epuise } = useAttente<PurchaseState>(
    demande?.payment === 'awaiting_confirmation' ? demande.id : undefined,
    (id) => api.purchaseState(id),
    (frais) => frais.status !== 'PENDING',
  )

  const payer = async (choisi: WalletMethod) => {
    setEnvoi(true)
    setErreur(undefined)
    setMethod(choisi)
    try {
      const resultat = await api.buyCourse(course.id, {
        method: choisi,
        payerPhone: payerPhone.trim() === '' ? undefined : payerPhone.trim(),
      })
      setDemande(resultat)
      // Portail ou carte : Djomy rend une adresse, on y envoie l'acheteur.
      if (resultat.payment === 'redirect' && resultat.redirectUrl) {
        window.location.assign(resultat.redirectUrl)
      }
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas pu être enregistrée.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  // Un cours gratuit ne s'achète pas (30/12) : il s'ouvre à tout compte
  // connecté, et la fiche montre alors « Ouvrir ». Ici, il ne reste que le
  // visiteur, à qui l'on demande un compte, jamais un paiement.
  if (course.price <= 0) {
    return session ? null : <AppGate action="ouvrir ce cours gratuit" />
  }

  if (!peutAcheter) {
    return (
      <AppGate action="suivre ce cours" />
    )
  }

  // --- Apres la demande --------------------------------------------------

  if (demande) {
    const statut = etat?.status ?? demande.status

    /**
     * Un paiement de test doit se voir, y compris quand il « reussit ».
     *
     * C'est la raison d'etre de ce bandeau : en bac a sable, Djomy confirme des
     * paiements ou aucun argent ne bouge. Sans mention, une demonstration passe
     * pour une vente — et on ne cherche l'argent que des semaines plus tard.
     */
    const bandeauTest = demande.sandbox ? (
      <Banner tone="attente">
        Paiement de test : aucun argent n’est prélevé ni reçu.
      </Banner>
    ) : null

    if (statut === 'PAID') {
      return (
        <div className="stack stack--tight">
          {bandeauTest}
          {/* Le bouton manquait (21/12) : « Lire le cours » n'apparaissait
              qu'au rechargement de la page. */}
          <MotDeChouette
            pose="bravo"
            action={
              <Link className="btn btn--primary" to={`/cours/${course.id}/lecture`}>
                Lire le cours
              </Link>
            }
          >
            Paiement confirmé. Le cours est à vous : vous le revoyez autant de fois que vous voulez.
          </MotDeChouette>
        </div>
      )
    }

    if (statut === 'FAILED' || statut === 'CANCELLED') {
      return (
        <div className="stack stack--tight">
          {bandeauTest}
          <Banner tone="attente">
            Le paiement n’a pas abouti. Rien n’a été débité.
          </Banner>
          <Button
            variant="ghost"
            block
            onClick={() => setDemande(undefined)}
          >
            Réessayer
          </Button>
          <AideAuPaiement />
        </div>
      )
    }

    return (
      <div className="stack stack--tight">
        {bandeauTest}
        {demande.payment === 'awaiting_confirmation' ? (
          <>
            <Banner tone="violette">
              Validez le paiement de {money(demande.amount)} sur votre téléphone. {method === 'OM' ? 'Orange Money' : 'MTN MoMo'} vous a
              envoyé une demande de confirmation.
            </Banner>
            <p className="faint micro">
              Cette page se met à jour toute seule dès que la confirmation nous
              parvient. Vous pouvez aussi revenir plus tard : le cours
              s’ouvrira.
            </p>
            {epuise ? (
              <Button variant="ghost" block onClick={() => setDemande(undefined)}>
                Réessayer
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <Banner tone="violette">
              {demande.alreadyRequested
                ? 'Vous avez déjà demandé ce cours.'
                : 'Demande enregistrée.'}{' '}
              Il reste à régler {money(demande.amount)}.
            </Banner>
            {demande.paymentError ? (
              <p className="faint micro">{demande.paymentError}</p>
            ) : (
              <p className="faint micro">
                Le paiement n’a pas pu démarrer. Réessayez dans un instant.
              </p>
            )}
          </>
        )}
        <AideAuPaiement />
      </div>
    )
  }

  // --- Avant la demande --------------------------------------------------

  return (
    <div className="stack stack--tight">
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <Field
        label="Numéro qui paie"
        hint="Celui de votre compte par défaut. Vous pouvez en mettre un autre."
      >
        <TextInput
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={14}
          placeholder={session?.displayName ? '620 00 01 01' : ''}
          value={payerPhone}
          onChange={(e) => setPayerPhone(e.target.value)}
        />
      </Field>

      {/* Deux boutons plutot qu'une liste deroulante : il n'y a que deux
          operateurs, et un choix a deux options ne se cache pas derriere un
          menu. */}
      <div className="row" style={{ gap: 'var(--espace-2)' }}>
        <Button block disabled={envoi} onClick={() => payer('OM')}>
          {envoi && method === 'OM' ? 'Envoi…' : 'Orange Money'}
        </Button>
        <Button block disabled={envoi} onClick={() => payer('MOMO')}>
          {envoi && method === 'MOMO' ? 'Envoi…' : 'MTN MoMo'}
        </Button>
      </div>

      <p className="faint micro">
        {money(course.price)} — vous confirmerez sur votre téléphone. Rien
        n’est débité avant votre validation.
      </p>
    </div>
  )
}
