import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import {
  demandes,
  parrainage,
  prof,
  quiz as quizApi,
  revenus,
  serveurDisponible,
  type MinutesDuProf,
  type MonCoursVideo,
  type Revenus,
  type SeanceProf,
} from '../api/server'
import { AjoutRapide } from '../components/AjoutRapide'
import { useSession } from '../app/session'
import { Money, gnf, gnfCourt } from '../components/kit'
import { InvitationsEcole } from '../components/Invitations'
import { Banner, Dialogue, Icon, Progress, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { dureeEnMots, prixDuCours } from '../lib/format'
import { BasculeMontant, Etat, Kpi, Kpis, MiniBarres, TuileIcone } from '../components/Kpi'
import { MONTANT_MASQUE, useMontantVisible } from '../lib/montant'
import { timeLabel } from '../lib/slots'
import { Demarrage } from '../components/Demarrage'
import { MotDeChouette } from '../components/Chouette'
import { useGainDepuis } from '../lib/gainDepuis'
import { AllerA } from '../components/ActionVide'
import { Creneau, SeptJours, jourCourt } from '../components/Agenda'
import { VignetteDeCours } from '../components/Vignette'
import { MotifDeMatiere } from '../components/Motif'

/**
 * Le tableau de bord du professeur.
 *
 * --- Le vide que cette page remplit -------------------------------------
 *
 * Un professeur connecté était redirigé vers `/offres` — un tableau d'offres
 * d'emploi. Il n'avait aucun écran qui lui montre ses propres cours, ni de
 * lien vers sa propre salle : il devait taper `/direct/<id>/salle` de mémoire.
 *
 * --- La forme du 27/12 au soir --------------------------------------------
 *
 * Le propriétaire trouvait le tableau plat : quatre chiffres en haut, puis
 * les mêmes chiffres une seconde fois en cartes, et beaucoup de cartes de
 * texte à boutons. Il est refait sur le modèle des tableaux de bord mobiles
 * les plus utilisés, avec de grandes cartes :
 *
 *   * l'en-tête, son nom, et un seul bouton principal : « Programmer une
 *     séance » (le bouton (+) garde le cours vidéo et le quiz) ;
 *   * quatre chiffres, chacun avec son icône et, quand il y en a un, un petit
 *     dessin des données : le temps suivi, les élèves, les places vendues,
 *     ce qu'il peut retirer ;
 *   * à gauche, ce qu'il parcourt : l'agenda de la semaine (la séance qui
 *     commence en violette, avec ses quinze places et son bouton), les
 *     minutes suivies par cours, ses cours vidéo ;
 *   * à droite, ce sur quoi il agit : une seule liste « À faire » (à
 *     corriger, à relancer, ce que ses élèves demandent), d'où vient son
 *     argent, « Pour bien commencer », et de quoi faire connaître ses cours.
 *
 * Partis : la seconde rangée de chiffres, la carte « catalogue et offres »
 * (dans le menu), le gros bouton isolé (dans la carte de la séance) et
 * l'adresse de secours (dans le Profil, comme pour l'élève).
 */
export function Dashboard() {
  const { session } = useSession()
  const [listeOuverte, setListeOuverte] = useState(false)
  const [montantVisible, basculerMontant] = useMontantVisible()

  const seances = useAsync(() => prof.seances(), [])
  const argent = useAsync(() => revenus.lire(), [])
  // Ce que les élèves attendent de lui (20/12, migration 0095).
  const attentes = useAsync(() => demandes.miennes().catch(() => null), [])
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
   * commencer » garde son paragraphe (`sansChouette`).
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
  // La séance ouverte d'abord, même un peu après sa fin prévue.
  const agenda = ouvrable && !aVenir.includes(ouvrable) ? [ouvrable, ...aVenir] : aVenir

  const mesCours = cours.data?.courses ?? []
  const mesQuiz = quiz.data?.quizzes ?? []
  const contacts = eleves.data?.contacts ?? []
  // Le temps suivi à chaque séance des trente jours, pour le petit dessin.
  const parSeance = Object.values(minutes.data?.parSeance ?? {}).map((m) => m.suivies)

  const dossierVerifie =
    fiche.data?.identityStatus === 'VERIFIED' && fiche.data?.diplomaStatus === 'VERIFIED'
  const demarrage = fiche.data && seances.data ? (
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
                    ? `Vos pièces sont déposées : l’équipe les vérifie. Complété à ${fiche.data.completionRate} %.`
                    : `Complété à ${fiche.data.completionRate} %.`,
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
          ) : null

  return (
    <div className="screen tb">
      {/*
        L'en-tête, fin (27/12) : la carte bleue est partie, elle prenait le
        haut de l'écran pour dire « Tableau de bord ». Le nom au-dessus du
        titre, pas de « Bonjour » ; à droite, le seul bouton principal.
      */}
      <header className="tdb-tete">
        <div>
          {session?.displayName ? <p className="tdb-tete__sur">{session.displayName}</p> : null}
          <h1 className="tdb-tete__titre">Tableau de bord</h1>
        </div>
        <Link className="btn btn--primary" to="/direct/nouveau">
          <Icon name="plus" size={18} />
          Programmer une séance
        </Link>
      </header>

      {/* Mon lien, en haut (27/12, soir, demande du propriétaire) : le titre,
          le lien, le bouton pour le copier. Rien d'autre. */}
      {session?.teacherId && lien.data?.code ? (
        <MonLien lien={`https://eduquali.com/professeurs/${session.teacherId}?ref=${lien.data.code}`} />
      ) : null}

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

      <InvitationsEcole role="TEACHER" />

      {/*
        --- Au premier coup d'œil (27/12) -------------------------------------

        Quatre chiffres, deux par rangée sur un téléphone. Le temps suivi par
        ses élèves d'abord (obligatoire), puis ses élèves, ses places vendues
        et ce qu'il peut retirer. Chaque tuile mène à son détail.
      */}
      <Kpis libelle="Vos chiffres">
        <Kpi
          libelle="Temps suivi"
          icone="clock"
          valeur={minutes.data ? dureeEnMots(minutes.data.total.suivies) : '—'}
          sous={minutes.data ? 'par vos élèves · 30 jours' : 'par vos élèves'}
          extra={<MiniBarres valeurs={parSeance} />}
          vers="/direct/mes-seances"
        />
        <Kpi
          libelle="Élèves"
          icone="users"
          valeur={eleves.data ? String(contacts.length) : '—'}
          sous="Voir la liste"
          extra={<Initiales noms={contacts.map((c) => c.name)} />}
          onClick={() => setListeOuverte(true)}
        />
        <Kpi
          libelle="Places vendues"
          icone="place"
          valeur={argent.data ? String(argent.data.seats) : '—'}
          sous={argent.data ? `et ${pluriel(argent.data.purchases, 'cours vidéo acheté', 'cours vidéo achetés')}` : undefined}
          vers="/revenus"
        />
        {/* Ce qu'il peut retirer, masqué tant qu'il ne l'affiche pas (28/12). */}
        <Kpi
          libelle="Disponible au retrait"
          icone="wallet"
          valeur={
            !argent.data ? '—' : montantVisible ? gnfCourt(argent.data.available) : MONTANT_MASQUE
          }
          sous="GNF"
          extra={<BasculeMontant visible={montantVisible} onBasculer={basculerMontant} />}
        />
      </Kpis>

      <div className="tb-grille">
        <div className="tb-principale">
          {/* Le dossier bloque la publication (30/12, revue) : tant qu'il n'est pas
              vérifié, « Pour bien commencer » passe avant l'agenda. */}
          {dossierVerifie ? null : demarrage}
          <AgendaProf
            seances={agenda}
            ouvrable={ouvrable}
            maintenant={maintenant}
            chargement={seances.loading}
            erreur={seances.error}
          />
          {/* Les minutes suivies, cours par cours (27/12). */}
          <MinutesParCours lecture={minutes} />
          <MesCoursVideo cours={mesCours} chargement={cours.loading} />
        </div>

        <aside className="tb-cote">
          {/* Ce qui l'attend (lot 4) et ce que ses élèves demandent (20/12) :
              une seule liste, filtrée. */}
          <AFaire attentes={attentes.data} />
          <DOuVientVotreArgent argent={argent.data} />
          {dossierVerifie ? demarrage : null}
        </aside>
      </div>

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
 * Mon lien (27/12, soir) : le profil public du professeur, avec son code de
 * parrainage. Il était en bas de la colonne de droite, entre WhatsApp,
 * Facebook et le guide ; le propriétaire le veut en haut, sous le bouton
 * principal, réduit au titre, au lien et à « Copier le lien ».
 */
function MonLien({ lien }: { lien: string }) {
  const [copie, setCopie] = useState(false)
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 2500)
    } catch {
      // Le presse-papiers refusé : le lien reste lisible, et se sélectionne.
    }
  }
  return (
    <section className="mon-lien" aria-labelledby="mon-lien">
      <h2 id="mon-lien" className="mon-lien__titre">Mon lien</h2>
      <input
        className="field__input mon-lien__adresse"
        value={lien}
        readOnly
        aria-label="Mon lien"
        onFocus={(e) => e.currentTarget.select()}
      />
      <button type="button" className="btn btn--ghost mon-lien__copier" onClick={() => void copier()}>
        {copie ? 'Lien copié' : 'Copier le lien'}
      </button>
    </section>
  )
}

/** Les initiales des trois premiers élèves, et combien d'autres. */
function Initiales({ noms }: { noms: string[] }) {
  if (noms.length === 0) return null
  const initiales = (nom: string) =>
    nom
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((m) => m[0]?.toUpperCase())
      .join('')
  return (
    <span className="pile-initiales" aria-hidden="true">
      {noms.slice(0, 3).map((nom, i) => (
        <i key={i}>{initiales(nom)}</i>
      ))}
      {noms.length > 3 ? <i>+{noms.length - 3}</i> : null}
    </span>
  )
}

/**
 * L'agenda du professeur (27/12, soir).
 *
 * La bande des sept jours, puis ses prochaines séances, chacune avec ses
 * quinze places. Celle dont la salle est ouverte est pleine, en violette,
 * avec « Entrer dans la salle » : c'était le gros bouton isolé du haut de la
 * page, il est maintenant dans la séance qu'il ouvre.
 */
function AgendaProf({
  seances,
  ouvrable,
  maintenant,
  chargement,
  erreur,
}: {
  seances: SeanceProf[]
  ouvrable?: SeanceProf
  maintenant: number
  chargement: boolean
  erreur?: string
}) {
  return (
    <section className="card tb-carte tb-o1" aria-labelledby="agenda-prof">
      <div className="tb-carte__tete">
        <h2 id="agenda-prof" className="tb-carte__titre">Aujourd’hui et cette semaine</h2>
        <Link className="small" to="/direct/mes-seances">
          Mes séances
        </Link>
      </div>
      <SeptJours instants={seances.map((s) => Date.parse(s.startsAt))} maintenant={maintenant} />
      {chargement ? (
        <Skeleton height={72} count={2} />
      ) : erreur ? (
        <Banner tone="ko">{erreur}</Banner>
      ) : seances.length === 0 ? (
        // La carte, même vide (20/12) : on voit où la séance s'affichera.
        <div className="vide-court">
          <p className="muted small">
            Aucune séance programmée. Vos séances s’affichent ici, avec leurs places prises.
          </p>
          <AllerA vers="/direct/nouveau" second>Programmer une séance</AllerA>
        </div>
      ) : (
        <ul className="agenda">
          {seances.slice(0, 4).map((s) => {
            const ouverte = s.id === ouvrable?.id
            const debut = Date.parse(s.startsAt)
            const dans = Math.round((debut - maintenant) / 60_000)
            return (
              <Creneau
                key={s.id}
                jour={jourCourt(s.startsAt, maintenant)}
                heure={timeLabel(new Date(debut))}
                maintenant={ouverte}
                matiere={s.subject ?? s.title}
              >
                <span className="agenda-ligne__haut">
                  <strong>{s.subject ?? s.title ?? 'Cours'}</strong>
                  {ouverte ? (
                    <span className="agenda-ligne__quand">{dans > 0 ? `Dans ${dans} min` : 'En cours'}</span>
                  ) : null}
                </span>
                <span className="agenda-ligne__detail">
                  {[s.subject && s.title && s.title !== s.subject ? s.title : null, `${s.durationMinutes} min`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {/* Plus de limite de places (28/12) : les inscrits seulement. */}
                <span className="agenda-ligne__places">
                  {s.seatsTaken > 0 ? `${s.seatsTaken} inscrit${s.seatsTaken > 1 ? 's' : ''}` : 'Aucun inscrit pour l’instant'}
                </span>
                {ouverte ? (
                  <span className="agenda-ligne__actions">
                    <Link className="btn btn--sur-violette" to={`/direct/${s.id}/salle`}>
                      <Icon name="play" size={18} />
                      Entrer dans la salle
                    </Link>
                    <Link className="btn btn--voile" to={`/direct/${s.id}/inscrits`}>
                      Voir les inscrits
                    </Link>
                  </span>
                ) : (
                  <Link className="small agenda-ligne__lien" to={`/direct/${s.id}/inscrits`}>
                    Voir les inscrits
                  </Link>
                )}
              </Creneau>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** Les pièces du dossier, nommées comme sur la page « Mon dossier ». */
const PIECES: Record<string, string> = {
  SELFIE: 'Votre photo',
  ID_FRONT: 'Pièce d’identité, recto',
  ID_BACK: 'Pièce d’identité, verso',
  DIPLOMA: 'Diplôme',
  OTHER: 'Autre pièce',
}

const leJour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

type Filtre = 'tout' | 'corriger' | 'relancer' | 'demandes'

/**
 * Ce qui attend le professeur, en une seule liste (27/12, soir).
 *
 * Trois cartes disaient la même chose sous trois formes : « À corriger » (ce
 * que l'équipe a refusé, les questions que ses élèves ratent), « Élèves à
 * relancer » (une séance manquée ces quatorze jours) et « Vos élèves
 * attendent » (les demandes des trente jours). Elles deviennent une liste,
 * filtrée par une rangée de pastilles qui portent leur nombre. Chaque ligne
 * garde le geste qui y répond ; une relance est une notification par élève,
 * une par jour au plus, sans SMS.
 */
function AFaire({ attentes }: { attentes: { quiz: number; coursVideo: number; seance: number } | null | undefined }) {
  const lecture = useAsync(() => prof.aFaire(), [])
  const [filtre, setFiltre] = useState<Filtre>('tout')
  const [faits, setFaits] = useState<ReadonlySet<string>>(new Set())
  const [envoi, setEnvoi] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  if (lecture.loading) {
    return (
      <section className="card tb-carte afaire tb-o2" aria-label="À faire" aria-busy="true">
        <Skeleton count={3} />
      </section>
    )
  }

  // Illisible : les demandes se montrent quand même.
  const a = lecture.error ? null : lecture.data
  const videos = a?.aCorriger.videos ?? []
  const pieces = a?.aCorriger.pieces ?? []
  const questions = a?.aCorriger.questions ?? []
  const eleves = a?.aRelancer ?? []
  const nCorriger = videos.length + pieces.length + questions.length
  const lignesDemandes = attentes
    ? [
        { n: attentes.quiz, quoi: 'un quiz', vers: '/quiz/nouveau', action: 'Créer un quiz' },
        { n: attentes.coursVideo, quoi: 'un cours vidéo', vers: '/cours/nouveau', action: 'Créer un cours' },
        { n: attentes.seance, quoi: 'une séance en direct', vers: '/direct/nouveau', action: 'Programmer' },
      ].filter((ligne) => ligne.n > 0)
    : []
  const total = nCorriger + eleves.length + lignesDemandes.length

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

  const voir = (f: Filtre) => filtre === 'tout' || filtre === f
  const filtres: [Filtre, string, number][] = [
    ['tout', 'Tout', total],
    ['corriger', 'Corriger', nCorriger],
    ['relancer', 'Relancer', eleves.length],
    ['demandes', 'Demandes', lignesDemandes.length],
  ]
  // Rien dans le filtre : la phrase qui le dit, et un geste utile (27/12, soir).
  const vide: { texte: string; vers: string; action: string } | false =
    filtre === 'tout'
      ? total === 0 && { texte: 'Rien à faire pour l’instant : aucun refus, aucune séance manquée, aucune demande.', vers: '/quiz/nouveau', action: 'Créer un quiz' }
      : filtre === 'corriger'
        ? nCorriger === 0 && { texte: 'Rien à reprendre : aucun refus de l’équipe, aucune question que vos élèves ratent.', vers: '/cours/mes-cours', action: 'Voir mes cours vidéo' }
        : filtre === 'relancer'
          ? eleves.length === 0 && { texte: 'Aucune séance manquée ces quatorze derniers jours.', vers: '/direct/mes-seances', action: 'Voir mes séances' }
          : lignesDemandes.length === 0 && { texte: 'Aucune demande de vos élèves ces trente derniers jours.', vers: '/quiz/nouveau', action: 'Créer un quiz' }

  return (
    <section className="card tb-carte afaire tb-o2" aria-labelledby="a-faire">
      <div className="tb-carte__tete">
        <h2 id="a-faire" className="tb-carte__titre">À faire</h2>
      </div>
      <div className="filtres-pastilles" role="group" aria-label="Filtrer ce qui est à faire">
        {filtres.map(([cle, nom, n]) => (
          <button
            key={cle}
            type="button"
            className="filtre-pastille"
            aria-pressed={filtre === cle}
            onClick={() => setFiltre(cle)}
          >
            {nom}
            <b>{n}</b>
          </button>
        ))}
      </div>

      {vide ? (
        <div className="vide-court">
          <p className="muted small">{vide.texte}</p>
          <AllerA vers={vide.vers} second>{vide.action}</AllerA>
        </div>
      ) : (
        <ul className="afaire__liste">
          {voir('corriger')
            ? videos.map((v) => (
                <li key={`v${v.id}`} className="afaire__ligne">
                  <TuileIcone icone="play" ton="rouge" />
                  <span className="afaire__quoi">
                    <strong>Vidéo « {v.titre} »</strong>
                    <span className="muted small">{v.motif ? `Refusée : ${v.motif}` : 'Refusée à la revue.'}</span>
                  </span>
                  <Link className="btn btn--ghost" to={`/cours/${v.id}/contenu`}>Corriger</Link>
                </li>
              ))
            : null}
          {voir('corriger')
            ? pieces.map((piece) => (
                <li key={`p${piece.id}`} className="afaire__ligne">
                  <TuileIcone icone="diploma" ton="rouge" />
                  <span className="afaire__quoi">
                    <strong>{PIECES[piece.type] ?? 'Pièce du dossier'}</strong>
                    <span className="muted small">{piece.motif ? `Refusée : ${piece.motif}` : 'Refusée par l’équipe.'}</span>
                  </span>
                  <Link className="btn btn--ghost" to="/profil/dossier">Redéposer</Link>
                </li>
              ))
            : null}
          {voir('corriger')
            ? questions.map((q) => (
                <li key={`q${q.quizId}-${q.rang}`} className="afaire__ligne">
                  <TuileIcone icone="clipboard" ton="rouge" />
                  <span className="afaire__quoi">
                    <strong>Question {q.rang} · « {q.quiz} »</strong>
                    <span className="muted small">
                      {q.justes} réponse{q.justes > 1 ? 's' : ''} juste{q.justes > 1 ? 's' : ''} sur {q.essais}
                    </span>
                  </span>
                  <Link className="btn btn--ghost" to={`/quiz/${q.quizId}/saisie`}>Revoir</Link>
                </li>
              ))
            : null}
          {voir('relancer')
            ? eleves.map((e) => {
                const nom = e.nom ?? 'Élève'
                const fait = e.relanceAujourdhui || faits.has(e.studentId)
                return (
                  <li key={e.studentId} className="afaire__ligne">
                    <TuileIcone icone="bell" ton="jaune" />
                    <span className="afaire__quoi">
                      <strong>{nom}</strong>
                      <span className="muted small">
                        Séance manquée le {leJour(e.derniere)}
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
              })
            : null}
          {voir('demandes')
            ? lignesDemandes.map((ligne) => (
                <li key={ligne.quoi} className="afaire__ligne">
                  <TuileIcone icone="chat" />
                  <span className="afaire__quoi">
                    <strong>
                      <span className="sr-only">Vos élèves attendent : </span>
                      {ligne.n} élève{ligne.n > 1 ? 's' : ''} attend{ligne.n > 1 ? 'ent' : ''} {ligne.quoi}
                    </strong>
                    <span className="muted small">Demandes des trente derniers jours</span>
                  </span>
                  <Link className="btn btn--ghost" to={ligne.vers}>{ligne.action}</Link>
                </li>
              ))
            : null}
        </ul>
      )}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {voir('relancer') && eleves.length > 0 ? (
        <span className="faint micro">Une notification dans l’application, sans SMS.</span>
      ) : null}
      {a?.partiel || lecture.error ? (
        <p className="faint micro">Une partie n’a pas pu être lue. Rechargez la page dans un instant.</p>
      ) : null}
    </section>
  )
}

/**
 * D'où vient son argent (20/12) : la répartition de la page « Mes revenus ».
 * Depuis le 27/12 au soir, une barre partagée entre ses trois sources, et le
 * total gagné ; ce qu'il peut retirer est dans les chiffres du haut.
 */
function DOuVientVotreArgent({ argent }: { argent?: Revenus }) {
  const e = argent?.earned
  const sources: { cle: string; nom: string; montant: number }[] = [
    { cle: 'direct', nom: 'Cours en direct', montant: e?.live ?? 0 },
    { cle: 'video', nom: 'Cours vidéo', montant: e?.videos ?? 0 },
    { cle: 'domicile', nom: 'À domicile', montant: e?.contracts ?? 0 },
  ]
  const somme = sources.reduce((t, s) => t + s.montant, 0)
  return (
    <section className="card tb-carte tb-o3" aria-labelledby="argent">
      <div className="tb-carte__tete">
        <h2 id="argent" className="tb-carte__titre">D’où vient votre argent</h2>
        <Link className="small" to="/revenus">Détail et retraits</Link>
      </div>
      <span className="muted small">Gagné depuis le début</span>
      <Money amount={e?.total ?? 0} />
      {somme > 0 ? (
        <span className="repartition" aria-hidden="true">
          {sources
            .filter((s) => s.montant > 0)
            .map((s) => (
              <i key={s.cle} className={`repartition__part repartition__part--${s.cle}`} style={{ flexGrow: s.montant }} />
            ))}
        </span>
      ) : null}
      <ul className="repartition__legende">
        {sources.map((s) => (
          <li key={s.cle}>
            <span className={`repartition__nom repartition__nom--${s.cle}`}>{s.nom}</span>
            <b>{gnf(s.montant)}</b>
          </li>
        ))}
      </ul>
      <span className="muted small">
        {argent
          ? `${pluriel(argent.seats, 'place vendue', 'places vendues')} · ${gnfCourt(argent.paidOut)} GNF déjà versés`
          : 'Vos ventes s’afficheront ici.'}
      </span>
    </section>
  )
}

/** Le statut d'un cours vidéo, en mot et en couleur. */
const STATUTS: Record<MonCoursVideo['status'], { mot: string; ton: 'ok' | 'attention' | 'neutre' }> = {
  PUBLISHED: { mot: 'En ligne', ton: 'ok' },
  EN_REVUE: { mot: 'En revue', ton: 'attention' },
  DRAFT: { mot: 'Brouillon', ton: 'neutre' },
  HIDDEN: { mot: 'Masqué', ton: 'neutre' },
}

/**
 * Ses cours vidéo, en liste à miniature (27/12, soir) : le statut, les
 * achats et le prix, et le bouton qui ouvre le cours. La carte « Cours en
 * ligne » des chiffres du bas est devenue cette liste.
 */
function MesCoursVideo({ cours, chargement }: { cours: MonCoursVideo[]; chargement: boolean }) {
  return (
    <section className="card tb-carte tb-o6" aria-labelledby="mes-cours-video">
      <div className="tb-carte__tete">
        <h2 id="mes-cours-video" className="tb-carte__titre">Mes cours vidéo</h2>
        <Link className="small" to="/cours/mes-cours">Tout voir</Link>
      </div>
      {chargement ? (
        <Skeleton height={56} count={2} />
      ) : cours.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">
            Aucun cours vidéo pour l’instant. Un cours enregistré se vend à chaque achat, sans vous.
          </p>
          <AllerA vers="/cours/nouveau" second>Créer un cours</AllerA>
        </div>
      ) : (
        <ul className="tb-lignes">
          {cours.slice(0, 4).map((c) => {
            const statut = STATUTS[c.status] ?? STATUTS.DRAFT
            return (
              <li key={c.id} className="tb-ligne tb-ligne--cours">
                <VignetteDeCours coursId={c.id} sujet={c.subject} petite />
                <span className="tb-ligne__corps">
                  <span className="tb-ligne__titre">{c.title}</span>
                  <span className="tb-ligne__sous">
                    <Etat ton={statut.ton}>{statut.mot}</Etat>{' '}
                    {c.status === 'PUBLISHED'
                      ? `${pluriel(c.purchaseCount, 'achat', 'achats')} · ${prixDuCours(c.price)}`
                      : `${pluriel(c.chapters, 'chapitre', 'chapitres')} · ${prixDuCours(c.price)}`}
                  </span>
                </span>
                <Link className="btn btn--ghost" to={`/cours/${c.id}/contenu`}>
                  {c.status === 'DRAFT' ? 'Continuer' : 'Gérer'}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/**
 * Les minutes suivies, cours par cours (27/12).
 *
 * « Le suivi des minutes et l'affichage de la valeur sont obligatoires, chez
 * le professeur avec le cours concerné. » Une ligne par cours : le dessin de
 * sa matière, le temps suivi par ses élèves sur le temps dû (chaque place
 * doit la durée de la séance), la part en barre, et un état en mot — bien
 * suivi, à surveiller, peu suivi. Les minutes sont comptées par le serveur,
 * plafonnées à la durée de chaque séance.
 */
function MinutesParCours({ lecture }: { lecture: { data?: MinutesDuProf; error?: string; loading: boolean } }) {
  if (lecture.error) return null
  const m = lecture.data
  return (
    <section className="card tb-carte tb-o4" aria-labelledby="minutes-par-cours">
      <div className="tb-carte__tete">
        <h2 id="minutes-par-cours" className="tb-carte__titre">Minutes suivies par cours</h2>
        <span className="muted small">30 derniers jours</span>
      </div>
      {!m ? (
        <Skeleton height={44} count={2} />
      ) : m.parCours.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">
            Aucune séance terminée ces 30 derniers jours. Le temps suivi par vos élèves s’affichera ici, cours par cours.
          </p>
          <AllerA vers="/direct/nouveau" second>Programmer une séance</AllerA>
        </div>
      ) : (
        <ul className="tb-lignes">
          {m.parCours.map((c) => {
            const part = c.dues > 0 ? c.suivies / c.dues : 0
            return (
              <li key={c.coursId} className="minutes-cours">
                <span className="minutes-cours__image">
                  <MotifDeMatiere sujet={c.titre} className="minutes-cours__motif" />
                </span>
                <span className="minutes-cours__haut">
                  <strong>{c.titre}</strong>
                  <Etat ton={c.dues === 0 ? 'neutre' : part >= 0.75 ? 'ok' : part >= 0.5 ? 'attention' : 'ko'}>
                    {c.dues === 0 ? 'Sans inscrit' : part >= 0.75 ? 'Bien suivi' : part >= 0.5 ? 'À surveiller' : 'Peu suivi'}
                  </Etat>
                </span>
                <span className="minutes-cours__detail">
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
