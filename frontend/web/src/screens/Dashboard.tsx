import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { demandes, parrainage, prof, quiz as quizApi, revenus, serveurDisponible, type MinutesDuProf } from '../api/server'
import { Partager } from '../components/Partager'
import { AjoutRapide } from '../components/AjoutRapide'
import { useSession } from '../app/session'
import { BigButton, Money, Quinze, StatStrip, gnfCourt } from '../components/kit'
import { CarteSecours } from '../components/AdresseDeSecours'
import { InvitationsEcole } from '../components/Invitations'
import {
  Banner,
  Button,
  Card,
  Chip,
  Dialogue,
  Icon,
  Progress,
  Skeleton,
  type IconName,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { dureeEnMots } from '../lib/format'
import { Etat, Kpi, Kpis } from '../components/Kpi'
import { longDayLabel, loadSlots, timeLabel } from '../lib/slots'
import { Demarrage } from '../components/Demarrage'
import { MotDeChouette } from '../components/Chouette'
import { useGainDepuis } from '../lib/gainDepuis'

/**
 * Le tableau de bord du professeur.
 *
 * --- Le vide que cette page remplit -------------------------------------
 *
 * Un professeur connecté était redirigé vers `/offres` — un tableau d'offres
 * d'emploi. Il n'avait aucun écran qui lui montre ses propres cours, ni de
 * lien vers sa propre salle : il devait taper `/direct/<id>/salle` de mémoire.
 *
 * --- La forme du 19/12 ----------------------------------------------------
 *
 * Demande du propriétaire : plus de « Bonjour », plus de carte « Mon espace ».
 * En haut, ce qui le concerne, chaque chiffre avec son geste : ses cours en
 * ligne et le bouton pour en ajouter un, ses élèves et leur liste en fenêtre,
 * ses séances, ses quiz, ses revenus, son dossier. Puis « Pour bien
 * commencer » et la prochaine séance.
 */
export function Dashboard() {
  const { session } = useSession()
  const navigate = useNavigate()
  const [listeOuverte, setListeOuverte] = useState(false)

  const seances = useAsync(() => prof.seances(), [])
  const argent = useAsync(() => revenus.lire(), [])
  // Ce que les élèves attendent de lui (20/12, migration 0095).
  const attentes = useAsync(() => demandes.miennes().catch(() => null), [])
  const grille = useAsync(() => loadSlots(), [])
  const cours = useAsync(() => prof.mesCoursVideo(), [])
  const eleves = useAsync(() => prof.contacts(), [])
  const quiz = useAsync(() => quizApi.miens(), [])
  // Les minutes suivies par ses élèves (27/12) : obligatoires, au premier coup d'œil.
  const minutes = useAsync(() => prof.minutes(30), [])
  const fiche = useAsync(
    () => (session?.teacherId ? api.teacher(session.teacherId) : Promise.resolve(null)),
    [session?.teacherId],
  )
  // Le lien de parrainage, pour partager son profil (19/12).
  const lien = useAsync(() => parrainage.lire().catch(() => null), [])
  const candidatures = useAsync(
    () =>
      session?.teacherId ? api.applications(session.teacherId) : Promise.resolve([]),
    [session?.teacherId],
  )

  /*
   * La chouette du tableau (21/12) : ce qui s'est vendu depuis la dernière
   * lecture sur cet appareil. Un fait, sans « Bonjour ».
   *
   * Une seule chouette par page : quand celle-ci parle, « Pour bien
   * commencer » garde son paragraphe (`sansChouette`). Les deux ne se
   * croisent d'ailleurs pas : la carte ne parle qu'avant le premier cours,
   * donc avant la première vente.
   */
  const placesEnPlus = useGainDepuis(
    `places-vendues:${session?.teacherId ?? ''}`,
    session?.teacherId ? argent.data?.seats : undefined,
  )
  const achatsEnPlus = useGainDepuis(
    `cours-achetes:${session?.teacherId ?? ''}`,
    session?.teacherId ? argent.data?.purchases : undefined,
  )

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Tableau de bord</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  const liste = seances.data?.sessions ?? []
  const maintenant = Date.now()

  /*
   * La séance qu'on peut ouvrir : la même fenêtre que celle du serveur, qui
   * refuse un jeton en dehors. Montrer un bouton qui échoue vaut moins que ne
   * pas le montrer.
   */
  const ouvrable = liste.find((seance) => {
    // Terminée, elle ne se rouvre pas : le serveur le refuse (16/12).
    if (seance.status === 'DONE' || seance.status === 'CANCELLED') return false
    const debut = Date.parse(seance.startsAt)
    const fin = debut + seance.durationMinutes * 60_000
    return maintenant >= debut - 15 * 60_000 && maintenant <= fin + 30 * 60_000
  })

  const aVenir = liste
    .filter(
      (s) =>
        s.status !== 'CANCELLED'
        && s.status !== 'DONE'
        && Date.parse(s.startsAt) + s.durationMinutes * 60_000 > maintenant,
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const prochaine = aVenir[0]

  const mesCours = cours.data?.courses ?? []
  const enLigne = mesCours.filter((c) => c.status === 'PUBLISHED').length
  const brouillons = mesCours.filter((c) => c.status === 'DRAFT').length
  const mesQuiz = quiz.data?.quizzes ?? []
  const quizPublies = mesQuiz.filter((q) => q.status === 'PUBLISHED').length
  const contacts = eleves.data?.contacts ?? []

  return (
    <div className="screen stack stack--loose">
      {/*
        L'en-tête, fin (27/12) : la carte bleue est partie, elle prenait le
        haut de l'écran pour dire « Tableau de bord ». Le nom au-dessus du
        titre, pas de « Bonjour ».
      */}
      <header className="tdb-tete">
        <div>
          {session?.displayName ? <p className="tdb-tete__sur">{session.displayName}</p> : null}
          <h1 className="tdb-tete__titre">Tableau de bord</h1>
        </div>
      </header>

      {/* Les places d'abord ; les cours vidéo quand aucune place ne s'est
          vendue. Jamais les deux. */}
      {argent.data && placesEnPlus > 0 ? (
        argent.data.seats === 1 ? (
          <MotDeChouette pose="fete">Votre première place est vendue.</MotDeChouette>
        ) : (
          <MotDeChouette pose="bravo">
            {pluriel(placesEnPlus, 'nouvelle place vendue', 'nouvelles places vendues')}.
            Vous en êtes à {argent.data.seats}.
          </MotDeChouette>
        )
      ) : argent.data && achatsEnPlus > 0 ? (
        <MotDeChouette pose="bravo">
          {pluriel(achatsEnPlus, 'nouvel achat', 'nouveaux achats')} de vos cours
          vidéo. Vous en êtes à {argent.data.purchases}.
        </MotDeChouette>
      ) : null}

      {/* La séance ouverte maintenant : le seul gros bouton de la page. */}
      {ouvrable ? (
        <BigButton icon="play" onClick={() => navigate(`/direct/${ouvrable.id}/salle`)}>
          Entrer dans la salle
        </BigButton>
      ) : null}

      {/*
        --- Au premier coup d'œil (27/12) -------------------------------------

        Sur le modèle des tableaux de bord mobiles les plus utilisés : quatre
        chiffres, deux par rangée sur un téléphone. Le temps suivi par ses
        élèves d'abord (obligatoire), puis ses élèves, ses séances à venir et
        ce qu'il peut retirer. Chaque tuile mène à son détail.
      */}
      <Kpis libelle="Vos chiffres">
        <Kpi
          libelle="Temps suivi"
          valeur={minutes.data ? dureeEnMots(minutes.data.total.suivies) : '—'}
          sous={minutes.data ? `${minutes.data.total.suivies.toLocaleString('fr-FR')} min · 30 jours` : 'par vos élèves'}
          vers="/direct/mes-seances"
        />
        <Kpi
          libelle="Élèves"
          valeur={eleves.data ? String(contacts.length) : '—'}
          sous="Voir la liste"
          onClick={() => setListeOuverte(true)}
        />
        <Kpi
          libelle="Séances à venir"
          valeur={seances.data ? String(aVenir.length) : '—'}
          sous={prochaine ? `Prochaine : ${new Date(prochaine.startsAt).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Aucune programmée'}
          vers="/direct/mes-seances"
        />
        <Kpi
          libelle="Revenus disponibles"
          valeur={argent.data ? gnfCourt(argent.data.available) : '—'}
          sous="GNF · détail et retraits"
          vers="/revenus"
        />
      </Kpis>

      {/* Ce qui l'attend (lot 4) : à corriger, à relancer. */}
      <AFaire />

      {/* Les minutes suivies, cours par cours (27/12). */}
      <MinutesParCours lecture={minutes} />

      {/*
        Ce que les élèves attendent (20/12) : une alerte, pas une carte de
        chiffres — elle n'existe que s'il y a une demande, et chaque ligne
        porte le geste qui y répond.
      */}
      {attentes.data && attentes.data.quiz + attentes.data.coursVideo + attentes.data.seance > 0 ? (
        <section className="card stack stack--tight" aria-label="Vos élèves attendent">
          <h2 className="carte-titre">Vos élèves attendent</h2>
          {[
            { n: attentes.data.quiz, quoi: 'un quiz', vers: '/quiz/nouveau', action: 'Créer un quiz' },
            { n: attentes.data.coursVideo, quoi: 'un cours vidéo', vers: '/cours/nouveau', action: 'Créer un cours' },
            { n: attentes.data.seance, quoi: 'une séance en direct', vers: '/direct/nouveau', action: 'Programmer' },
          ]
            .filter((ligne) => ligne.n > 0)
            .map((ligne) => (
              <div className="row row--between" key={ligne.quoi} style={{ flexWrap: 'wrap', gap: 'var(--espace-2)' }}>
                <span>
                  <strong>{ligne.n}</strong> élève{ligne.n > 1 ? 's' : ''} attend{ligne.n > 1 ? 'ent' : ''} {ligne.quoi}
                </span>
                <Button variant="ghost" onClick={() => navigate(ligne.vers)}>
                  {ligne.action}
                </Button>
              </div>
            ))}
          <span className="faint micro">Les demandes des trente derniers jours.</span>
        </section>
      ) : null}

      <InvitationsEcole role="TEACHER" />
      <CarteSecours />

      {/*
        La prochaine séance et « Pour bien commencer », côte à côte quand la
        largeur le permet. Une grille souple et non deux colonnes fixes : une
        fois les étapes faites, la carte disparaît, et la séance reprend
        toute la place au lieu de laisser une colonne vide.
      */}
      <div className="tableau-bas">
        <div className="stack">

          {seances.loading ? (
            <Skeleton height={88} count={1} />
          ) : seances.error ? (
            <Banner tone="ko">{seances.error}</Banner>
          ) : !prochaine ? (
            // La carte, même vide (20/12) : on voit où la séance s'affichera.
            <section className="stack">
              <h2 className="section-title">Prochaine séance</h2>
              <Card>
                <div className="stack stack--tight">
                  <strong>Aucune séance programmée</strong>
                  <Quinze prises={0} label="0 place prise sur 15" mini />
                  <span className="muted small">
                    Vos séances en direct s’affichent ici, avec leurs places prises.
                  </span>
                  <div>
                    <Button onClick={() => navigate('/direct/nouveau')}>
                      Programmer une séance
                    </Button>
                  </div>
                </div>
              </Card>
            </section>
          ) : (
            <ProchaineSeance
              seance={prochaine}
              autres={aVenir.length - 1}
              jours={grille.data?.weekdayLabels}
              maintenant={maintenant}
            />
          )}
        </div>

        {fiche.data && seances.data ? (
            <Demarrage
              etapes={[
                { titre: 'Créer votre compte', fait: true },
                {
                  titre: 'Faire vérifier votre identité et votre diplôme',
                  fait:
                    fiche.data.identityStatus === 'VERIFIED'
                    && fiche.data.diplomaStatus === 'VERIFIED',
                  vers: '/profil/dossier',
                  action: 'Ouvrir mon dossier',
                  precision: [fiche.data.identityStatus, fiche.data.diplomaStatus].every(
                    (s) => s === 'PENDING' || s === 'IN_REVIEW' || s === 'VERIFIED',
                  )
                    ? 'Vos pièces sont déposées : l’équipe les vérifie.'
                    : undefined,
                },
                {
                  titre: 'Publier votre premier cours en direct',
                  fait: liste.length > 0 || (argent.data?.earned.total ?? 0) > 0,
                  vers: '/direct/nouveau',
                  action: 'Publier un cours',
                },
                // Deux étapes de plus (19/12) : un quiz, et une offre d'emploi.
                {
                  titre: 'Créer votre premier quiz',
                  fait: mesQuiz.length > 0,
                  vers: '/quiz/nouveau',
                  action: 'Créer un quiz',
                },
                {
                  titre: 'Postuler à une offre d’emploi',
                  fait: (candidatures.data ?? []).length > 0,
                  vers: '/offres',
                  action: 'Voir les offres',
                },
              ]}
              bravo={(i) =>
                i === 2
                  ? 'Votre dossier est vérifié. Publiez maintenant votre premier cours en direct.'
                  : undefined
              }
              sansChouette={placesEnPlus > 0 || achatsEnPlus > 0}
            />
          ) : null}
      </div>

      {/*
        --- Les chiffres, chacun avec son geste (19/12) --------------------

        Un chiffre qui ne mène nulle part se lit et s'oublie. Chaque carte
        dit une chose qui concerne le professeur, et ce qu'il peut en faire.
      */}
      <section className="chiffres" aria-label="Vos contenus">
        <CarteChiffre
          icone="play"
          libelle="Cours en ligne"
          valeur={cours.data ? String(enLigne) : '—'}
          precision={brouillons > 0 ? pluriel(brouillons, 'brouillon', 'brouillons') : undefined}
          voir={() => navigate('/cours/mes-cours')}
          action={
            <Button variant="ghost" onClick={() => navigate('/cours/nouveau')}>
              <Icon name="plus" size={18} />
              Ajouter un cours
            </Button>
          }
        />
        <CarteChiffre
          icone="clock"
          libelle="Séances à venir"
          valeur={seances.data ? String(aVenir.length) : '—'}
          voir={() => navigate('/direct/mes-seances')}
          action={
            <Button variant="ghost" onClick={() => navigate('/direct/nouveau')}>
              <Icon name="plus" size={18} />
              Programmer
            </Button>
          }
        />
        <CarteChiffre
          icone="clipboard"
          libelle="Quiz publiés"
          valeur={quiz.data ? String(quizPublies) : '—'}
          voir={() => navigate('/quiz/mes-quiz')}
          action={
            <Button variant="ghost" onClick={() => navigate('/quiz/nouveau')}>
              <Icon name="plus" size={18} />
              Créer un quiz
            </Button>
          }
        />
        <CarteChiffre
          icone="diploma"
          libelle="Mon dossier"
          valeur={fiche.data ? `${fiche.data.completionRate} %` : '—'}
          precision={
            fiche.data ? `Complété à ${fiche.data.completionRate} %` : undefined
          }
          voir={() => navigate('/profil/dossier')}
        />
      </section>

      {/*
        Le catalogue et les offres (21/12) : leurs onglets sont partis pour le
        Labo, leurs portes sont ici.
      */}
      <Card>
        <div className="stack stack--tight">
          <div className="row row--between">
            <strong>Le catalogue des cours</strong>
            <Link className="btn btn--ghost" to="/cours">Voir le catalogue</Link>
          </div>
          <div className="row row--between">
            <strong>Les offres d’emploi des écoles</strong>
            <Link className="btn btn--ghost" to="/offres">Voir les offres</Link>
          </div>
        </div>
      </Card>

      {/*
        Vos revenus (20/12) : la répartition de la page « Mes revenus », sur
        le tableau. Visible à zéro : on voit d'où viendra l'argent.
      */}
      <section className="card stack">
        <div className="row row--between">
          <h2 className="carte-titre">D’où vient votre argent</h2>
          <Link className="small" to="/revenus">Détail et retraits</Link>
        </div>
        <div className="tableau-revenus__grille">
          <div className="stack stack--tight">
            <StatStrip
              plain
              stats={[
                { value: argent.data ? gnfCourt(argent.data.earned.live) : '—', label: 'cours en direct' },
                { value: argent.data ? gnfCourt(argent.data.earned.videos) : '—', label: 'cours vidéo' },
                { value: argent.data ? gnfCourt(argent.data.earned.contracts) : '—', label: 'à domicile' },
              ]}
            />
            <span className="muted small">
              {argent.data
                ? `${pluriel(argent.data.seats, 'place vendue', 'places vendues')} · ${pluriel(argent.data.purchases, 'cours acheté', 'cours achetés')} · ${gnfCourt(argent.data.paidOut)} GNF déjà versés`
                : 'Vos ventes s’afficheront ici.'}
            </span>
          </div>
          <div className="stack stack--tight tableau-revenus__dispo">
            <span className="etiquette">Disponible maintenant</span>
            <Money amount={argent.data?.available ?? 0} />
          </div>
        </div>
      </section>

      {/*
        Faire connaître ses cours (19/12, revue marketing) : le profil
        public, avec le code du professeur, à partager où sont déjà ses
        élèves — WhatsApp, Facebook, TikTok.
      */}
      <section className="card stack stack--tight">
        <h2 className="carte-titre">Faites connaître vos cours</h2>
        <p className="muted small">
          Partagez votre profil là où sont déjà vos élèves. Un ami qui s’inscrit
          par votre lien vous rapporte des points.
        </p>
        {session?.teacherId && lien.data?.code ? (
          <Partager
            lien={`https://eduquali.com/professeurs/${session.teacherId}?ref=${lien.data.code}`}
            texte="Mes cours en direct et en vidéo, sur EduQuali :"
          />
        ) : null}
        <Link className="small" to="/guide">
          Le guide : publier votre premier cours, attirer vos premiers élèves
        </Link>
      </section>

      {listeOuverte ? (
        <Dialogue titre="Vos élèves" onFermer={() => setListeOuverte(false)}>
          {eleves.loading ? (
            <Skeleton height={48} count={3} />
          ) : contacts.length === 0 ? (
            <p className="muted">
              Personne pour l’instant. Vos élèves s’affichent ici dès qu’ils
              réservent une séance ou un cours à domicile.
            </p>
          ) : (
            <ul className="liste-eleves">
              {contacts.map((contact) => (
                <li key={contact.studentId}>
                  <strong>{contact.name}</strong>
                  <span className="muted small">
                    {contact.sources.map(origine).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Dialogue>
      ) : null}

      {/*
        Le bouton (+), demande du 07/12 : il crée — un cours en direct, un
        cours vidéo, un quiz.
      */}
      <AjoutRapide role={session?.role} />
    </div>
  )
}

/** « 2 brouillons ». */
const pluriel = (n: number, un: string, plusieurs: string) =>
  `${n} ${n > 1 ? plusieurs : un}`

/** D'où vient un élève, en mots. */
const origine = (source: string): string =>
  source === 'SESSION' ? 'Cours en direct' : source === 'CONTRACT' ? 'À domicile' : source

/**
 * Un chiffre, et ce qu'on en fait.
 *
 * Le chiffre et son libellé forment un seul bouton, qui mène au détail ;
 * l'action, quand il y en a une, est un second bouton dessous. Deux gestes
 * côte à côte, jamais l'un dans l'autre.
 */
/** Les pièces du dossier, nommées comme sur la page « Mon dossier ». */
const PIECES: Record<string, string> = {
  SELFIE: 'Votre photo',
  ID_FRONT: 'Pièce d’identité, recto',
  ID_BACK: 'Pièce d’identité, verso',
  DIPLOMA: 'Diplôme',
  OTHER: 'Autre pièce',
}

const leJour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

/**
 * Ce qui attend le professeur (lot 4, 26/12) : deux cartes, en tête.
 *
 * « À corriger » : ce que l'équipe a refusé (une vidéo, une pièce du
 * dossier), avec son motif, et les questions que ses élèves ratent le plus.
 * Chaque ligne mène à l'écran qui répare. « Élèves à relancer » : ceux qui
 * ont manqué leur dernière séance avec lui ; une notification par élève, une
 * par jour au plus, sans SMS.
 *
 * Les deux cartes restent à zéro plutôt que de disparaître : « rien à
 * reprendre » est une réponse, pas un vide.
 */
function AFaire() {
  const lecture = useAsync(() => prof.aFaire(), [])
  const [faits, setFaits] = useState<ReadonlySet<string>>(new Set())
  const [envoi, setEnvoi] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  // Illisible : le reste du tableau tient sans ces deux cartes.
  if (lecture.error) return null
  const a = lecture.data
  if (!a) {
    return (
      <section className="afaire" aria-label="À faire" aria-busy="true">
        <Skeleton count={2} />
      </section>
    )
  }

  const { videos, pieces, questions } = a.aCorriger
  const nCorriger = videos.length + pieces.length + questions.length
  const eleves = a.aRelancer

  const relancer = async (studentId: string) => {
    setEnvoi(studentId)
    setErreur(null)
    try {
      await prof.relancer([studentId])
      setFaits((avant) => new Set([...avant, studentId]))
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'La relance n’a pas abouti. Réessayez dans un instant.')
    } finally {
      setEnvoi(null)
    }
  }

  return (
    <section className="afaire" aria-label="À faire">
      <div className="card afaire__carte">
        <h2 className="afaire__titre">
          <span className="afaire__nombre">{nCorriger}</span> À corriger
        </h2>
        {nCorriger === 0 ? (
          <p className="muted small">Rien à reprendre : aucun refus de l’équipe, aucune question que vos élèves ratent.</p>
        ) : (
          <ul className="afaire__liste">
            {videos.map((v) => (
              <li key={`v${v.id}`} className="afaire__ligne">
                <span className="afaire__quoi">
                  <strong>Vidéo « {v.titre} »</strong>
                  <span className="muted small">{v.motif ? `Refusée : ${v.motif}` : 'Refusée à la revue.'}</span>
                </span>
                <Link className="btn btn--ghost" to={`/cours/${v.id}/contenu`}>Corriger</Link>
              </li>
            ))}
            {pieces.map((piece) => (
              <li key={`p${piece.id}`} className="afaire__ligne">
                <span className="afaire__quoi">
                  <strong>{PIECES[piece.type] ?? 'Pièce du dossier'}</strong>
                  <span className="muted small">{piece.motif ? `Refusée : ${piece.motif}` : 'Refusée par l’équipe.'}</span>
                </span>
                <Link className="btn btn--ghost" to="/profil/dossier">Redéposer</Link>
              </li>
            ))}
            {questions.map((q) => (
              <li key={`q${q.quizId}-${q.rang}`} className="afaire__ligne">
                <span className="afaire__quoi">
                  <strong>Question {q.rang} · « {q.quiz} »</strong>
                  <span className="muted small">
                    {q.justes} réponse{q.justes > 1 ? 's' : ''} juste{q.justes > 1 ? 's' : ''} sur {q.essais}
                  </span>
                </span>
                <Link className="btn btn--ghost" to={`/quiz/${q.quizId}/saisie`}>Revoir</Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card afaire__carte">
        <h2 className="afaire__titre">
          <span className="afaire__nombre">{eleves.length}</span> {eleves.length > 1 ? 'Élèves à relancer' : 'Élève à relancer'}
        </h2>
        {eleves.length === 0 ? (
          <p className="muted small">Aucune séance manquée ces quatorze derniers jours.</p>
        ) : (
          <ul className="afaire__liste">
            {eleves.map((e) => {
              const nom = e.nom ?? 'Élève'
              const fait = e.relanceAujourdhui || faits.has(e.studentId)
              return (
                <li key={e.studentId} className="afaire__ligne">
                  <span className="afaire__quoi">
                    <strong>{nom}</strong>
                    <span className="muted small">
                      Dernière séance manquée le {leJour(e.derniere)}
                      {e.manquees > 1 ? ` · ${e.manquees} en quatorze jours` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    aria-disabled={fait || envoi !== null}
                    aria-label={fait ? `${nom} : relance envoyée aujourd’hui` : `Relancer ${nom}`}
                    onClick={() => (fait || envoi !== null ? undefined : void relancer(e.studentId))}
                  >
                    {fait ? 'Relance envoyée' : envoi === e.studentId ? 'Envoi…' : 'Relancer'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        {eleves.length > 0 ? <span className="faint micro">Une notification dans l’application, sans SMS.</span> : null}
      </div>
      {a.partiel ? <p className="faint micro afaire__partiel">Une partie n’a pas pu être lue. Rechargez la page dans un instant.</p> : null}
    </section>
  )
}

/**
 * Les minutes suivies, cours par cours (27/12).
 *
 * « Le suivi des minutes et l'affichage de la valeur sont obligatoires, chez
 * le professeur avec le cours concerné. » Une ligne par cours : le temps suivi
 * par ses élèves, sur le temps dû (chaque place doit la durée de la séance),
 * et la part, en barre et en mots. Les minutes sont comptées par le serveur,
 * plafonnées à la durée de chaque séance.
 */
function MinutesParCours({ lecture }: { lecture: { data?: MinutesDuProf; error?: string; loading: boolean } }) {
  if (lecture.error) return null
  const m = lecture.data
  return (
    <section className="tdb-carte" aria-label="Minutes suivies par cours">
      <div className="tdb-carte__tete">
        <h2 className="tdb-carte__titre">Minutes suivies par cours</h2>
        <span className="muted small">30 derniers jours</span>
      </div>
      {!m ? (
        <Skeleton height={44} count={2} />
      ) : m.parCours.length === 0 ? (
        <p className="muted small">
          Aucune séance terminée ces 30 derniers jours. Le temps suivi par vos élèves s’affichera ici, cours par cours.
        </p>
      ) : (
        <ul className="tdb-lignes">
          {m.parCours.map((c) => {
            const part = c.dues > 0 ? c.suivies / c.dues : 0
            return (
              <li key={c.coursId} className="tdb-ligne">
                <span className="tdb-ligne__nom">{c.titre}</span>
                <Etat ton={c.dues === 0 ? 'neutre' : part >= 0.75 ? 'ok' : part >= 0.5 ? 'attention' : 'ko'}>
                  {c.dues === 0 ? 'Sans inscrit' : `${Math.round(part * 100)} % suivi`}
                </Etat>
                <span className="tdb-ligne__detail">
                  {dureeEnMots(c.suivies)} suivies sur {dureeEnMots(c.dues)} · {pluriel(c.seances, 'séance', 'séances')}
                </span>
                <Progress value={part} label={`Temps suivi, ${c.titre}`} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function CarteChiffre({
  icone,
  libelle,
  valeur,
  precision,
  voir,
  action,
}: {
  icone: IconName
  libelle: string
  valeur: string
  precision?: string
  voir: () => void
  action?: ReactNode
}) {
  return (
    <div className="chiffre-carte">
      <button type="button" className="chiffre-carte__corps" onClick={voir}>
        <span className="chiffre-carte__libelle">
          <Icon name={icone} size={18} />
          {libelle}
        </span>
        <span className="chiffre-carte__valeur">{valeur}</span>
        {precision ? <span className="muted small">{precision}</span> : null}
      </button>
      {action ? <div className="chiffre-carte__action">{action}</div> : null}
    </div>
  )
}

/** La prochaine séance, avec son bouton et la liste des inscrits. */
function ProchaineSeance({
  seance,
  autres,
  jours,
  maintenant,
}: {
  seance: Awaited<ReturnType<typeof prof.seances>>['sessions'][number]
  autres: number
  jours?: Record<string, string>
  maintenant: number
}) {
  const debut = new Date(seance.startsAt)
  const fin = debut.getTime() + seance.durationMinutes * 60_000
  const entrable =
    maintenant >= debut.getTime() - 15 * 60_000 && maintenant <= fin + 30 * 60_000
  // « Complet » s'écrit : une couleur seule ne se lit pas.
  const complet = seance.seats > 0 && seance.seatsTaken >= seance.seats

  return (
    <section className="stack">
      <div className="row row--between">
        <h2 className="section-title">Prochaine séance</h2>
        {autres > 0 ? (
          <Link className="small" to="/direct/mes-seances">
            Les {autres + 1} séances
          </Link>
        ) : null}
      </div>
      <Card>
        <div className="stack stack--tight">
          <div className="row row--between">
            <strong>{seance.subject ?? seance.title ?? 'Cours'}</strong>
            <Chip tone={complet ? 'ko' : undefined}>
              {complet ? 'Complet · ' : ''}
              {seance.seatsTaken} / {seance.seats}
            </Chip>
          </div>
          <span className="muted small">
            {jours ? longDayLabel(debut, jours) : debut.toLocaleDateString('fr-FR')}
            {' · '}
            {timeLabel(debut)}
          </span>
          <Quinze
            prises={seance.seatsTaken}
            label={`${seance.seatsTaken} place${seance.seatsTaken > 1 ? 's' : ''} prise${seance.seatsTaken > 1 ? 's' : ''} sur ${seance.seats}`}
            mini
          />
          {seance.seatsTaken === 0 ? (
            <span className="faint micro">Personne d’inscrit pour l’instant.</span>
          ) : null}
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {entrable ? (
              <Link className="btn btn--primary" to={`/direct/${seance.id}/salle`}>
                Entrer dans la salle
              </Link>
            ) : null}
            <Link className="btn btn--ghost" to={`/direct/${seance.id}/inscrits`}>
              <Icon name="user" size={18} />
              Voir les inscrits
            </Link>
          </div>
        </div>
      </Card>
    </section>
  )
}
