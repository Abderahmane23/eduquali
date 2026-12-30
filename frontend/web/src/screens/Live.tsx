import { createContext, useContext, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { api } from '../api'
import { eleveFiche, quiz as quizApi, serveurDisponible } from '../api/server'
import { useSession } from '../app/session'
import { PRIX_SEANCE_DIRECT, prixHorsBornes } from '../lib/prix'
import { AppGate } from '../components/AppGate'
import { PageHead } from '../components/kit'
import { EnteteDirectEleve } from '../components/EnteteEleve'
import {
  AppBar,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { COMMISSION_VENTE, deLaMatiere, money, netVente } from '../lib/format'
import {
  groupByDay,
  instantDe,
  instantVers,
  jourISO,
  jourLimite,
  finDeSeance,
  labelInstant,
  loadSlots,
  longDayLabel,
  timeLabel,
  type SlotGrid,
} from '../lib/slots'
import { useAsync } from '../lib/useAsync'
import { useAttente } from '../lib/attente'
import { AideAuPaiement } from '../components/AideAuPaiement'
import { AllerA } from '../components/ActionVide'
import { ChiffreDActivite } from '../components/Activite'
import type {
  EnrolmentResult,
  LiveSession,
  MySession,
  WalletMethod,
} from '../api/types'
import { useFeteAuPassage } from '../components/Reussite'
import { MotDeChouette } from '../components/Chouette'
import { BandeauDossier } from '../components/BandeauDossier'
import { garderBrouillon, lireBrouillon } from '../lib/brouillon'
import { ChoixDuLabo, cheminDuLabo, nomDuLabo } from './CoursEnDirect'

/**
 * Une seule chouette par vue (21/12). Quand la carte « Votre prochaine
 * séance » porte déjà celle qui écoute, la grille en dessous n'en montre pas
 * d'autre : ni dans son état vide, ni à la confirmation d'un paiement.
 * L'accueil, qui a les siennes, pose `dejaLa` autour de ses cartes.
 *
 * Sur la grille, plusieurs cartes peuvent confirmer une place dans la même
 * visite : la dernière confirmée porte la chouette (`tenue`), les autres
 * gardent leur bandeau, et l'état vide lui cède la place.
 */
interface ChouetteDeLaVue {
  /** Une autre chouette occupe déjà la vue. */
  dejaLa: boolean
  /** Sur la grille : la séance dont la confirmation porte la chouette. */
  tenue?: string | null
  annoncer?: (seanceId: string) => void
}
export const ChouetteDejaLa = createContext<ChouetteDeLaVue>({ dejaLa: false })

/**
 * La séance qui arrive. Elle compte la demi-heure après la fin, comme la
 * fenêtre du serveur : une séance en cours est encore la prochaine.
 */
function prochaineSeance(
  seances: MySession[],
  maintenant: number,
): MySession | undefined {
  return seances
    .filter(
      (s) =>
        new Date(s.startsAt).getTime()
          + s.durationMinutes * 60_000
          + 30 * 60_000
        >= maintenant,
    )
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    )[0]
}

/**
 * La salle s'annonce : place payée, séance ni finie ni annulée, dans la
 * fenêtre du serveur (quinze minutes avant, trente après la fin).
 */
function salleAnnoncee(seance: MySession, maintenant: number): boolean {
  const debut = new Date(seance.startsAt).getTime()
  const fin = debut + seance.durationMinutes * 60_000
  return (
    seance.enrolmentStatus === 'CONFIRMED'
    && (seance.status === 'LIVE' || seance.status === 'PLANNED')
    && maintenant >= debut - 15 * 60_000
    && maintenant <= fin + 30 * 60_000
  )
}

/**
 * La grille des cours en direct.
 *
 * **Publique.** On consulte un emploi du temps avant d'ouvrir un compte, comme
 * on consulte le programme d'un cours vidéo. Payer vient après avoir vu qu'il y
 * a un cours de maths le mardi à 18 h.
 *
 * Elle se lit **par journée** et non comme une liste de dates : « jeudi, deux
 * cours » se comprend d'un coup d'œil, une suite d'horodatages non.
 */
export function LiveGrid() {
  const { session } = useSession()
  const [grille, setGrille] = useState<SlotGrid>()
  // La dernière place confirmée dans cette visite : elle seule porte la chouette.
  const [confirmee, setConfirmee] = useState<string | null>(null)

  // Les séances réservées se lisent ici et non dans `MesSeances` (21/12) : la
  // grille doit savoir si la chouette qui écoute est déjà à l'écran.
  const mien = useAsync(
    () => (session ? api.mySessions() : Promise.resolve([])),
    [session?.userId],
  )

  /*
   * --- Plus de sélecteur de matière (14/12) -----------------------------
   *
   * La page portait un menu « Toutes les matières ». Pour un professeur il
   * posait une question dont la réponse est déjà connue : ses matières sont
   * déclarées dans son profil, et c'est précisément ce qui l'intéresse ici.
   * Il devait donc rechoisir, à chaque visite, ce que le produit savait.
   *
   * La grille se filtre maintenant d'elle-même sur les matières du
   * professeur connecté. Un élève ou un visiteur voit tout : lui n'a pas
   * déclaré de matière, et on consulte un emploi du temps avant de savoir
   * ce qu'on y cherche.
   *
   * Le filtre se fait ici et non par un paramètre de requête : la route
   * n'accepte qu'UNE matière, et un professeur en enseigne souvent deux.
   */
  const fiche = useAsync(
    () =>
      session?.teacherId
        ? api.teacher(session.teacherId)
        : Promise.resolve(null),
    [session?.teacherId],
  )
  /*
   * La classe de l'élève (17/12) : la grille s'ouvre sur ses cours, et un
   * geste montre toutes les classes. Sans classe enregistrée, tout s'affiche.
   */
  const [toutesLesClasses, setToutesLesClasses] = useState(false)
  const maClasse = useAsync(
    () =>
      session?.studentId && serveurDisponible
        ? eleveFiche.lire().catch(() => ({ levelId: null }))
        : Promise.resolve({ levelId: null as string | null }),
    [session?.studentId],
  )
  const niveauFiltre = toutesLesClasses ? undefined : (maClasse.data?.levelId ?? undefined)
  const seances = useAsync(
    () =>
      maClasse.loading
        ? Promise.resolve([])
        : api.liveSessions(niveauFiltre ? { levelId: niveauFiltre } : {}),
    [niveauFiltre, maClasse.loading],
  )

  const sesMatieres = new Set((fiche.data?.subjects ?? []).map((m) => m.id))

  // Ce qui existe ailleurs (20/12) : quand la classe de l'élève n'a aucune
  // séance, les prochaines des autres classes s'affichent sous l'état vide.
  const ailleurs = useAsync(
    () => (niveauFiltre ? api.liveSessions({}) : Promise.resolve([] as LiveSession[])),
    [niveauFiltre],
  )

  useEffect(() => {
    loadSlots()
      .then(setGrille)
      .catch(() => setGrille(undefined))
  }, [])

  /*
   * Un professeur sans matière déclarée voit tout, lui aussi : filtrer sur un
   * ensemble vide rendrait une page blanche, et « aucune séance » se lirait
   * comme « il n'y a pas de cours » alors qu'il manque une déclaration.
   */
  const visibles =
    sesMatieres.size === 0
      ? (seances.data ?? [])
      : (seances.data ?? []).filter((s) => sesMatieres.has(s.subject.id))

  const jours = groupByDay(visibles, (s) => new Date(s.startsAt))

  const mesSeances = mien.loading
    ? []
    : (mien.data ?? []).filter((s) => s.enrolmentStatus !== 'CANCELLED')
  const maintenant = Date.now()
  const prochaine = prochaineSeance(mesSeances, maintenant)
  const salleOuverte = prochaine != null && salleAnnoncee(prochaine, maintenant)
  const ailleursCompte = (ailleurs.data ?? []).length

  return (
    <ChouetteDejaLa.Provider
      value={{ dejaLa: salleOuverte, tenue: confirmee, annoncer: setConfirmee }}
    >
      <div className="screen stack stack--loose">
        {/*
          Le bandeau de la charte, et non une barre de navigation.

          `AppBar` porte un titre et un bouton retour. Sur un ecran de
          detail elle sert ; sur un onglet de premier rang il n'y a pas de
          retour a proposer, et l'onglet est deja surligne dans la barre du
          haut. Elle ne faisait donc que repeter le nom de la page, en
          remplacant le bandeau que la charte donne a chaque ecran.
        */}
        {session?.role === 'STUDENT' ? (
          <EnteteDirectEleve />
        ) : (
          <PageHead title="Cours en direct" />
        )}

        {/* Ses propres séances d'abord : quelqu'un qui a déjà payé vient
            pour retrouver son cours, pas pour en chercher un autre. */}
        <MesSeances grille={grille} seances={mesSeances} prochaine={prochaine} />


        {/*
          Ce que la grille montre, dit en une ligne : un filtre qu'on ne voit
          pas doit se nommer, sinon un professeur de maths croit qu'il n'y a
          pas de cours de français sur la plateforme.
        */}
        {maClasse.data?.levelId ? (
          <div className="row row--between">
            <p className="muted small">
              {toutesLesClasses
                ? 'Les cours de toutes les classes.'
                : 'Les cours de votre classe.'}
            </p>
            <Button variant="quiet" onClick={() => setToutesLesClasses((v) => !v)}>
              {toutesLesClasses ? 'Revenir à ma classe' : 'Voir toutes les classes'}
            </Button>
          </div>
        ) : null}

        {sesMatieres.size > 0 ? (
          <p className="muted small">
            Les séances de vos matières :{' '}
            {(fiche.data?.subjects ?? []).map((m) => m.name).join(', ')}.
          </p>
        ) : null}

        {seances.loading ? (
          <Skeleton height={96} count={3} />
        ) : seances.error ? (
          <Banner tone="ko" onReessayer={seances.reload}>{seances.error}</Banner>
        ) : jours.length === 0 && niveauFiltre ? (
          <>
            {/* La classe de l'élève n'a rien (21/12) : la chouette cherche, et
                dit combien de séances existent ailleurs. « Programmées » et
                non « ouvertes » : le compte inclut les séances complètes. Sans
                chouette quand celle de la prochaine séance est déjà là. */}
            <EmptyState
              // Pendant la lecture des autres classes, elle cherche déjà :
              // c'est le cas courant, et la pose ne change pas en route.
              chouette={
                salleOuverte || confirmee
                  ? undefined
                  : ailleurs.loading || ailleursCompte > 0
                    ? 'cherche'
                    : 'dort'
              }
              title="Aucune séance pour votre classe pour l’instant"
              description={
                ailleursCompte > 1
                  ? `${ailleursCompte} séances sont programmées dans les autres classes.`
                  : ailleursCompte === 1
                    ? 'Une séance est programmée dans une autre classe.'
                    : undefined
              }
              action={
                <Button variant="ghost" onClick={() => setToutesLesClasses(true)}>
                  Voir toutes les classes
                </Button>
              }
            />
            {ailleursCompte > 0 ? (
              <section className="stack stack--tight">
                <h2 className="section-title">Dans les autres classes</h2>
                <div className="stack grid-cards">
                  {(ailleurs.data ?? []).slice(0, 3).map((seance) => (
                    <SessionCard key={seance.id} seance={seance} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : jours.length === 0 ? (
          <EmptyState
            chouette={session?.role === 'STUDENT' && !salleOuverte ? 'dort' : undefined}
            title="Aucune séance programmée"
            description="Les séances en direct s’affichent ici dès qu’elles sont ouvertes."
            action={
              <div className="stack stack--tight">
                <ChiffreDActivite quoi="seancesCetteSemaine" />
                <Link className="btn btn--ghost" to="/cours">
                  Voir les cours vidéo
                </Link>
              </div>
            }
          />
        ) : (
          jours.map(({ day, items }) => (
            <section key={day.toISOString()} className="stack stack--tight">
              <h2 className="section-title">
                {grille ? longDayLabel(day, grille.weekdayLabels) : ''}
              </h2>
              <div className="stack grid-cards">
                {items.map((seance) => (
                  <SessionCard key={seance.id} seance={seance} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </ChouetteDejaLa.Provider>
  )
}

/**
 * Les séances que la famille a réservées.
 *
 * --- Pourquoi cette section n'est pas un écran à part --------------------
 *
 * Elle répond à la question qu'on se pose en arrivant sur « Cours en direct »
 * quand on en suit déjà un : *où est mon cours ?* Un onglet de plus demanderait
 * de savoir qu'il existe.
 *
 * Elle porte trois états, et chacun existe pour une raison précise :
 *
 *   * **à venir, payée** — le bouton d'entrée, quinze minutes avant ;
 *   * **à venir, non payée** — la réservation expire au bout de vingt minutes, et
 *     quelqu'un qui croit avoir payé se présenterait devant une porte fermée ;
 *   * **passée** — la rediffusion. Une coupure de courant est la première raison
 *     de rater un cours ici, et elle ne doit pas coûter la séance.
 *
 * Rien ne s'affiche pour un visiteur ni pour un professeur : la liste est vide, et
 * un titre au-dessus d'un vide se lit comme une panne.
 */
function MesSeances({
  grille,
  seances,
  prochaine,
}: {
  grille?: SlotGrid
  /** Lues par `LiveGrid`, annulées exclues : vide sans compte ou en lecture. */
  seances: MySession[]
  prochaine?: MySession
}) {
  if (seances.length === 0) return null

  /*
   * --- La prochaine, et elle seule (14/12) ------------------------------
   *
   * Ce bloc s'appelait « Mes séances » et rangeait TOUTES les séances
   * réservées en grille, passées comprises, au-dessus de l'emploi du temps.
   * Le titre ne disait rien — lesquelles, pour quoi faire ? — et la grille
   * poussait la page qu'on était venu lire.
   *
   * Ce qu'on vient chercher ici tient en une carte : la séance qui arrive, et
   * son bouton pour entrer. Les autres ont leur page, où elles sont empilées
   * par date — à venir, puis passées.
   *
   * « Qui arrive » compte la demi-heure après la fin, comme la fenêtre du
   * serveur : une séance en cours est encore la prochaine, pas une passée.
   * Le calcul est dans `prochaineSeance`, que `LiveGrid` appelle.
   */
  return (
    <section className="stack stack--tight">
      <div className="row row--between">
        <h2 className="section-title">
          {prochaine ? 'Votre prochaine séance' : 'Vos séances'}
        </h2>
        {/* Cette grille sert à réserver ; `/seances` sert à relire ce qu'on a
            payé. Le lien dit laquelle est laquelle, et combien il y en a. */}
        <Link className="card-link" to="/seances">
          {seances.length > 1
            ? `Les ${seances.length} séances`
            : 'Toutes mes séances'}
        </Link>
      </div>
      {prochaine ? (
        <MaSeanceCard seance={prochaine} grille={grille} />
      ) : (
        <p className="muted small">
          Aucune séance à venir. Celles que vous avez suivies sont dans « Toutes
          mes séances ».
        </p>
      )}
    </section>
  )
}

function MaSeanceCard({
  seance,
  grille,
}: {
  seance: MySession
  grille?: SlotGrid
}) {
  const debut = new Date(seance.startsAt)
  const fin = debut.getTime() + seance.durationMinutes * 60_000
  const maintenant = Date.now()

  // La même fenêtre que celle du serveur : il refusera un jeton en dehors, et
  // montrer un bouton qui échoue vaut moins que ne pas le montrer.
  const ouvrable =
    maintenant >= debut.getTime() - 15 * 60_000 && maintenant <= fin + 30 * 60_000
  const passee = maintenant > fin + 30 * 60_000
  const payee = seance.enrolmentStatus === 'CONFIRMED'

  const deMatiere = deLaMatiere(seance.subject?.name)

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{seance.subject?.name ?? seance.title ?? 'Cours'}</strong>
          {seance.childName ? (
            <Chip>{seance.childName}</Chip>
          ) : null}
        </div>

        <div className="muted small">
          {grille ? longDayLabel(debut, grille.weekdayLabels) : ''}
          {' · '}
          {/*
            `timeLabel`, comme la grille juste en dessous.

            Deux defauts dans une seule expression : `toLocaleTimeString`
            lit l'heure du navigateur — la Guinee est a UTC toute l'annee et
            le reste du site lit en UTC — et il ecrit « 17:00 » la ou le
            francais ecrit « 17 h 00 ». La meme carte portait donc
            « samedi 17 octobre · 17:00 » sous une grille qui annonce
            « 18 h - 19 h 30 ».
          */}
          {timeLabel(debut)}
          {seance.level ? ` · ${seance.level.name}` : ''}
        </div>

        {!payee ? (
          <Banner tone="attente">
            Place réservée, paiement non confirmé. Elle sera relâchée si le
            paiement n’aboutit pas.
          </Banner>
        ) : null}

        {seance.status === 'CANCELLED' ? (
          <Banner tone="attente">Cette séance a été annulée.</Banner>
        ) : salleAnnoncee(seance, maintenant) ? (
          // La chouette qui écoute porte le seul chemin vers la salle (21/12) :
          // c'était un lien de texte, sous une carte qui ne disait pas que le
          // cours avait commencé.
          <MotDeChouette
            pose="ecoute"
            action={
              <Link className="btn btn--primary" to={`/direct/${seance.sessionId}/salle`}>
                {seance.status === 'LIVE' ? 'Rejoindre maintenant' : 'Entrer dans la salle'}
              </Link>
            }
          >
            {seance.status === 'LIVE'
              ? `Votre séance${deMatiere} a commencé.`
              : `La salle de votre séance${deMatiere} est ouverte.`}
          </MotDeChouette>
        ) : payee && ouvrable ? (
          // Séance terminée, salle encore ouverte une demi-heure : le lien seul.
          <Link className="card-link" to={`/direct/${seance.sessionId}/salle`}>
            Entrer dans la salle
          </Link>
        ) : null}

        {/* La preuve de présence, avant la rediffusion.
            C'est ce qu'une famille vient chercher après coup — « y était-il,
            et combien de temps ? ». L'écran existe depuis le 17/10 et rien
            n'y menait : la rediffusion était le seul lien d'une séance
            passée, et elle répond à une autre question. */}
        {passee && payee ? (
          <Link className="card-link" to={`/seances/${seance.sessionId}`}>
            Voir la présence
          </Link>
        ) : null}

        {/* La rediffusion : proposée dès que la séance est passée, même si le
            transfert n'est pas fini — c'est l'écran de rediffusion qui sait
            dire « dans quelques minutes », et il le dit mieux qu'une absence de
            lien. */}
        {passee && payee ? (
          seance.replay === 'FAILED' ? (
            <p className="faint micro">
              L’enregistrement de cette séance n’a pas abouti.
            </p>
          ) : (
            <Link
              className="card-link"
              to={`/direct/${seance.sessionId}/rediffusion`}
            >
              {seance.replay === 'READY'
                ? 'Voir l’enregistrement'
                : 'Enregistrement en préparation'}
            </Link>
          )
        ) : null}

        {/* L'exercice de labo joint par le professeur (28/12). */}
        {seance.labo && nomDuLabo(seance.labo) ? (
          <Link className="card-link" to={cheminDuLabo(seance.labo)}>
            Exercice de labo : {nomDuLabo(seance.labo)}
          </Link>
        ) : null}
      </div>
    </Card>
  )
}

/**
 * Les créneaux possibles, affichés une fois.
 *
 * Ils sont les mêmes chaque semaine : les montrer en tête permet de retenir
 * l'horaire plutôt que de le relire sur chaque carte.
 */
function SessionCard({ seance }: { seance: LiveSession }) {
  const { session } = useSession()
  const [ouvert, setOuvert] = useState(false)

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{seance.title || seance.subject.name}</strong>
          <Chip tone="violette">{money(seance.price)}</Chip>
        </div>

        {/* Une ligne de détails (27/12, le modèle) : la matière, la classe,
            l'heure, la durée, le professeur. */}
        <span className="muted small">
          {[seance.subject.name, seance.level.name, `${timeLabel(new Date(seance.startsAt))} · ${seance.durationMinutes} min`, seance.teacherName]
            .filter(Boolean)
            .join(' · ')}
        </span>

        {/* Plus de limite de places (28/12) : les inscrits, et le bouton. */}
        {ouvert && session?.studentId != null ? (
          <EnrolForm seance={seance} />
        ) : (
          <div className="row row--between small" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <span className="muted">
              {seance.inscrits > 0 ? `${seance.inscrits} inscrit${seance.inscrits > 1 ? 's' : ''}` : 'Soyez le premier inscrit'}
            </span>
            {session?.studentId == null ? (
              <AppGate action="réserver une place" />
            ) : (
              <Button onClick={() => setOuvert(true)}>Réserver</Button>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

/**
 * Les prochaines séances d'un professeur, sur sa page publique (28/12).
 *
 * C'est la cible du lien qu'il partage après avoir publié : sans cette
 * section, sa page ne montrait aucune séance, et le lien ne menait à rien
 * de réservable.
 */
export function SeancesDuProfesseur({ teacherId }: { teacherId: string }) {
  const seances = useAsync(() => api.liveSessions({ days: 28 }), [])
  const [grille, setGrille] = useState<SlotGrid>()
  useEffect(() => {
    loadSlots().then(setGrille).catch(() => setGrille(undefined))
  }, [])

  const siennes = (seances.data ?? []).filter(
    (s) => s.teacherId === teacherId && s.status === 'PLANNED',
  )
  const jours = groupByDay(siennes, (s) => new Date(s.startsAt))

  return (
    <section id="seances" className="stack stack--tight">
      <h2 className="section-title">Ses prochaines séances</h2>
      {seances.loading ? <Skeleton height={96} /> : null}
      {seances.data && siennes.length === 0 ? (
        <p className="muted small">Aucune séance programmée pour le moment.</p>
      ) : null}
      {jours.map(({ day, items }) => (
        <div key={day.toISOString()} className="stack stack--tight">
          <span className="muted small">
            {grille ? longDayLabel(day, grille.weekdayLabels) : ''}
          </span>
          {items.map((seance) => (
            <SessionCard key={seance.id} seance={seance} />
          ))}
        </div>
      ))}
    </section>
  )
}

/**
 * Réserver et payer.
 *
 * Même parcours que l'achat d'un cours vidéo : on choisit son portefeuille, on
 * confirme sur son téléphone. Inventer un second parcours de paiement pour le
 * même geste obligerait à l'apprendre deux fois.
 */
/** Réutilisé par « Payer ma place » sur l'accueil de l'élève (17/12). */
export function EnrolForm({ seance }: { seance: Pick<LiveSession, 'id' | 'price'> }) {
  const [payerPhone, setPayerPhone] = useState('')
  const [resultat, setResultat] = useState<EnrolmentResult>()
  const [erreur, setErreur] = useState<string>()
  const [envoi, setEnvoi] = useState(false)
  const [methode, setMethode] = useState<WalletMethod>()
  // Une seule chouette par vue : celle de la prochaine séance passe devant,
  // et sur la grille seule la dernière place confirmée la porte.
  const vue = useContext(ChouetteDejaLa)
  // « Voir mes séances » ne se propose pas sur la page des séances elle-même.
  const { pathname } = useLocation()
  const versMesSeances = (classe: string) =>
    pathname === '/seances' ? null : (
      <Link className={classe} to="/seances">
        Voir mes séances
      </Link>
    )

  /*
   * Le suivi du paiement (19/12). Avant, l'écran restait sur « Validez sur
   * votre téléphone » quoi qu'il arrive : un paiement échoué ne se voyait
   * pas, et il n'y avait pas de quoi réessayer.
   */
  const { etat: suivi, epuise } = useAttente(
    resultat?.payment === 'awaiting_confirmation' ? resultat.purchaseId : undefined,
    (id) => api.purchaseState(id),
    (frais) => frais.status !== 'PENDING',
  )
  const recommencer = () => {
    setResultat(undefined)
    setErreur(undefined)
  }

  // La fête quand le paiement arrive sous nos yeux (20/12) : pas à la
  // réouverture d'une page déjà payée.
  useFeteAuPassage(suivi?.status === 'PAID')
  const placeConfirmee = Boolean(resultat?.comprise) || suivi?.status === 'PAID'
  const { annoncer } = vue
  useEffect(() => {
    if (placeConfirmee) annoncer?.(seance.id)
  }, [placeConfirmee, annoncer, seance.id])
  const chouetteDejaLa =
    vue.dejaLa || (annoncer !== undefined && vue.tenue !== seance.id)

  /*
   * « Pour qui ? » est parti le 30/10.
   *
   * Un compte famille pouvait reserver deux places sur la meme seance, une
   * par enfant, et il fallait dire laquelle. L'eleve a son propre compte :
   * il reserve pour lui, et l'index unique `(session_id, student_id)` n'en
   * autorise qu'une.
   */
  const reserver = async (choisie: WalletMethod) => {
    setEnvoi(true)
    setErreur(undefined)
    setMethode(choisie)
    try {
      const r = await api.enrolInSession(seance.id, {
        method: choisie,
        payerPhone: payerPhone.trim() === '' ? undefined : payerPhone.trim(),
      })
      setResultat(r)
      if (r.payment === 'redirect' && r.redirectUrl) {
        window.location.assign(r.redirectUrl)
      }
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'La réservation n’a pas abouti.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  // La place comprise dans l'abonnement de l'école (19/12) : rien à payer.
  if (resultat?.comprise) {
    const phrase =
      'Place réservée. Elle est comprise dans l’abonnement de votre école : rien à payer.'
    return chouetteDejaLa ? (
      <div className="stack stack--tight">
        <Banner tone="violette">{phrase}</Banner>
        {versMesSeances('btn btn--ghost')}
      </div>
    ) : (
      <MotDeChouette pose="bravo" action={versMesSeances('btn btn--primary')}>
        {phrase}
      </MotDeChouette>
    )
  }

  if (resultat) {
    const bandeauTest = resultat.sandbox ? (
      <Banner tone="attente">
        Paiement de test : aucun argent n’est prélevé ni reçu.
      </Banner>
    ) : null

    if (suivi?.status === 'PAID') {
      return (
        <div className="stack stack--tight">
          {bandeauTest}
          {chouetteDejaLa ? (
            <>
              <Banner tone="violette">
                Paiement confirmé. Votre place est réservée.
              </Banner>
              {versMesSeances('btn btn--ghost')}
            </>
          ) : (
            <MotDeChouette pose="bravo" action={versMesSeances('btn btn--primary')}>
              Paiement confirmé. Votre place est réservée.
            </MotDeChouette>
          )}
        </div>
      )
    }

    if (suivi && suivi.status !== 'PENDING') {
      return (
        <div className="stack stack--tight">
          {bandeauTest}
          <Banner tone="attente">
            Le paiement n’a pas abouti. Rien n’a été débité.
          </Banner>
          <Button variant="ghost" block onClick={recommencer}>
            Réessayer
          </Button>
          <AideAuPaiement />
        </div>
      )
    }

    return (
      <div className="stack stack--tight">
        {bandeauTest}

        {resultat.payment === 'awaiting_confirmation' ? (
          <>
            <Banner tone="violette">
              Validez {money(resultat.amount)} sur votre téléphone.{' '}
              {methode === 'OM' ? 'Orange Money' : 'MTN MoMo'} vous a envoyé une
              demande.
            </Banner>
            {/* Le délai de rétention est l'information qui évite de revenir
                deux heures plus tard sur une place perdue. */}
            {resultat.holdsMinutes ? (
              <p className="faint micro">
                Votre place est gardée {resultat.holdsMinutes} minutes, le temps
                du paiement. Cette page se met à jour dès la confirmation.
              </p>
            ) : null}
            {epuise ? (
              <>
                <p className="faint micro">
                  Toujours pas de confirmation. Si vous avez validé, la place
                  vous reste acquise dès qu’elle arrive ; sinon, recommencez.
                </p>
                <Button variant="ghost" block onClick={recommencer}>
                  Réessayer
                </Button>
              </>
            ) : null}
          </>
        ) : (
          <>
            <Banner tone="violette">
              {resultat.alreadyEnrolled
                ? 'Vous êtes déjà inscrit à cette séance.'
                : 'Place réservée.'}{' '}
              {resultat.paymentError ?? 'Il reste à régler ' + money(resultat.amount) + '.'}
            </Banner>
            {resultat.paymentError ? (
              <Button variant="ghost" block onClick={recommencer}>
                Réessayer
              </Button>
            ) : null}
          </>
        )}
        <AideAuPaiement />
      </div>
    )
  }

  return (
    <div className="stack stack--tight">
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}


      <Field
        label="Numéro qui paie"
        hint="Celui de votre compte par défaut."
      >
        <TextInput
          type="tel"
          inputMode="tel"
          maxLength={14}
          value={payerPhone}
          onChange={(e) => setPayerPhone(e.target.value)}
        />
      </Field>

      <div className="row" style={{ gap: 'var(--espace-2)' }}>
        <Button block disabled={envoi} onClick={() => reserver('OM')}>
          {envoi && methode === 'OM' ? 'Envoi…' : 'Orange Money'}
        </Button>
        <Button block disabled={envoi} onClick={() => reserver('MOMO')}>
          {envoi && methode === 'MOMO' ? 'Envoi…' : 'MTN MoMo'}
        </Button>
      </div>
      <p className="faint micro">
        {money(seance.price)} pour cette séance. Rien n’est débité avant votre validation.
      </p>
    </div>
  )
}

/** La saisie du formulaire, gardée sur l'appareil jusqu'à la déconnexion. */
interface BrouillonDuDirect {
  subjectId: string
  levelId: string
  title: string
  description: string
  price: string
  slotIds: string[]
  heure: string
  quizId: string | null
  labo: string
}

/**
 * Le professeur déclare un cours récurrent.
 *
 * Une fois, pas chaque semaine : il choisit sa matière, sa classe, son prix et
 * ses créneaux, et les séances sont générées pour un mois d'avance.
 */
export function LiveCourseForm() {
  const { session } = useSession()
  const navigate = useNavigate()

  /*
   * Le brouillon (28/12) : la saisie est gardée sur l'appareil jusqu'à la
   * déconnexion. Le professeur peut partir créer un quiz et revenir.
   */
  const [repris] = useState(() => lireBrouillon<BrouillonDuDirect>('direct'))
  const [reprise, setReprise] = useState(repris != null)

  const [subjectId, setSubjectId] = useState(repris?.subjectId ?? '')
  const [levelId, setLevelId] = useState(repris?.levelId ?? '')
  const [title, setTitle] = useState(repris?.title ?? '')
  const [description, setDescription] = useState(repris?.description ?? '')
  const [price, setPrice] = useState(repris?.price ?? '')
  /**
   * Les séances du cours, en écriture serveur.
   *
   * Des chaînes `'2026-11-03T18:30'` depuis le 28/10, et non plus des
   * identifiants de plage. Le nom reste `slotIds` parce que c'est le nom du
   * champ de l'API et de la colonne : le renommer ici ferait croire à deux
   * choses différentes.
   */
  const [slotIds, setSlotIds] = useState<string[]>(repris?.slotIds ?? [])
  const [jour, setJour] = useState('')
  const [heure, setHeure] = useState(repris?.heure ?? '')
  const [grille, setGrille] = useState<SlotGrid>()
  const [erreur, setErreur] = useState<string>()
  const [envoi, setEnvoi] = useState(false)

  /**
   * Le quiz attaché, ou nul (30/10). Facultatif de bout en bout.
   *
   * « while creating a direct course a teacher can attach a quizz if one is
   * available » — et le *if* est la moitié de la demande : la section ne
   * s'affiche que s'il en existe un de publié.
   */
  const [quizId, setQuizId] = useState<string | null>(repris?.quizId ?? null)
  /** L'exercice de labo joint au cours (28/12), ou vide. */
  const [labo, setLabo] = useState(repris?.labo ?? '')

  useEffect(() => {
    const vide =
      !subjectId && !levelId && !title && !description && !price
      && slotIds.length === 0 && !quizId && !labo
    garderBrouillon<BrouillonDuDirect>(
      'direct',
      vide ? null : { subjectId, levelId, title, description, price, slotIds, heure, quizId, labo },
    )
  }, [subjectId, levelId, title, description, price, slotIds, heure, quizId, labo])

  const toutEffacer = () => {
    setSubjectId('')
    setLevelId('')
    setTitle('')
    setDescription('')
    setPrice('')
    setSlotIds([])
    setJour('')
    setHeure('')
    setQuizId(null)
    setLabo('')
    setReprise(false)
  }

  const subjects = useAsync(() => api.subjects(), [])
  const levels = useAsync(() => api.levels(), [])

  /*
   * Les quiz du professeur, pour pouvoir en attacher un.
   *
   * `catch` vers une liste vide : les quiz demandent le serveur, et sans lui
   * la section disparaît au lieu d'afficher un échec. Ouvrir un cours en
   * direct ne doit pas se bloquer sur un champ facultatif.
   */
  const mesQuiz = useAsync(
    () => quizApi.miens().catch(() => ({ quizzes: [] })),
    [],
  )
  const quizPublies = (mesQuiz.data?.quizzes ?? []).filter(
    (q) => q.status === 'PUBLISHED',
  )

  useEffect(() => {
    loadSlots().then(setGrille).catch(() => setGrille(undefined))
  }, [])

  const montant = Number.parseInt(price, 10) || 0

  /** Ce qui manque, en une phrase. `null` = publiable. */
  const bloquant = (): string | null => {
    if (!subjectId) return 'Choisissez une matière.'
    if (!levelId) return 'Choisissez une classe.'
    if (!price.trim()) return 'Indiquez le prix par élève et par séance.'
    /*
     * A5 : les deux bornes, et pas seulement la basse.
     *
     * Cet écran ne posait aucun maximum. Il annonce pourtant la part du
     * professeur sous le champ, en direct : on tapait 5 000 000, l'écran
     * répondait « il vous revient 4 000 000 GNF », et le serveur refusait. Le
     * chiffre rassurait au moment où il était faux.
     */
    const hors = prixHorsBornes(montant, PRIX_SEANCE_DIRECT)
    if (hors) return hors
    if (slotIds.length === 0) return 'Ajoutez au moins une séance.'
    return null
  }

  /** Le plafond du serveur, écrit ici pour ne pas le découvrir au clic. */
  const SEANCES_MAX = 12

  /**
   * Pourquoi la séance en cours de saisie ne peut pas s'ajouter. `null` =
   * elle peut.
   *
   * Un seul contrôle de fond, et c'est celui que le serveur ne peut pas
   * rendre agréable : **une date passée**. Le serveur la refuse aussi — il
   * reste l'autorité — mais il la refuse après le clic, et un professeur qui
   * s'est trompé d'un jour aura déjà rempli tout le formulaire.
   */
  const refusDeLaSeance = (): string | null => {
    if (jour === '' || heure === '') return null

    const brut = instantDe(jour, heure)
    if (slotIds.includes(brut)) return 'Cette séance est déjà dans la liste.'

    const instant = instantVers(brut)
    if (!instant) return 'Cette date n’existe pas.'
    if (instant.getTime() <= Date.now()) {
      return 'Ce moment est déjà passé.'
    }
    return null
  }

  const refusSeance = refusDeLaSeance()

  const ajouterLaSeance = () => {
    if (jour === '' || heure === '' || refusSeance) return
    setSlotIds((actuels) => [...actuels, instantDe(jour, heure)].sort())
    // L'heure reste, la date se vide : un professeur qui pose quatre séances
    // le fait presque toujours à la même heure, et lui refaire écrire
    // « 18:30 » quatre fois est le genre de détail qui fait abandonner au
    // deuxième.
    setJour('')
  }

  const publier = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await api.createLiveCourse({
        subjectId,
        levelId,
        title: title.trim() === '' ? undefined : title.trim(),
        description:
          description.trim() === '' ? undefined : description.trim(),
        price: montant,
        slotIds,
        publish: true,
        quizId: quizId ?? undefined,
        labo: labo || undefined,
      })
      garderBrouillon('direct', null)
      // Vers la page « publié » (28/12) : son lien, et de quoi le partager.
      navigate('/direct/publie', { replace: true, state: { titre: title.trim() } })
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'Le cours n’a pas été créé.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  if (session?.teacherId == null) {
    return (
      <>
        <AppBar title="Ouvrir un cours" onBack />
        <div className="screen">
          <EmptyState
            title="Réservé aux professeurs"
            description="Cet écran sert à ouvrir une salle. Un compte professeur y donne accès."
            action={<AllerA vers="/direct">Voir les cours en direct</AllerA>}
          />
        </div>
      </>
    )
  }

  const manque = bloquant()

  return (
    <>
      {/* Le même nom que le bouton qui ouvre cet écran (30/12, revue). */}
      <AppBar title="Programmer une séance" onBack />
      <div className="screen stack stack--loose">
        <BandeauDossier pour="direct" />
        {reprise ? (
          <div className="brouillon-repris">
            <span className="small">Votre brouillon est repris.</span>
            <button type="button" className="tag" onClick={toutEffacer}>
              Tout effacer
            </button>
          </div>
        ) : null}
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {/* Pièces non vérifiées : le serveur refuse, et le chemin est le dossier. */}
        {erreur?.includes('votre dossier') ? (
          <Link className="btn btn--ghost" to="/profil/dossier">
            Ouvrir mon dossier
          </Link>
        ) : null}

        {/* Une liste qui n'a pas chargé se dit (16/12) : sur une ligne coupée,
            le formulaire montrait « Matière » et « Classe » vides, sans un
            mot, et rien ne pouvait se publier. */}
        {subjects.error || levels.error ? (
          <div className="stack stack--tight">
            <Banner tone="ko">
              Les matières et les classes n’ont pas pu se charger. Vérifiez
              votre réseau.
            </Banner>
            <Button
              variant="ghost"
              onClick={() => {
                subjects.reload()
                levels.reload()
              }}
            >
              Réessayer
            </Button>
          </div>
        ) : null}

        <Field label="Matière">
          <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choisir…</option>
            {(subjects.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Classe">
          <Select value={levelId} onChange={(e) => setLevelId(e.target.value)}>
            <option value="">Choisir…</option>
            {(levels.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Titre du cours (facultatif)"
          hint="Sans titre, l’élève lit le nom de la matière."
        >
          <TextInput
            value={title}
            maxLength={120}
            placeholder="Ex. : Les fonctions affines, de A à Z"
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>

        {/*
          B1 : la description.
            
          La colonne existait depuis le début et personne ne la remplissait :
          ni cet écran, ni celui du téléphone. Une séance se vend sur ce
          qu'on y fera, et « Mathématiques · 10e année » ne le dit pas.
        */}
        <Field label="Description du cours (facultatif)">
          <textarea
            className="field__input"
            rows={3}
            value={description}
            maxLength={2000}
            placeholder="Ex. : Trois exercices corrigés, puis les questions de la classe."
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>

        <Field
          label="Prix par élève et par séance"
          hint="Entre 40 000 et 50 000 GNF selon votre expérience et la matière."
        >
          <TextInput
            type="number"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>

        {/* La part du professeur s'affiche avant la publication. Découvrir la
            retenue au premier virement est la meilleure façon de perdre
            quelqu'un. */}
        {montant > 0 ? (
          <Card>
            <div className="stack stack--tight">
              {/*
                Le taux vient de la constante partagée, et le texte le lit.

                Cet écran annonçait « la plateforme retient 40 % » et
                multipliait par 0,6 à la main. Le serveur, lui, encaissait la
                séance au taux des cours vidéo, et le SQL des revenus
                recomptait 60/100 : trois chiffres pour un seul geste, et un
                professeur qui lisait 40 % et touchait autre chose.

                Un seul taux depuis le 08/12 — 20 % — tenu par
                `formules.json`. Le pourcentage est calculé ici plutôt que
                tapé, pour que ce texte ne puisse plus mentir si le taux
                bouge encore.
              */}
              <strong className="small">
                Sur {money(montant)} par élève, il vous revient{' '}
                {money(netVente(montant))}.
              </strong>
              <span className="muted small">
                EduQuali garde {Math.round(COMMISSION_VENTE * 100)} %
                — hébergement, visioconférence, encaissement Orange Money et
                MTN MoMo.
              </span>
              <span className="faint micro">
                Avec 10 élèves inscrits, une séance vous rapporte{' '}
                {money(netVente(montant) * 10)}.
              </span>
            </div>
          </Card>
        ) : null}

        {/*
          --- La liste fermée est partie le 28/10 -------------------------

          Six boutons, « Semaine 18 h – 19 h 30 » et les autres. Les six plages
          existent toujours dans `shared/scheduling/slots.json` et les cours
          déjà publiés continuent de les porter : elles décrivent **quand les
          familles sont libres**, le soir après les devoirs et le samedi.

          Ce qu'elles n'offraient pas, c'est d'en sortir. Un professeur qui
          voulait 16 h 30 le mardi n'avait aucun moyen de le dire, et
          « choisir dans la liste » devenait « renoncer à son heure ».

          ⚠ **Ce qui se perd, et il faut le dire** : un bouton valait une
          récurrence — « les mêmes heures chaque semaine, indéfiniment », que
          le cron regarnissait tout seul pour un mois d'avance. Une date
          écrite vaut **une** séance. Un professeur qui veut tenir chaque
          mardi jusqu'aux examens doit donc poser ses dates une par une, et
          revenir quand les douze sont passées. La récurrence à heure libre —
          « chaque mardi à 16 h 30 » — demanderait une quatrième forme de
          créneau, et personne ne l'a demandée.
        */}
        <section className="stack stack--tight">
          <h2 className="section-title">Vos séances</h2>
          <p className="muted small">
            Écrivez la date et l’heure de chaque séance. Chacune dure{' '}
            {grille?.sessionMinutes ?? 90} minutes, et vos élèves la réservent
            dès qu’elle est publiée. Chaque séance est enregistrée : vous
            pourrez la revendre en cours vidéo.
          </p>

          <div className="row" style={{ gap: 'var(--espace-2)' }}>
            <Field label="Date">
              <TextInput
                type="date"
                value={jour}
                /*
                 * Les bornes du champ viennent de la même source que le refus
                 * du serveur : `horizonDays` dans le fichier partagé. Le
                 * sélecteur du navigateur grise donc exactement ce que le
                 * serveur refuserait — un refus avant le clic, et sans
                 * message à lire.
                 */
                min={jourISO()}
                max={grille ? jourLimite(grille.horizonDays) : undefined}
                onChange={(e) => setJour(e.target.value)}
              />
            </Field>
            <Field label="Heure">
              <TextInput
                type="time"
                value={heure}
                onChange={(e) => setHeure(e.target.value)}
              />
            </Field>
          </div>

          {heure && !refusSeance ? (
            <span className="faint micro">
              De {heure.replace(':', ' h ')} à {finDeSeance(heure, grille?.sessionMinutes ?? 90)}.
            </span>
          ) : null}
          {refusSeance ? (
            <span className="faint micro">{refusSeance}</span>
          ) : null}

          <Button
            variant="ghost"
            disabled={
              jour === ''
              || heure === ''
              || refusSeance != null
              || slotIds.length >= SEANCES_MAX
            }
            onClick={ajouterLaSeance}
          >
            {slotIds.length >= SEANCES_MAX
              ? `${SEANCES_MAX} séances au plus`
              : 'Ajouter cette séance'}
          </Button>

          {slotIds.length > 0 ? (
            <div className="stack stack--tight">
              {slotIds.map((brut) => (
                <div
                  className="row"
                  key={brut}
                  style={{ justifyContent: 'space-between' }}
                >
                  <span className="small">
                    {labelInstant(brut, grille?.weekdayLabels ?? {})}
                    {' – '}
                    {finDeSeance(brut.slice(brut.indexOf('T') + 1), grille?.sessionMinutes ?? 90)}
                  </span>
                  <button
                    className="tag"
                    aria-label={`Retirer ${brut}`}
                    onClick={() =>
                      setSlotIds((actuels) => actuels.filter((x) => x !== brut))
                    }
                  >
                    Retirer
                  </button>
                </div>
              ))}
              <span className="faint micro">
                {slotIds.length} séance{slotIds.length > 1 ? 's' : ''} au
                programme.
              </span>
            </div>
          ) : null}
        </section>

        {/*
          --- Un quiz attaché au cours (30/10) -------------------------

          La section ne s'affiche QUE si le professeur a au moins un quiz
          publié — c'est le « if one is available » de la demande.

          Et ce n'est pas une économie de place : une liste vide sous un titre
          « Quiz » ferait chercher comment en ajouter un depuis cet écran,
          alors que les quiz se créent ailleurs. Mieux vaut que la section
          n'existe pas que de proposer un choix vide.

          Les brouillons n'y figurent pas. Le serveur les refuserait de toute
          façon, mais les écarter ici change ce que la personne vit : elle ne
          choisit pas quelque chose qui sera rejeté après qu'elle a cliqué sur
          « Publier ».
        */}
        {/*
          Depuis le 28/12, la section est toujours là : sans quiz publié, elle
          propose d'en créer un. Le brouillon garde la saisie pendant ce temps.
        */}
        <section className="stack stack--tight">
            <h2 className="section-title">Quiz (facultatif)</h2>
            <p className="muted small measure">
              {quizPublies.length > 0
                ? 'Vos élèves le trouveront avec la séance.'
                : 'Vous n’avez pas encore de quiz publié. Créez-en un : votre saisie vous attend ici.'}
            </p>
            {mesQuiz.loading ? <Skeleton height={44} /> : null}
            {quizPublies.map((quiz) => (
              <label className="quizpick" key={quiz.id}>
                <input
                  type="radio"
                  name="quiz-du-direct"
                  checked={quizId === quiz.id}
                  onChange={() => setQuizId(quiz.id)}
                />
                <span>
                  {quiz.title}{' '}
                  <span className="faint micro">
                    · {quiz.etapes}{' '}
                    {quiz.etapes === 1 ? 'question' : 'questions'}
                  </span>
                </span>
              </label>
            ))}
            {/* Un bouton pour n'en attacher aucun : une série de radios sans
                sortie ne se décoche pas, et le choix serait irréversible. */}
            {quizId != null ? (
              <Button variant="ghost" onClick={() => setQuizId(null)}>
                N’attacher aucun quiz
              </Button>
            ) : null}
            <Link className="btn btn--ghost" to="/quiz/nouveau">
              {quizPublies.length > 0 ? 'Créer un autre quiz' : 'Créer un quiz'}
            </Link>
        </section>

        {/* Un exercice de labo joint au cours (28/12). */}
        <section className="stack stack--tight">
          <h2 className="section-title">Exercice de labo (facultatif)</h2>
          <p className="muted small measure">
            Vos élèves l’ouvrent depuis leur séance, avant ou après le cours.
          </p>
          <ChoixDuLabo valeur={labo} onChange={setLabo} />
        </section>

        {manque ? <p className="faint micro">{manque}</p> : null}

        <Button block disabled={manque != null || envoi} onClick={publier}
          occupe={envoi}
          libelleOccupe="Publication…"
        >
          Publier vos séances
        </Button>
      </div>
    </>
  )
}
