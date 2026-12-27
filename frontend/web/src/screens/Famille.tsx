import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import {
  eleveFiche,
  mesCours,
  quiz as quizApi,
  boutique,
  olympiades,
  parrainage,
  serveurDisponible,
  type QuizDuCatalogue,
} from '../api/server'
import { AjoutRapide } from '../components/AjoutRapide'
import { Classement, InviterUnAmi } from '../components/Recompenses'
import { QuestionDuJour } from '../components/QuestionDuJour'
import { ApresLaSeance } from '../components/ApresLaSeance'
import { InvitationOlympiades } from '../components/InvitationOlympiades'
import { ChouetteDeLAccueil, type VoixDeLAccueil } from '../components/ChouetteDeLAccueil'
import { MaSemaine } from '../components/MaSemaine'
import type { LiveSession, MySession, VideoCourse } from '../api/types'
import { useSession } from '../app/session'
import {
  BigButton,
  LigneDuTemps,
  PageHead,
  RowItem,
  Statut,
  gnf,
} from '../components/kit'
import { CarteVideo, VignetteDeCours } from '../components/Vignette'
import { EnteteDirectEleve } from '../components/EnteteEleve'
import { CarteSecours } from '../components/AdresseDeSecours'
import { InvitationsEcole } from '../components/Invitations'
import { Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { OuvrirUnQuiz } from '../components/QuizDejaFait'
import { classer } from '../lib/classement'
import { timeLabel } from '../lib/slots'
import { useAsync } from '../lib/useAsync'
import { CarteDeLEleve } from '../components/CarteDeLEleve'
import { ChouetteDejaLa, EnrolForm } from './Live'
import { SEntrainerAvecLAssistant } from '../components/ActionVide'
import { Demarrage } from '../components/Demarrage'
import { AllerA } from '../components/ActionVide'

/*
 * L'espace d'une famille.
 *
 * --- Ce que ces deux écrans remplacent ----------------------------------
 *
 * Rien. Un parent ou un élève qui se connectait arrivait sur `/professeurs`,
 * un annuaire — la même page qu'un visiteur non inscrit. Ses séances
 * existaient bien, mais au bas de `/direct`, sous une grille d'une semaine
 * entière : il fallait savoir qu'elles étaient là.
 *
 * Deux écrans, et une seule question par écran :
 *
 *   `/tableau`  — qu'est-ce qui se passe aujourd'hui ?
 *   `/seances`  — qu'est-ce que j'ai payé, et mon enfant y était-il ?
 */

/** L'accueil a déjà sa chouette : ses cartes n'en posent pas d'autre. */
const CHOUETTE_DE_L_ACCUEIL = { dejaLa: true }

/** Une séance est-elle encore à venir ? */
function estAVenir(seance: MySession, maintenant: number): boolean {
  const fin =
    new Date(seance.startsAt).getTime() + seance.durationMinutes * 60_000
  return maintenant <= fin + 30 * 60_000
}

/**
 * La fenêtre d'entrée en salle.
 *
 * La même que celle du serveur : il refusera un jeton en dehors, et montrer
 * un bouton qui échoue vaut moins que ne pas le montrer.
 */
function ouvrable(seance: MySession, maintenant: number): boolean {
  const debut = new Date(seance.startsAt).getTime()
  const fin = debut + seance.durationMinutes * 60_000
  return maintenant >= debut - 15 * 60_000 && maintenant <= fin + 30 * 60_000
}

/**
 * « aujourd'hui à 17 h 00 », « mardi à 17 h 00 ».
 *
 * --- Pourquoi UTC et non l'heure du navigateur --------------------------
 *
 * `timeLabel` lit en UTC, parce que la Guinée y est toute l'année sans heure
 * d'été : c'est l'hypothèse de toute la grille des créneaux, écrite dans
 * `slots.ts`. Cette fonction employait `toLocaleTimeString`, donc l'heure du
 * navigateur. Sur un ordinateur réglé à Paris, l'accueil annonçait 19 h et la
 * grille 17 h pour la même séance — et c'est l'accueil qu'on croit.
 */
function quand(iso: string): string {
  const date = new Date(iso)
  const heure = timeLabel(date)

  // Le quantième en UTC, pour la même raison.
  const jourDe = (d: Date) =>
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const ecart = Math.round((jourDe(date) - jourDe(new Date())) / 86_400_000)

  if (ecart === 0) return `aujourd’hui à ${heure}`
  if (ecart === 1) return `demain à ${heure}`
  if (ecart === -1) return `hier à ${heure}`
  if (ecart > 1 && ecart < 7) return `${JOURS[date.getUTCDay()]} à ${heure}`
  return `le ${date.getUTCDate()} ${MOIS[date.getUTCMonth()]} à ${heure}`
}

const JOURS = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
]

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

/**
 * L'accueil d'une famille.
 *
 * --- Pourquoi la ligne du temps n'est pas toujours là -------------------
 *
 * Elle n'apparaît qu'à partir d'une séance réservée. Une ligne du temps vide
 * ne montre pas « zéro minute suivie » : elle montre un composant en panne.
 * Tant qu'aucune séance n'est prise, l'écran pose la seule question utile —
 * trouver un professeur.
 */
/**
 * Combien de cours la rangee de l'accueil montre.
 *
 * Nomme parce qu'il sert deux fois : ce qu'on affiche, et le nombre de
 * places sur lequel la part reservee aux nouveautes se calcule. Les deux
 * doivent etre le meme, sinon la fenetre de sept jours reserve des places
 * dans une page qui n'existe pas.
 */
const PAR_PAGE = 8

export function AccueilFamille() {
  const { session } = useSession()
  // Avant tout retour anticipé : un crochet après un `return` casse l'ordre
  // des crochets (erreur React n° 310).
  const [olympiadesVues, setOlympiadesVues] = useState(false)
  const finOlympiades = useCallback(() => setOlympiadesVues(true), [])
  // Ce que dit la chouette de l'accueil (21/12) : une seule par vue, et ce
  // qu'elle annonce ne se répète pas dans les cartes d'en dessous.
  // `undefined` tant qu'elle n'a pas choisi, `null` quand elle se tait.
  const [voix, setVoix] = useState<VoixDeLAccueil | undefined>(undefined)
  const navigate = useNavigate()
  const etat = useAsync(
    () => (session ? api.mySessions() : Promise.resolve([])),
    [session?.userId],
  )

  /*
   * Les directs du jour et le catalogue, lus separement de mes seances.
   *
   * Ils ne dependent pas du compte : un echec de l'un ne doit pas vider
   * l'accueil. `useAsync` isole chaque lecture, et chaque section decide
   * seule de ce qu'elle montre quand la sienne manque.
   */
  const directs = useAsync(() => api.liveSessions({ days: 1 }), [])
  const catalogue = useAsync(() => api.videoCourses(), [])
  /*
   * Les quiz publiés, lus à part comme les deux au-dessus.
   *
   * `serveurDisponible` : les quiz ne vivent que sur le serveur
   * EduQuali — il n'en existe aucune version hors ligne, parce que la
   * correction se fait côté serveur et nulle part ailleurs. Sans ce
   * garde, une démonstration sans serveur montrerait une section vide
   * en haut de son accueil.
   */
  const quizzes = useAsync(
    () =>
      serveurDisponible
        ? quizApi.catalogue()
        : Promise.resolve({ quizzes: [] as QuizDuCatalogue[] }),
    [],
  )
  // La classe de l'élève, pour la pertinence du classement (16/12). On lisait
  // ici les « enfants », une table supprimée depuis 0064 : deux 404 à chaque
  // accueil, et aucun cours jamais mis en avant. Son absence n'est pas une
  // panne : elle vaut « aucune classe privilégiée ».
  const maClasse = useAsync(
    () =>
      session && serveurDisponible
        ? eleveFiche.lire().catch(() => ({ levelId: null }))
        : Promise.resolve({ levelId: null }),
    [session?.userId],
  )

  // La classe en mots (27/12) : « 10e année », sur la carte de l'élève.
  const niveaux = useAsync(() => (session?.role === 'STUDENT' ? api.levels() : Promise.resolve([])), [session?.role])
  const classe = niveaux.data?.find((n) => n.id === maClasse.data?.levelId)?.name ?? null

  // Le lien de parrainage de l'élève (19/12), pour « Inviter un ami ».
  const invitation = useAsync(
    () =>
      session && serveurDisponible
        ? parrainage.lire().catch(() => null)
        : Promise.resolve(null),
    [session?.userId],
  )

  // Le classement et les points (19/12) : un accueil où chaque geste dit ce
  // qu'il rapporte. Son absence n'empêche rien d'autre de s'afficher.
  const classement = useAsync(
    () =>
      session && serveurDisponible
        ? boutique.classement().catch(() => null)
        : Promise.resolve(null),
    [session?.userId],
  )

  // Les Olympiades de l'élève, lues une fois (21/12) pour la fenêtre, pour
  // « Reprendre » et pour la chouette : chacune les lisait de son côté.
  const eleve = session?.role === 'STUDENT'
  const mesOlympiades = useAsync(
    () =>
      eleve && serveurDisponible
        ? olympiades.moi().catch(() => null)
        : Promise.resolve(null),
    [session?.userId, eleve],
  )
  const moi = mesOlympiades.loading ? undefined : (mesOlympiades.data ?? null)

  const maintenant = Date.now()
  const seances = useMemo(
    () =>
      (etat.data ?? [])
        .filter((s) => s.enrolmentStatus !== 'CANCELLED')
        .sort(
          (a, b) =>
            new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
        ),
    [etat.data],
  )

  /*
   * « En direct maintenant » : la seance a commence et n'est pas finie.
   *
   * On garde aussi celles qui commencent dans l'heure — un carrousel vide
   * la plupart du temps ne serait regarde par personne, et « dans 12 min »
   * est exactement l'information qui fait rester.
   */
  const enDirect = useMemo(() => {
    const liste = directs.data ?? []
    return liste
      .filter((seance) => {
        const debut = new Date(seance.startsAt).getTime()
        const fin = debut + seance.durationMinutes * 60_000
        return maintenant < fin && maintenant > debut - 60 * 60_000
      })
      .sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      )
      .slice(0, 8)
  }, [directs.data, maintenant])

  /*
   * Les cours, dans l'ordre.
   *
   * C'etait `liste.sort((a, b) => b.sales - a.sales)`. Une ligne, et rien de
   * faux dedans — tant que les vues ne valaient rien. Le lot 6 paie 10 000 GNF
   * pour 1 000 vues : a partir de la, un classement par popularite se nourrit
   * de lui-meme, et un cours neuf entre a zero derriere tout le monde pour
   * toujours.
   *
   * La regle vit dans `lib/classement`, avec sa jumelle Dart, et les deux
   * epreuves lisent `shared/classement/regles.json`.
   *
   * La pertinence, ici, c'est la classe des enfants suivis. Elle n'est pas
   * une colonne : elle depend de qui regarde. Une famille sans enfant
   * enregistre — un compte eleve, par exemple — donne zero partout, et le
   * classement retombe sur la popularite et la fenetre. C'est le bon defaut :
   * on ne sait rien de lui, donc on ne pretend pas savoir.
   */
  const niveauxSuivis = useMemo(() => {
    const ids = new Set<string>()
    if (maClasse.data?.levelId) ids.add(maClasse.data.levelId)
    return ids
  }, [maClasse.data])

  const populaires = useMemo(
    () =>
      classer(
        (catalogue.data ?? []).map((cours) => ({
          ...cours,
          pertinence: cours.levels.some((n) => niveauxSuivis.has(n.id)) ? 1 : 0,
          vues: cours.views,
          ventes: cours.sales,
          creeLe: cours.createdAt,
        })),
        { parPage: PAR_PAGE },
      ).slice(0, PAR_PAGE),
    [catalogue.data, niveauxSuivis],
  )

  /*
   * Un classement de zeros n'est pas un classement : tant que personne n'a
   * regarde ni achete, la section annonce ce qu'elle est vraiment.
   *
   * Les vues comptent desormais, et les ventes aussi : un cours vu cent fois
   * sans etre achete est bien « suivi ». L'un ou l'autre suffit.
   */
  const classementReel = populaires.some(
    (cours) => cours.views > 0 || cours.sales > 0,
  )

  if (etat.loading) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  const aVenir = seances.filter((s) => estAVenir(s, maintenant))
  const passees = seances
    .filter((s) => !estAVenir(s, maintenant))
    .reverse()

  const prochaine = aVenir[0]
  const derniere = passees[0]

  /*
   * La salle ouverte (21/12) : la première séance payée qu'on peut rejoindre,
   * de quinze minutes avant l'heure jusqu'à la fin prévue. La chouette le dit
   * à ce moment-là seulement : la carte « Prochaine séance » reste retirée de
   * l'accueil de l'élève.
   */
  const seanceOuverte =
    session?.role === 'STUDENT'
      ? aVenir.find(
          (s) =>
            s.enrolmentStatus === 'CONFIRMED' &&
            s.status !== 'CANCELLED' &&
            s.status !== 'DONE' &&
            ouvrable(s, maintenant) &&
            maintenant <= new Date(s.startsAt).getTime() + s.durationMinutes * 60_000,
        )
      : undefined
  const salle = seanceOuverte
    ? {
        sessionId: seanceOuverte.sessionId,
        matiere: seanceOuverte.subject?.name,
        quand: quand(seanceOuverte.startsAt),
        // « A commencé » quand le professeur a ouvert la séance, pas à
        // l'heure prévue : en retard, il rendrait la phrase fausse.
        commencee: seanceOuverte.status === 'LIVE',
      }
    : null

  /*
   * À rattraper.
   *
   * Une séance passée où il manque au moins cinq minutes et dont
   * l'enregistrement est prêt. En dessous de cinq minutes, c'est une entrée
   * un peu tardive, et en faire un rattrapage ferait d'un détail un problème.
   */
  const aRattraper = passees.filter(
    (s) =>
      s.replay === 'READY' &&
      s.minutesAttended != null &&
      s.durationMinutes - s.minutesAttended >= 5,
  )

  // Du compte créé à la première présence lue (18/12). Coché par les
  // séances elles-mêmes, jamais par un clic.
  const demarrage = etat.data ? (
    <Demarrage
      etapes={[
        { titre: 'Créer votre compte', fait: true },
        {
          titre: 'Réserver votre première séance en direct',
          fait: etat.data.some((s) => s.enrolmentStatus === 'CONFIRMED'),
          vers: '/direct',
          action: 'Voir les cours en direct',
          precision: etat.data.some((s) => s.enrolmentStatus === 'PENDING')
            ? 'Une réservation attend son paiement.'
            : undefined,
        },
        {
          titre: 'Suivre une séance en ligne',
          fait: etat.data.some((s) => (s.minutesAttended ?? 0) > 0),
          vers: '/seances',
          action: 'Mes séances',
        },
      ]}
      bravo={(i) =>
        i === 2
          ? 'Votre place est réservée. Entrez dans la salle à l’heure de la séance : votre présence s’affichera ensuite.'
          : undefined
      }
      // Inviter un ami, par WhatsApp, avec son lien de parrainage (19/12).
      pied={<InviterUnAmi lien={invitation.data?.lien} />}
      // Une seule chouette par vue : celle de l'accueil parle (ou n'a pas
      // encore choisi), celle-ci se tait.
      sansChouette={eleve && voix !== null}
    />
  ) : null

  // Les points et le rang, en tête de l'accueil (19/12).
  const chiffres = classement.data
    ? [
        { value: classement.data.moi.points, label: 'points' },
        // Le rang toujours (20/12) : « — » tant que l'élève n'est pas classé.
        {
          value: classement.data.moi.rang ? `${classement.data.moi.rang}e` : '—',
          label: 'au classement',
        },
      ]
    : undefined
  const bareme = classement.data?.bareme
  const podium = classement.data ? <Classement donnees={classement.data} /> : null

  // L'adresse de secours (une seule carte) : en tête pour un parent, plus bas pour l'élève (27/12).
  const secours = <CarteSecours eleve />

  // La session porte un nom d'affichage, pas un prenom : on prend le
  // premier mot. « Bonjour Mariama Diallo. » sonne comme un guichet.
  const prenom = (session?.displayName ?? '').trim().split(/\s+/)[0] ?? ''

  /*
   * Un seul accueil, même sans séance (20/12) : chaque carte et le graphique
   * de la dernière séance restent visibles, vides, avec ce qui les remplira.
   * Un compte neuf voyait un écran à part, sans quiz, sans cours, sans
   * présence — il ne savait pas ce que l'accueil lui montrerait.
   */
  return (
    // L'accueil a ses chouettes (celle du haut, ou celle de « Pour bien
    // commencer ») : une place payée ici se confirme par un bandeau.
    <ChouetteDejaLa.Provider value={CHOUETTE_DE_L_ACCUEIL}>
    <div className="screen stack stack--loose">
      {/* L'élève : sa carte remplace « Bonjour », les points et le rang (27/12,
          le croquis). Les anciens comptes de parents gardent leur en-tête. */}
      {eleve ? null : (
        <PageHead
          title={prenom === '' ? 'Bonjour.' : `Bonjour ${prenom}.`}
          stats={chiffres}
        />
      )}

      {/*
        Deux colonnes à partir d'un écran large, une seule sur téléphone.

        À gauche ce qu'on lit — la séance qui vient, celle qui vient d'avoir
        lieu. À droite ce sur quoi on agit : rattraper, et tout voir. Sans
        cette structure, la ligne du temps d'une heure de cours s'étirait sur
        mille quatre cents points de large, et une barre aussi longue ne se
        lit plus comme une durée.

        La colonne principale est première dans le DOM ici : c'est aussi le
        bon ordre sur un téléphone — ce qui se passe aujourd'hui avant ce
        qu'on peut rattraper.
      */}
      <div className="pagegrid">
        <div className="pagegrid__main">
          {/* La chouette (21/12) : la salle ouverte, le rang qui monte,
              l'épreuve de la semaine, le retour — une phrase vraie, ou rien.
              En tête de page : une salle ouverte est une affaire de minutes,
              et elle passait sous deux cartes sur un téléphone. */}
          {session?.role === 'STUDENT' && (
            <ChouetteDeLAccueil
              compte={session.userId}
              classement={classement.loading ? undefined : (classement.data ?? null)}
              moi={moi}
              salle={salle}
              onVoix={setVoix}
            />
          )}
          {/* Les anciens comptes de parents : l'invitation et l'adresse de secours en tête. */}
          {eleve ? null : <InvitationsEcole role="STUDENT" />}
          {eleve ? null : secours}
          {/*
            L'ordre de l'accueil (20/12), du plus urgent au moins urgent :
            reprendre ce qui est commencé, la semaine, la question du jour,
            le direct, la prochaine séance, les quiz, les cours. « Par quoi
            commencer » est parti : ses points sont dans le titre des
            sections qu'il annonçait.
          */}
          {/* L'épreuve de la semaine dite par la chouette, « Reprendre » passe
              à la suite ; tant qu'elle n'a pas choisi, la carte attend. */}
          {/*
            Le croquis du 27/12 : la carte de l'élève (nom, classe, badges,
            « Reprendre »), puis les cours disponibles, puis « Je me prépare ».
            Le reste vient ensuite.
          */}
          {session?.role === 'STUDENT' && (
            <CarteDeLEleve
              nom={session.displayName}
              classe={classe}
              moi={moi}
              epreuveDite={voix === undefined ? undefined : voix === 'epreuve'}
            />
          )}
          {/* L'invitation d'une école, juste sous la carte : elle demande une réponse. */}
          {eleve ? <InvitationsEcole role="STUDENT" /> : null}
          {session?.role === 'STUDENT' && enDirect.length > 0 ? (
            <section className="stack stack--tight">
              <h2 className="section-title">En direct</h2>
              <div className="scroller">
                {enDirect.map((seance) => (
                  <CarteDirect key={seance.id} seance={seance} maintenant={maintenant} />
                ))}
              </div>
            </section>
          ) : null}
          {session?.role === 'STUDENT' && (
            <section className="stack stack--tight" aria-label="Cours disponibles">
              <h2 className="section-title">Cours disponibles</h2>
              {populaires.length > 0 ? (
                // Petites vignettes (27/12, le croquis) : la durée dessus, le titre dessous.
                <div className="scroller scroller--compact">
                  {populaires.map((cours) => (
                    <CarteCours key={cours.id} cours={cours} />
                  ))}
                </div>
              ) : (
                <p className="muted small">Aucun cours en ligne pour l’instant. <Link to="/cours">Ouvrir la biblio</Link></p>
              )}
            </section>
          )}
          {session?.role === 'STUDENT' && (
            <section className="stack stack--tight" aria-label="Je me prépare">
              <h2 className="section-title">Je me prépare</h2>
              <div className="je-me-prepare">
                <Link className="btn btn--ghost" to="/quiz">Quiz</Link>
                <Link className="btn btn--ghost" to="/examens">Exos</Link>
                <Link className="btn btn--ghost" to="/labo">Labos</Link>
              </div>
            </section>
          )}
          {session?.role === 'STUDENT' && <MaSemaine />}
          {/*
            Deux fenêtres, l'une après l'autre (20/12) : la question des
            Olympiades d'abord, à l'approche de la saison et une seule fois ;
            puis la question du jour, qui se ferme après une bonne réponse.
          */}
          {session?.role === 'STUDENT' && <InvitationOlympiades moi={moi} onFermee={finOlympiades} />}
          {session?.role === 'STUDENT' && olympiadesVues && <QuestionDuJour />}
          {session?.role === 'STUDENT' && <ApresLaSeance />}
          {/* L'adresse de secours, plus bas pour l'élève (27/12) : utile, pas urgente. */}
          {eleve ? secours : null}
          {demarrage}

          {etat.error ? <Banner tone="ko">{etat.error}</Banner> : null}

          {/*
            Ce qui se passe maintenant, en premier : c'est perissable. Un direct
            commence dans huit minutes, ou il est passe.
          */}
          {!eleve && enDirect.length > 0 ? (
            <section className="stack stack--tight">
              <h2 className="section-title">En direct</h2>
              <div className="scroller">
                {enDirect.map((seance) => (
                  <CarteDirect
                    key={seance.id}
                    seance={seance}
                    maintenant={maintenant}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/*
            Retirées du compte de l'élève (20/12, demande du propriétaire) :
            la prochaine séance, les quiz, les cours à découvrir et la
            dernière séance. Son accueil garde ce qui le fait agir — reprendre,
            sa semaine, la question du jour, le direct, ce qu'il a à
            rattraper. Elles restent pour les anciens comptes de parents.
          */}
          {session?.role !== 'STUDENT' && (
          <>
          {/* Une lecture ratée n'est pas « aucune séance » (16/12) : on le
              disait à un élève qui en avait peut-être trois. */}
          {prochaine ? (
            <ProchaineSeance seance={prochaine} maintenant={maintenant} />
          ) : etat.error ? null : (
            <section className="stack stack--tight">
              <h2 className="section-title">
                Prochaine séance
                {bareme ? <span className="section-title__points"> · {bareme.seance} points par séance suivie</span> : null}
              </h2>
              <Card>
                <div className="stack stack--tight">
                  <strong>Aucune séance réservée</strong>
                  <p className="muted small">
                    Cherchez un cours en direct et réservez une place : elle est
                    gardée jusqu’à l’heure.
                  </p>
                  <div>
                    <Button onClick={() => navigate('/direct')}>
                      Voir les cours en direct
                    </Button>
                  </div>
                </div>
              </Card>
            </section>
          )}

          {/*
            Les quiz en premier — demande du 15/11.

            C’est la seule section de cet écran qui se joue en une minute et
            sans rendez-vous : un direct se regarde à l’heure dite, un cours
            dure, et un quiz se passe maintenant. Ce qui demande le moins
            d’engagement est ce qu’on ouvre le plus, et c’est pour cela qu’il
            passe devant ce qui est périssable.

            Une section absente plutôt que vide : `quiz_catalogue` ne rend que
            les quiz publiés et publics, donc zéro quiz veut dire qu’aucun
            professeur n’en a mis en ligne — un titre « Quiz » au-dessus du
            vide ne dirait rien à l’élève.
          */}
          <section className="stack stack--tight">
            <h2 className="section-title">
              Quiz{bareme ? <span className="section-title__points"> · {bareme.quiz} points chacun</span> : null}
            </h2>
            {(quizzes.data?.quizzes ?? []).length > 0 ? (
              <div className="scroller">
                {(quizzes.data?.quizzes ?? []).map((q) => (
                  <CarteQuiz key={q.id} quiz={q} />
                ))}
              </div>
            ) : (
              <Card>
                <p className="muted small">
                  Aucun quiz en ligne pour l’instant. En attendant,
                  entraînez-vous avec l’assistant.
                </p>
                <SEntrainerAvecLAssistant />
              </Card>
            )}
          </section>

          <section className="stack stack--tight">
            <h2 className="section-title">
              {classementReel ? 'Les cours les plus suivis' : 'Cours à découvrir'}
              {bareme ? <span className="section-title__points"> · {bareme.achat} points par cours acheté</span> : null}
            </h2>
            {populaires.length > 0 ? (
              <div className="scroller">
                {populaires.map((cours) => (
                  <CarteCours key={cours.id} cours={cours} />
                ))}
              </div>
            ) : (
              <Card>
                <p className="muted small">
                  Les cours vidéo s’afficheront ici dès qu’un professeur en
                  publie. <Link to="/cours">Ouvrir la biblio</Link>
                </p>
              </Card>
            )}
          </section>

          {/*
            La ligne du temps de la dernière séance.

            Elle répond à la question qu'un parent se pose le soir — « y
            était-il, et combien de temps ? » — sans qu'il ait à ouvrir quoi
            que ce soit. Elle n'apparaît que lorsque le serveur a compté des
            minutes : avant la séance, il n'y a rien à montrer.
          */}
          {derniere && derniere.minutesAttended != null ? (
            <DerniereSeance seance={derniere} />
          ) : etat.error ? null : (
            <DerniereSeanceVide />
          )}
          </>
          )}
        </div>

        <aside className="pagegrid__aside">
          <section className="stack stack--tight">
            <h2 className="section-title">À rattraper</h2>
            {aRattraper.length === 0 ? (
              <Card>
                <p className="muted small">Rien à rattraper.</p>
              </Card>
            ) : null}
              {/* Une absence se dit avec le moyen de la rattraper. */}
              {aRattraper.slice(0, 3).map((seance) => (
                <RowItem
                  key={seance.enrolmentId}
                  title={seance.subject?.name ?? seance.title ?? 'Cours'}
                  // « 8 minutes sont sur l'enregistrement » se coupait a
                  // « l'enregistrem… » sur un telephone. La ligne porte deja
                  // une icone de lecture : la phrase n'a pas a redire ou
                  // elles sont.
                  sub={`${
                    seance.durationMinutes - (seance.minutesAttended ?? 0)
                  } minutes à rattraper`}
                  icon="play"
                  onClick={() =>
                    navigate(`/direct/${seance.sessionId}/rediffusion`)
                  }
                />
              ))}
          </section>

          {/* Le classement est parti de l'accueil de l'élève (27/12). */}
          {eleve ? null : podium}
          <MesCoursAchetes />
        </aside>
      </div>
      {/* La carte « Réviser et découvrir » est devenue ce bouton (19/12). */}
      <AjoutRapide role={session?.role} />
    </div>
    </ChouetteDejaLa.Provider>
  )
}

/**
 * « Mes cours » : les cours vidéo achetés, comme sur le téléphone (17/12).
 * Rien ne s'affiche tant qu'il n'y en a pas : une section vide ne dirait rien.
 */
/**
 * Payer une place restée en attente (17/12). Il n'y avait aucun bouton : une
 * place dont le paiement avait échoué ou expiré restait « en attente » sans
 * chemin. Le serveur relance le paiement, ou reprend la place annulée.
 */
function PayerLaPlace({ seance }: { seance: MySession }) {
  const [ouvert, setOuvert] = useState(false)
  if (!ouvert) {
    return (
      <Button variant="ghost" onClick={() => setOuvert(true)}>
        Payer ma place
      </Button>
    )
  }
  return <EnrolForm seance={{ id: seance.sessionId, price: seance.price }} />
}

function MesCoursAchetes() {
  const navigate = useNavigate()
  const achetes = useAsync(
    () => (serveurDisponible ? mesCours.achetes().catch(() => []) : Promise.resolve([])),
    [],
  )
  const liste = achetes.data ?? []
  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Mes cours</h2>
      {liste.length === 0 ? (
        <Card>
          <p className="muted small">
            Les cours vidéo que vous achetez s’affichent ici.
          </p>
        </Card>
      ) : null}
      {liste.slice(0, 6).map((cours) => (
        // La miniature du cours à la place de l'icône (19/12).
        <button
          key={cours.id}
          type="button"
          className="rowitem"
          onClick={() => navigate(`/cours/${cours.id}/lecture`)}
        >
          <VignetteDeCours coursId={cours.id} petite />
          <span className="rowitem__body">
            <span className="rowitem__title">{cours.title}</span>
            <span className="rowitem__sub">
              {[cours.subject?.name, cours.teacherName].filter(Boolean).join(' · ')}
            </span>
          </span>
        </button>
      ))}
    </section>
  )
}


/**
 * Un professeur qui donne cours en ce moment.
 *
 * La carte dit l'etat avant le titre : « en direct » ou « dans 12 min » est
 * ce qui decide si on clique, et le sujet vient apres.
 */
/**
 * Un quiz du catalogue, dans le carrousel de l'accueil.
 *
 * Le nombre de questions et le temps total, parce que ce sont les deux
 * choses qui décident si on le commence tout de suite. « 8 questions ·
 * 80 s » se lit en un coup d’œil ; « quiz de culture générale » ne dit
 * pas si on a le temps.
 */
function CarteQuiz({ quiz }: { quiz: QuizDuCatalogue }) {
  return (
    <OuvrirUnQuiz quiz={quiz} className="card card-link">
      <div className="stack stack--tight">
        {/* Fait : le même mot et le même score que sur la liste des quiz (24/12). */}
        {quiz.passe ? (
          <Chip tone="ok">
            Fait · {quiz.passe.justes} sur {quiz.etapes}
          </Chip>
        ) : (
          <Chip>Quiz</Chip>
        )}
        <strong>{quiz.title}</strong>
        <span className="faint micro">
          {quiz.etapes} {quiz.etapes === 1 ? 'question' : 'questions'}
          {quiz.secondes > 0 ? ` · ${quiz.secondes} s` : null}
        </span>
      </div>
    </OuvrirUnQuiz>
  )
}

function CarteDirect({
  seance,
  maintenant,
}: {
  seance: LiveSession
  maintenant: number
}) {
  const debut = new Date(seance.startsAt).getTime()
  const commence = maintenant >= debut
  const minutes = Math.max(0, Math.round((debut - maintenant) / 60_000))

  return (
    // `/direct/:id` n'existe pas (16/12) : la carte menait à « Cette page
    // n'existe pas ». La grille des directs est la bonne porte.
    <Link className="card card-link" to="/direct">
      <div className="stack stack--tight">
        <div className="row row--between">
          <Chip tone={commence ? 'violette' : undefined}>
            {commence ? 'En direct' : `Dans ${minutes} min`}
          </Chip>
          {seance.seatsLeft > 0 ? (
            <span className="faint micro">{seance.seatsLeft} places</span>
          ) : (
            <span className="faint micro">Complet</span>
          )}
        </div>
        <strong>{seance.title ?? seance.subject.name}</strong>
        <span className="muted small">{seance.teacherName}</span>
        <span className="faint micro">
          {seance.subject.name} · {seance.level.name}
        </span>
      </div>
    </Link>
  )
}

/** Un cours enregistre, dans le carrousel de l'accueil : une carte vidéo. */
function CarteCours({ cours }: { cours: VideoCourse }) {
  return (
    <CarteVideo
      coursId={cours.id}
      titre={cours.title}
      auteur={cours.teacherName}
      sujet={cours.subject?.name}
      secondes={cours.totalSeconds}
      details={`${cours.chapterCount} chapitres · ${cours.videoCount} vidéos${
        cours.sales > 0 ? ` · ${cours.sales} achats` : ''
      }`}
      vers={`/cours/${cours.id}`}
    />
  )
}

/** La prochaine séance, en grand. */
function ProchaineSeance({
  seance,
  maintenant,
}: {
  seance: MySession
  maintenant: number
}) {
  const navigate = useNavigate()
  const payee = seance.enrolmentStatus === 'CONFIRMED'
  const peutEntrer = ouvrable(seance, maintenant) && payee

  return (
    <Card>
      <div className="stack">
        <div className="row row--between">
          <p className="etiquette">Prochaine séance</p>
          {seance.childName ? <Chip>{seance.childName}</Chip> : null}
        </div>

        {/*
          Pas de surlignage ici.

          Le signe marque « ce qu'il faut retenir », et ce n'est pas le nom de
          la matière — c'est l'heure, écrite juste dessous. Un surlignage posé
          sur chaque titre de carte cesse de vouloir dire quelque chose, et la
          charte n'en veut qu'un par écran.
        */}
        <h2 className="card-title">
          {seance.subject?.name ?? seance.title ?? 'Cours'}
        </h2>

        <p className="muted">
          {quand(seance.startsAt)} · {seance.durationMinutes} minutes
        </p>

        {/*
          Une réservation non payée n'est pas une place.

          Le serveur la tient le temps du paiement puis la relâche. L'écrire
          ici évite la seule mauvaise surprise possible : arriver à l'heure et
          trouver la place vendue.
        */}
        {payee ? null : (
          <>
            <Statut ton="attente" icon="clock">
              Paiement en attente — la place n’est pas encore gardée
            </Statut>
            <PayerLaPlace seance={seance} />
          </>
        )}

        {peutEntrer ? (
          <BigButton
            icon="play"
            onClick={() => navigate(`/direct/${seance.sessionId}/salle`)}
          >
            Entrer en classe
          </BigButton>
        ) : (
          <p className="muted small">
            {payee
              ? 'La salle ouvre un quart d’heure avant le début.'
              : `${gnf(seance.price)} à régler pour garder la place.`}
          </p>
        )}
      </div>
    </Card>
  )
}

/** La dernière séance suivie, et sa ligne du temps. */
/**
 * La dernière séance, avant la première (20/12) : le graphique à vide, pour
 * qu'on sache ce qu'il montrera.
 */
function DerniereSeanceVide() {
  return (
    <Card>
      <div className="stack">
        <p className="etiquette">La dernière séance</p>
        <p className="row row--baseline">
          <span className="chiffre">0</span>
          <strong>minute suivie</strong>
        </p>
        <LigneDuTemps minutesSuivies={0} minutesTotales={90} />
        <p className="muted small">
          Après votre première séance, votre présence s’affiche ici, minute par
          minute.
        </p>
      </div>
    </Card>
  )
}

function DerniereSeance({ seance }: { seance: MySession }) {
  const suivies = seance.minutesAttended ?? 0
  const qui = seance.childName ?? 'Vous'
  const verbe = seance.childName == null ? 'étiez là' : 'était là'

  return (
    <Card>
      <div className="stack">
        <p className="etiquette">La dernière séance</p>

        <p className="row row--baseline">
          <span className="chiffre">{suivies}</span>
          <strong>minutes sur {seance.durationMinutes}</strong>
        </p>

        <LigneDuTemps
          minutesSuivies={suivies}
          minutesTotales={seance.durationMinutes}
        />

        <p className="muted small">
          {suivies > 0
            ? `${qui} ${verbe} — ${quand(seance.startsAt)}.`
            : `Aucune minute comptée ${quand(seance.startsAt)}.`}
        </p>

        <Link className="btn btn--ghost" to={`/seances/${seance.sessionId}`}>
          Voir la présence
        </Link>
      </div>
    </Card>
  )
}

/**
 * Mes séances.
 *
 * --- Pourquoi une page à elle ------------------------------------------
 *
 * Cette liste vivait au bas de `/direct`, sous la grille d'une semaine
 * entière : la page publique qui sert à réserver portait aussi ce qu'on a
 * déjà payé. Deux questions sur un écran, et la seconde en bas.
 *
 * Elle montre les séances passées autant que celles à venir : sans elles,
 * une séance payée n'existe plus pour la famille dès que sa date est passée —
 * ni rediffusion, ni preuve, ni trace de l'achat.
 */
export function MesSeances() {
  const { session } = useSession()
  const etat = useAsync(
    () => (session ? api.mySessions() : Promise.resolve([])),
    [session?.userId],
  )

  if (etat.loading) {
    return (
      <div className="screen">
        <Skeleton height={96} count={4} />
      </div>
    )
  }

  const maintenant = Date.now()
  const seances = (etat.data ?? []).filter(
    (s) => s.enrolmentStatus !== 'CANCELLED',
  )
  const aVenir = seances
    .filter((s) => estAVenir(s, maintenant))
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    )
  const passees = seances
    .filter((s) => !estAVenir(s, maintenant))
    .sort(
      (a, b) =>
        new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
    )

  return (
    <div className="screen stack stack--loose">
      {/* Une rubrique « Direct » depuis le 19/12 : ses séances et la grille. */}
      <EnteteDirectEleve />

      {etat.error ? <Banner tone="ko">{etat.error}</Banner> : null}

      {seances.length === 0 ? (
        <EmptyState
          icon="clock"
          chouette="dort"
          title="Aucune séance"
          description="Vos séances passées et à venir s’afficheront ici."
          action={<AllerA vers="/direct">Voir les cours en direct</AllerA>}
        />
      ) : null}

      {aVenir.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">À venir</h2>
          {aVenir.map((seance) => (
            <CarteSeance
              key={seance.enrolmentId}
              seance={seance}
              maintenant={maintenant}
            />
          ))}
        </section>
      ) : null}

      {passees.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Passées</h2>
          {passees.map((seance) => (
            <CarteSeance
              key={seance.enrolmentId}
              seance={seance}
              maintenant={maintenant}
            />
          ))}
        </section>
      ) : null}
    </div>
  )
}

function CarteSeance({
  seance,
  maintenant,
}: {
  seance: MySession
  maintenant: number
}) {
  const navigate = useNavigate()
  const aVenir = estAVenir(seance, maintenant)
  const payee = seance.enrolmentStatus === 'CONFIRMED'
  const suivies = seance.minutesAttended

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{seance.subject?.name ?? seance.title ?? 'Cours'}</strong>
          {seance.childName ? <Chip>{seance.childName}</Chip> : null}
        </div>

        <p className="muted small">
          {quand(seance.startsAt)} · {seance.durationMinutes} minutes
        </p>

        {/*
          Les minutes suivies, sur une séance passée.

          Un total sans la barre serait un bulletin ; la barre dit quand. Et
          le chiffre ne vient avec aucun commentaire : ni « assidu », ni
          « insuffisant ».
        */}
        {!aVenir && suivies != null ? (
          <div className="stack stack--tight">
            <p className="row row--baseline">
              <span className="chiffre chiffre--petit">{suivies}</span>
              <span className="muted">
                minutes sur {seance.durationMinutes}
              </span>
            </p>
            <LigneDuTemps
              minutesSuivies={suivies}
              minutesTotales={seance.durationMinutes}
            />
          </div>
        ) : null}

        {/*
          Un seul bouton par carte.

          « La preuve de présence » et « Revoir » côte à côte ne tenaient pas
          sur une largeur de téléphone : le premier passait sur deux lignes et
          le second flottait à côté. L'écran de preuve propose déjà la
          rediffusion en second bouton — la garder ici la faisait exister deux
          fois, et c'est elle qui sautait en premier à l'œil alors qu'elle
          répond à une autre question.
        */}
        <div className="row">
          {aVenir ? (
            ouvrable(seance, maintenant) && payee ? (
              <Button
                onClick={() => navigate(`/direct/${seance.sessionId}/salle`)}
              >
                Entrer en classe
              </Button>
            ) : (
              <div className="stack stack--tight">
                <Statut ton={payee ? 'ok' : 'attente'} icon="clock">
                  {payee ? 'Place gardée' : 'Paiement en attente'}
                </Statut>
                {payee ? null : <PayerLaPlace seance={seance} />}
              </div>
            )
          ) : (
            <Button
              block
              variant="ghost"
              onClick={() => navigate(`/seances/${seance.sessionId}`)}
            >
              Voir la présence
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
