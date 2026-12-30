import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import {
  coursVideo,
  eleveFiche,
  examens,
  labo,
  mesCours,
  quiz as quizApi,
  boutique,
  olympiades,
  parrainage,
  progression,
  serveurDisponible,
  type AvancementDUnCours,
  type ExamenBlanc,
  type QuizDuCatalogue,
} from '../api/server'
import { AjoutRapide } from '../components/AjoutRapide'
import { InviterUnAmi } from '../components/Recompenses'
import { QuestionDuJour } from '../components/QuestionDuJour'
import { ApresLaSeance } from '../components/ApresLaSeance'
import { InvitationOlympiades } from '../components/InvitationOlympiades'
import { ChouetteDeLAccueil, type VoixDeLAccueil } from '../components/ChouetteDeLAccueil'
import type { MySession, VideoCourse } from '../api/types'
import { useSession } from '../app/session'
import { LigneDuTemps, Statut, gnf } from '../components/kit'
import { VignetteDeCours } from '../components/Vignette'
import { MotifDeMatiere } from '../components/Motif'
import { EnteteDirectEleve } from '../components/EnteteEleve'
import { InvitationsEcole } from '../components/Invitations'
import {
  Banner,
  Button,
  Card,
  Chip,
  Dialogue,
  EmptyState,
  Icon,
  Progress,
  Skeleton,
  type IconName,
} from '../components/ui'
import { classer } from '../lib/classement'
import { timeLabel } from '../lib/slots'
import { useAsync } from '../lib/useAsync'
import { CarteDeLEleve } from '../components/CarteDeLEleve'
import { ChouetteDejaLa, EnrolForm } from './Live'
import { Demarrage } from '../components/Demarrage'
import { AllerA } from '../components/ActionVide'
import { TuileIcone, type TonDeTuile } from '../components/Kpi'
import { Creneau, SeptJours, jourCourt, minuitUTC } from '../components/Agenda'
import { dernierCours } from '../components/Reprendre'
import { codeARejoindre } from './Rejoindre'
import { prixDuCours } from '../lib/format'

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
 * Combien de cours la rangee de l'accueil montre.
 *
 * Nomme parce qu'il sert deux fois : ce qu'on affiche, et le nombre de
 * places sur lequel la part reservee aux nouveautes se calcule. Les deux
 * doivent etre le meme, sinon la fenetre de sept jours reserve des places
 * dans une page qui n'existe pas.
 */
const PAR_PAGE = 6

const JOUR = 86_400_000

/** « Demain à 17 h 00 » : `quand`, avec sa majuscule, pour une pastille. */
const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1)

/**
 * L'accueil de l'élève.
 *
 * --- La forme du 27/12 au soir ---------------------------------------------
 *
 * Le croquis du matin avait vidé l'accueil ; le soir, le propriétaire le
 * trouve plat et vide, et demande de grandes cartes rangées, sur le modèle
 * des applications de cours les plus utilisées. Une seule question par
 * carte, dans cet ordre sur un téléphone :
 *
 *   1. la carte de l'élève — qui il est, et trois chiffres à lui ;
 *   2. « Maintenant » — la séance qui vient, en violette, avec son seul bouton ;
 *   3. « Je me prépare » — quiz, examens blancs, labos, chacun avec son état ;
 *   4. ses séances — la bande des sept jours, puis les suivantes ;
 *   5. « Continuer » — ce qui est commencé : un examen, un cours, une absence ;
 *   6. les cours de sa classe, avec leur image ;
 *   7. ses cours achetés, et « Pour bien commencer » tant qu'il reste une étape.
 *
 * Sur un ordinateur, deux colonnes : ce qu'on parcourt à gauche, ce qui est
 * à lui à droite. Toujours sans « Bonjour », sans points ni classement, et
 * l'adresse de secours est partie dans le Profil.
 *
 * Il n'existe plus de compte de parent (`role` ne connaît que l'élève, le
 * professeur, l'école et l'équipe) : cet écran est celui de l'élève.
 */
export function AccueilFamille() {
  const { session } = useSession()
  const allerA = useNavigate()
  // Venu par le lien d'une classe, le nouvel élève y revient après son
  // inscription (28/12) : sa demande n'est pas encore partie.
  useEffect(() => {
    const code = session?.role === 'STUDENT' ? codeARejoindre() : null
    if (code) allerA(`/rejoindre/${encodeURIComponent(code)}`, { replace: true })
  }, [session?.role, allerA])
  // Avant tout retour anticipé : un crochet après un `return` casse l'ordre
  // des crochets (erreur React n° 310).
  const [olympiadesVues, setOlympiadesVues] = useState(false)
  // Les invitations qui attendent (30/12) : la Question du jour ne s'ouvre pas par-dessus.
  const [invitationsEnAttente, setInvitationsEnAttente] = useState<number | null>(null)
  const finOlympiades = useCallback(() => setOlympiadesVues(true), [])
  // Ce que dit la chouette de l'accueil (21/12) : une seule par vue, et ce
  // qu'elle annonce ne se répète pas dans les cartes d'en dessous.
  // `undefined` tant qu'elle n'a pas choisi, `null` quand elle se tait.
  const [voix, setVoix] = useState<VoixDeLAccueil | undefined>(undefined)
  const etat = useAsync(
    () => (session ? api.mySessions() : Promise.resolve([])),
    [session?.userId],
  )

  /*
   * Ce que l'accueil lit à côté de mes séances, chacun séparément : un échec
   * de l'un ne vide pas l'écran, et chaque carte décide seule de ce qu'elle
   * montre quand sa lecture manque.
   *
   * `serveurDisponible` : quiz, examens, défis et progression ne vivent que
   * sur le serveur EduQuali, sans version hors ligne.
   */
  const directs = useAsync(() => api.liveSessions({ days: 1 }), [])
  const catalogue = useAsync(() => api.videoCourses(), [])
  const quizzes = useAsync(
    () =>
      serveurDisponible
        ? quizApi.catalogue()
        : Promise.resolve({ quizzes: [] as QuizDuCatalogue[] }),
    [],
  )
  // La classe de l'élève, pour la pertinence du classement (16/12). Son
  // absence n'est pas une panne : elle vaut « aucune classe privilégiée ».
  const maClasse = useAsync(
    () =>
      session && serveurDisponible
        ? eleveFiche.lire().catch(() => ({ levelId: null }))
        : Promise.resolve({ levelId: null }),
    [session?.userId],
  )
  // La classe en mots : « 10e année », sur la carte de l'élève.
  const niveaux = useAsync(() => (session?.role === 'STUDENT' ? api.levels() : Promise.resolve([])), [session?.role])
  const classe = niveaux.data?.find((n) => n.id === maClasse.data?.levelId)?.name ?? null
  // Le lien de parrainage (19/12), pour « Inviter un ami ».
  const invitation = useAsync(
    () => (session && serveurDisponible ? parrainage.lire().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )
  // Le classement ne s'affiche plus ici (27/12) : la chouette le lit pour
  // dire un rang qui monte, et c'est tout.
  const classement = useAsync(
    () => (session && serveurDisponible ? boutique.classement().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )
  // Les Olympiades de l'élève, lues une fois (21/12) pour la fenêtre, pour
  // « Continuer » et pour la chouette.
  const eleve = session?.role === 'STUDENT'
  const mesOlympiades = useAsync(
    () =>
      eleve && serveurDisponible
        ? olympiades.moi().catch(() => null)
        : Promise.resolve(null),
    [session?.userId, eleve],
  )
  const moi = mesOlympiades.loading ? undefined : (mesOlympiades.data ?? null)
  // Les trois chiffres de la carte (série, objectif, badges).
  const suivi = useAsync(
    () => (session && serveurDisponible ? progression.lire().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )
  // L'examen commencé, et ce qu'il reste à passer.
  const lesExamens = useAsync(
    () => (session && serveurDisponible ? examens.liste().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )
  // Les défis du labo réussis, comptés par le serveur.
  const defis = useAsync(
    () => (session && serveurDisponible ? labo.faits().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )
  // Ce qu'il a vu de chaque cours vidéo (27/12, migration 0118).
  const avancement = useAsync(
    () => (session && serveurDisponible ? coursVideo.avancement().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )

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
   * Les cours, dans l'ordre.
   *
   * La regle vit dans `lib/classement`, avec sa jumelle Dart, et les deux
   * epreuves lisent `shared/classement/regles.json`. La pertinence, ici,
   * c'est la classe de l'eleve ; sans elle, le classement retombe sur la
   * popularite et la fenetre des nouveautes.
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

  const parCours = useMemo(
    () => new Map((avancement.data?.cours ?? []).map((a) => [a.coursId, a])),
    [avancement.data],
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

  /*
   * La salle ouverte (21/12) : la première séance payée qu'on peut rejoindre,
   * de quinze minutes avant l'heure jusqu'à la fin prévue. Depuis le 27/12 au
   * soir, c'est la carte « Maintenant » qui la montre, avec son bouton ; la
   * chouette n'a plus à le redire.
   */
  const seanceOuverte = aVenir.find(
    (s) =>
      s.enrolmentStatus === 'CONFIRMED' &&
      s.status !== 'CANCELLED' &&
      s.status !== 'DONE' &&
      ouvrable(s, maintenant) &&
      maintenant <= new Date(s.startsAt).getTime() + s.durationMinutes * 60_000,
  )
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

  // La séance de la carte « Maintenant » : celle dont la salle est ouverte,
  // sinon la prochaine qui n'est pas finie.
  const vedette =
    seanceOuverte ??
    aVenir.find((s) => Date.parse(s.startsAt) + s.durationMinutes * 60_000 > maintenant)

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

  // Le temps suivi depuis lundi (UTC, comme toute la grille).
  const lundi = minuitUTC(maintenant) - ((new Date(maintenant).getUTCDay() + 6) % 7) * JOUR
  const minutesSemaine = etat.data
    ? seances
        .filter((s) => Date.parse(s.startsAt) >= lundi && Date.parse(s.startsAt) <= maintenant)
        .reduce((total, s) => total + (s.minutesAttended ?? 0), 0)
    : undefined

  /*
   * « Continuer » : ce qui est commencé, dans l'ordre de l'urgence. Un
   * examen dont le chronomètre tourne, l'épreuve de la semaine (sauf si la
   * chouette vient de l'annoncer), le dernier cours vidéo ouvert, puis les
   * séances à rattraper. Trois cartes au plus.
   */
  const examenEnCours = lesExamens.data?.examens.find((e) => e.commence && !e.termine)
  const epreuve =
    voix !== undefined && voix !== 'epreuve' && moi?.epreuve && !moi.epreuve.faite ? moi.epreuve : null
  const local = dernierCours()
  const recent = avancement.data?.cours[0]
  const cours = recent
    ? { id: recent.coursId, titre: recent.titre, sujet: recent.sujet, vues: recent.vues, total: recent.total }
    : local
      ? { id: local.id, titre: local.titre, sujet: null, ...vuesDe(parCours.get(local.id)) }
      : null

  const aSuivre: ASuivre[] = []
  if (examenEnCours) {
    const minutes = Math.ceil((examenEnCours.secondesRestantes ?? 0) / 60)
    aSuivre.push({
      cle: `examen-${examenEnCours.id}`,
      genre: 'Examen blanc',
      etat: 'En cours',
      titre: examenEnCours.titre,
      image: <ImageDeMatiere sujet={examenEnCours.titre} />,
      avance: (
        <Progress
          value={examenEnCours.etapes > 0 ? examenEnCours.repondues / examenEnCours.etapes : 0}
          label={`${examenEnCours.repondues} questions répondues sur ${examenEnCours.etapes}`}
        />
      ),
      detail: `Question ${Math.min(examenEnCours.repondues + 1, examenEnCours.etapes)} sur ${examenEnCours.etapes} · ${minutes} min restantes`,
      action: 'Reprendre l’examen',
      vers: `/examens/${encodeURIComponent(examenEnCours.id)}`,
    })
  }
  if (epreuve) {
    aSuivre.push({
      cle: `epreuve-${epreuve.quizId}`,
      genre: 'Épreuve de la semaine',
      titre: epreuve.titre,
      image: <ImageDeMatiere sujet={epreuve.titre} />,
      detail: 'Les Olympiades EduQuali',
      action: 'Passer l’épreuve',
      vers: `/quiz/${encodeURIComponent(epreuve.quizId)}`,
    })
  }
  if (cours) {
    aSuivre.push({
      cle: `cours-${cours.id}`,
      genre: 'Cours vidéo',
      titre: cours.titre,
      image: <VignetteDeCours coursId={cours.id} sujet={cours.sujet} />,
      avance:
        cours.total > 0 ? (
          <Progress value={cours.vues / cours.total} label={`${cours.vues} vidéos vues sur ${cours.total}`} />
        ) : undefined,
      detail:
        cours.total > 0
          ? `${cours.vues} vidéo${cours.vues > 1 ? 's' : ''} sur ${cours.total}`
          : 'Ouvert récemment',
      action: 'Reprendre le cours',
      vers: `/cours/${encodeURIComponent(cours.id)}/lecture`,
    })
  }
  for (const seance of aRattraper.slice(0, 2)) {
    const suivies = seance.minutesAttended ?? 0
    const manque = seance.durationMinutes - suivies
    const matiere = seance.subject?.name ?? seance.title ?? 'Cours'
    aSuivre.push({
      cle: `rattraper-${seance.enrolmentId}`,
      genre: 'À rattraper',
      titre: `${matiere} · ${dateCourte(seance.startsAt)}`,
      image: <ImageDeMatiere sujet={matiere} />,
      // Une absence se dit avec le moyen de la rattraper. Une barre simple :
      // les repères de minutes de la ligne du temps se chevauchaient dans
      // une carte de 200 px.
      avance: <Progress value={suivies / seance.durationMinutes} label={`${suivies} minutes suivies sur ${seance.durationMinutes}`} />,
      detail: `${suivies} minutes sur ${seance.durationMinutes}`,
      action: `Revoir les ${manque} minutes`,
      vers: `/direct/${seance.sessionId}/rediffusion`,
    })
  }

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

  return (
    // L'accueil a sa chouette : une place payée ici se confirme par un bandeau.
    <ChouetteDejaLa.Provider value={CHOUETTE_DE_L_ACCUEIL}>
      {/* La bande violette foncée en haut, pour l'élève seulement (lot 8) :
          sa carte se pose à cheval dessus. */}
      <div className={eleve ? 'screen tb tb--bande' : 'screen tb'}>
        <CarteDeLEleve
          nom={session?.displayName ?? ''}
          classe={classe}
          ecole={maClasse.data && 'ecole' in maClasse.data ? (maClasse.data.ecole ?? null) : null}
          progression={suivi.loading ? undefined : suivi.data}
          minutesSemaine={minutesSemaine}
        />
        {/* L'invitation d'une école, juste sous la carte : elle demande une réponse. */}
        <InvitationsEcole role="STUDENT" onCompte={setInvitationsEnAttente} />
        {/* La chouette (21/12) : le rang qui monte, l'épreuve de la semaine,
            le retour — une phrase vraie, ou rien. La salle ouverte est dite
            par la carte « Maintenant ». */}
        {eleve && session ? (
          <ChouetteDeLAccueil
            compte={session.userId}
            classement={classement.loading ? undefined : (classement.data ?? null)}
            moi={moi}
            salle={null}
            onVoix={setVoix}
          />
        ) : null}
        {etat.error ? <Banner tone="ko" onReessayer={etat.reload}>{etat.error}</Banner> : null}

        <div className="tb-grille">
          <div className="tb-principale">
            {/* Une lecture ratée n'est pas « aucune séance » (16/12) : le
                bandeau d'erreur parle, la carte se tait. */}
            {etat.error ? null : (
              <Maintenant
                seance={vedette}
                commencee={Boolean(salle?.commencee)}
                directsDuJour={(directs.data ?? []).length}
                maintenant={maintenant}
              />
            )}
            <ApresLaSeance />
            <JeMePrepare
              quizzes={quizzes.loading ? undefined : (quizzes.data?.quizzes ?? [])}
              examens={lesExamens.loading ? undefined : (lesExamens.data?.examens ?? null)}
              defis={defis.loading ? undefined : (defis.data?.faits ?? null)}
            />
            <Continuer items={aSuivre} />
            <PourVotreClasse
              cours={populaires}
              titre={maClasse.data?.levelId ? 'Pour votre classe' : 'Cours à découvrir'}
              maintenant={maintenant}
            />
          </div>

          <aside className="tb-cote">
            {etat.error ? null : (
              <AgendaEleve seances={aVenir} vedette={vedette} maintenant={maintenant} />
            )}
            {/*
              Deux fenêtres, l'une après l'autre (20/12) : la question des
              Olympiades d'abord, à l'approche de la saison et une seule fois ;
              puis la question du jour, qui laisse une petite carte ici quand
              on la ferme avant la fin.
            */}
            {eleve ? <InvitationOlympiades moi={moi} onFermee={finOlympiades} /> : null}
            {eleve && olympiadesVues ? <QuestionDuJour ouvrirSeule={invitationsEnAttente === 0} /> : null}
            <MesCoursAchetes avancement={parCours} />
            {demarrage}
          </aside>
        </div>
        {/* La carte « Réviser et découvrir » est devenue ce bouton (19/12). */}
        <AjoutRapide role={session?.role} />
      </div>
    </ChouetteDejaLa.Provider>
  )
}

/** Les vidéos vues d'un cours, ou zéro sur zéro quand le serveur n'en sait rien. */
function vuesDe(a: AvancementDUnCours | undefined): { vues: number; total: number } {
  return a ? { vues: a.vues, total: a.total } : { vues: 0, total: 0 }
}

/** « 22 déc. » : la date d'une séance passée, en titre de carte. */
function dateCourte(iso: string): string {
  const d = new Date(iso)
  return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`
}

/** Le dessin d'une matière, à la place et à la taille d'une miniature. */
function ImageDeMatiere({ sujet }: { sujet?: string | null }) {
  return (
    <span className="vignette">
      <span className="vignette__defaut" aria-hidden="true">
        <MotifDeMatiere sujet={sujet} className="vignette__motif" />
      </span>
    </span>
  )
}

/**
 * « Maintenant » : la séance qui vient, en grand.
 *
 * Elle avait été retirée de l'accueil de l'élève le 20/12, la chouette
 * annonçant la salle ouverte. Le 27/12 au soir, elle revient en tête, en
 * violette, avec le dessin de sa matière au tableau : c'est la première
 * chose qu'on cherche en ouvrant l'application, et la seule qui se joue à la
 * minute. Un seul bouton : entrer, ou payer la place.
 */
function Maintenant({
  seance,
  commencee,
  directsDuJour,
  maintenant,
}: {
  seance?: MySession
  commencee: boolean
  directsDuJour: number
  maintenant: number
}) {
  const navigate = useNavigate()

  if (!seance) {
    return (
      <section className="maintenant tb-o1" aria-label="Prochaine séance">
        <div className="maintenant__texte">
          <p className="maintenant__sur">Cours en direct</p>
          <h2 className="maintenant__titre">Aucune séance réservée</h2>
          <p className="maintenant__detail">
            {directsDuJour > 0
              ? `${directsDuJour} cours en direct aujourd’hui, avec un professeur vérifié.`
              : 'Des cours en direct, avec un professeur vérifié.'}
          </p>
          <div className="maintenant__actions">
            <Link className="btn btn--sur-violette" to="/direct">
              Voir les cours en direct
            </Link>
          </div>
        </div>
        <TableauNoir sujet={null} />
      </section>
    )
  }

  const debut = Date.parse(seance.startsAt)
  const fin = debut + seance.durationMinutes * 60_000
  const payee = seance.enrolmentStatus === 'CONFIRMED'
  const peutEntrer = payee && ouvrable(seance, maintenant)
  const dans = Math.round((debut - maintenant) / 60_000)
  const etiquette =
    commencee || seance.status === 'LIVE'
      ? 'En direct'
      : dans > 0 && dans <= 60
        ? `Dans ${dans} min`
        : majuscule(quand(seance.startsAt))
  const matiere = seance.subject?.name ?? seance.title ?? 'Cours'

  return (
    <section className="maintenant tb-o1" aria-label="Prochaine séance">
      <div className="maintenant__texte">
        <span className="maintenant__quand">{etiquette}</span>
        <p className="maintenant__sur">
          Séance en direct{seance.level ? ` · ${seance.level.name}` : ''}
        </p>
        <h2 className="maintenant__titre">
          {matiere}
          {seance.title && seance.title !== matiere ? (
            <span className="maintenant__sous-titre">{seance.title}</span>
          ) : null}
        </h2>
        <ul className="maintenant__meta">
          <li>
            <Icon name="clock" size={18} />
            {timeLabel(new Date(debut))} – {timeLabel(new Date(fin))}
          </li>
          <li>
            <Icon name={payee ? 'check' : 'wallet'} size={18} />
            {payee ? 'Place gardée' : 'Paiement en attente'}
          </li>
        </ul>
        <div className="maintenant__actions">
          {peutEntrer ? (
            <button
              type="button"
              className="btn btn--sur-violette"
              onClick={() => navigate(`/direct/${seance.sessionId}/salle`)}
            >
              <Icon name="play" size={18} />
              Entrer dans la salle
            </button>
          ) : payee ? (
            <span className="maintenant__note">
              La salle ouvre à {timeLabel(new Date(debut - 15 * 60_000))}.
            </span>
          ) : (
            <PayerLaPlace seance={seance} surViolette />
          )}
        </div>
      </div>
      <TableauNoir sujet={seance.subject?.name ?? seance.title} />
    </section>
  )
}

/** Le tableau de la classe, et le dessin de la matière dessus. */
function TableauNoir({ sujet }: { sujet?: string | null }) {
  return (
    <span className="maintenant__tableau" aria-hidden="true">
      <MotifDeMatiere sujet={sujet} className="maintenant__motif" />
    </span>
  )
}

/**
 * « Je me prépare » : trois grandes tuiles, chacune avec son état.
 *
 * Trois boutons « Quiz · Exos · Labos » ne disaient pas s'il y avait quelque
 * chose à faire. Chaque tuile dit maintenant ce qui l'attend, compté par le
 * serveur : les quiz pas encore faits, l'examen commencé et son temps, les
 * défis du labo réussis.
 */
function JeMePrepare({
  quizzes,
  examens: liste,
  defis,
}: {
  quizzes?: QuizDuCatalogue[]
  examens?: ExamenBlanc[] | null
  defis?: string[] | null
}) {
  const aFaire = quizzes?.filter((q) => !q.passe).length ?? 0
  const enCours = liste?.find((e) => e.commence && !e.termine)
  const ouverts = liste?.filter((e) => !e.termine).length ?? 0
  const reussis = defis?.length ?? 0

  const tuiles: { vers: string; titre: string; icone: IconName; ton: TonDeTuile; detail: string }[] = [
    {
      vers: '/quiz',
      titre: 'Quiz',
      icone: 'clipboard',
      ton: 'violette',
      detail:
        quizzes === undefined
          ? '…'
          : quizzes.length === 0
            ? 'Bientôt en ligne'
            : aFaire > 0
              ? `${aFaire} à faire`
              : 'Tous faits',
    },
    {
      vers: '/examens',
      titre: 'Examens blancs',
      icone: 'clock',
      ton: 'violette',
      detail:
        liste === undefined
          ? '…'
          : enCours
            ? `1 en cours · ${Math.ceil((enCours.secondesRestantes ?? 0) / 60)} min`
            : ouverts > 0
              ? `${ouverts} à passer`
              : 'Bientôt en ligne',
    },
    {
      vers: '/labo',
      titre: 'Labos',
      icone: 'flask',
      ton: 'violette',
      detail:
        defis === undefined
          ? '…'
          : reussis > 0
            ? `${reussis} défi${reussis > 1 ? 's' : ''} réussi${reussis > 1 ? 's' : ''}`
            : 'Des expériences à faire',
    },
  ]

  return (
    <section className="tb-section tb-o3" aria-labelledby="je-me-prepare">
      <h2 id="je-me-prepare" className="tb-section__titre">Je me prépare</h2>
      <div className="je-me-prepare">
        {tuiles.map((t) => (
          <Link key={t.vers} className="tuile-preparer" data-ton={t.ton} to={t.vers}>
            <TuileIcone icone={t.icone} ton={t.ton} />
            <strong className="tuile-preparer__titre">{t.titre}</strong>
            <span className="tuile-preparer__detail">{t.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Une chose commencée, en carte. */
interface ASuivre {
  cle: string
  genre: string
  etat?: string
  titre: string
  image: ReactNode
  avance?: ReactNode
  detail: string
  action: string
  vers: string
}

/**
 * « Continuer » : ce qui est commencé, une carte par chose (27/12, soir).
 *
 * Elle remplace « Reprendre », une ligne qui ne montrait qu'une chose, et la
 * colonne « À rattraper ». Visible même vide : on sait ce qui s'y affichera.
 */
function Continuer({ items }: { items: ASuivre[] }) {
  return (
    <section className="tb-section tb-o5" aria-labelledby="continuer">
      <h2 id="continuer" className="tb-section__titre">Continuer</h2>
      {items.length === 0 ? (
        <Card>
          <div className="vide-court">
            <p className="muted small">
              Rien à reprendre pour l’instant. Un examen, un cours ou une séance
              commencés s’afficheront ici.
            </p>
            <AllerA vers="/quiz" second>Faire un quiz</AllerA>
          </div>
        </Card>
      ) : (
        <div className="rangee-cartes">
          {items.slice(0, 3).map((item) => (
            <Link key={item.cle} className="carte-suivre" to={item.vers}>
              <span className="carte-suivre__image">
                {item.image}
                {item.etat ? <span className="carte-suivre__etat">{item.etat}</span> : null}
              </span>
              <span className="carte-suivre__genre">{item.genre}</span>
              <strong className="carte-suivre__titre">{item.titre}</strong>
              {item.avance}
              <span className="carte-suivre__detail">{item.detail}</span>
              <span className="carte-suivre__action">{item.action}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * Les cours de sa classe, en cartes à image (27/12, soir) : la miniature et
 * la durée, le titre sur deux lignes, le professeur et les chapitres, le prix
 * et les achats. Six au plus : trois par rangée sur un ordinateur, une rangée
 * qui défile sur un téléphone.
 */
function PourVotreClasse({
  cours,
  titre,
  maintenant,
}: {
  cours: VideoCourse[]
  titre: string
  maintenant: number
}) {
  return (
    <section className="tb-section tb-o7" aria-labelledby="pour-votre-classe">
      <div className="tb-section__tete">
        <h2 id="pour-votre-classe" className="tb-section__titre">{titre}</h2>
        <Link className="small" to="/cours">
          Toute la biblio
        </Link>
      </div>
      {cours.length === 0 ? (
        <Card>
          <div className="vide-court">
            <p className="muted small">Aucun cours en ligne pour l’instant.</p>
            <AllerA vers="/cours" second>Ouvrir la biblio</AllerA>
          </div>
        </Card>
      ) : (
        <div className="rangee-cartes rangee-cartes--catalogue">
          {cours.map((c) => (
            <CarteCours key={c.id} cours={c} nouveau={maintenant - Date.parse(c.createdAt) < 7 * JOUR} />
          ))}
        </div>
      )}
    </section>
  )
}

/** Un cours enregistré, en carte à image. */
function CarteCours({ cours, nouveau }: { cours: VideoCourse; nouveau: boolean }) {
  return (
    <Link className="carte-cours" to={`/cours/${cours.id}`}>
      <span className="carte-suivre__image">
        <VignetteDeCours coursId={cours.id} sujet={cours.subject?.name} secondes={cours.totalSeconds} />
        {nouveau ? <span className="carte-suivre__etat">Nouveau</span> : null}
      </span>
      <strong className="carte-suivre__titre">{cours.title}</strong>
      <span className="carte-suivre__detail">
        {[cours.teacherName, cours.chapterCount > 0 ? `${cours.chapterCount} chapitre${cours.chapterCount > 1 ? 's' : ''}` : null]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <span className="carte-cours__prix">
        {prixDuCours(cours.price)}
        {cours.sales > 0 ? (
          <span className="muted small">
            {cours.sales} achat{cours.sales > 1 ? 's' : ''}
          </span>
        ) : null}
      </span>
    </Link>
  )
}

/**
 * Ses séances : la bande des sept jours, puis les suivantes (27/12, soir).
 * La séance de la carte « Maintenant » ne s'y répète pas.
 */
function AgendaEleve({
  seances,
  vedette,
  maintenant,
}: {
  seances: MySession[]
  vedette?: MySession
  maintenant: number
}) {
  const ensuite = seances.filter((s) => s !== vedette).slice(0, 3)
  return (
    <section className="card tb-carte tb-o4" aria-labelledby="mes-seances">
      <div className="tb-carte__tete">
        <h2 id="mes-seances" className="tb-carte__titre">Mes séances</h2>
        <Link className="small" to="/seances">
          Tout voir
        </Link>
      </div>
      <SeptJours instants={seances.map((s) => Date.parse(s.startsAt))} maintenant={maintenant} />
      {ensuite.length > 0 ? (
        <>
          <p className="etiquette">Ensuite</p>
          <ul className="agenda">
            {ensuite.map((s) => {
              const payee = s.enrolmentStatus === 'CONFIRMED'
              return (
                <Creneau key={s.enrolmentId} jour={jourCourt(s.startsAt, maintenant)} heure={timeLabel(new Date(s.startsAt))} matiere={s.subject?.name ?? s.title}>
                  <strong>{s.subject?.name ?? s.title ?? 'Cours'}</strong>
                  <span className="muted small">
                    {[s.level?.name, `${s.durationMinutes} min`].filter(Boolean).join(' · ')}
                  </span>
                  <span className="agenda-ligne__bas">
                    <Statut ton={payee ? 'ok' : 'attente'} icon={payee ? 'check' : 'clock'}>
                      {payee ? 'Place gardée' : 'Paiement en attente'}
                    </Statut>
                    {payee ? null : <PayerLaPlace seance={s} />}
                  </span>
                </Creneau>
              )
            })}
          </ul>
        </>
      ) : (
        <div className="vide-court">
          <p className="muted small">
            {vedette ? 'Aucune autre séance réservée.' : 'Rien de prévu cette semaine.'}
          </p>
          <AllerA vers="/direct" second>Voir les cours en direct</AllerA>
        </div>
      )}
    </section>
  )
}

/**
 * Payer une place restée en attente (17/12). Le serveur relance le paiement,
 * ou reprend la place annulée. Le montant est dans le bouton, et le
 * formulaire s'ouvre en fenêtre (27/12) : il cassait la carte qui le portait.
 */
function PayerLaPlace({ seance, surViolette = false }: { seance: MySession; surViolette?: boolean }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button
        type="button"
        className={surViolette ? 'btn btn--sur-violette' : 'btn btn--ghost'}
        onClick={() => setOuvert(true)}
      >
        Payer {gnf(seance.price)}
      </button>
      {ouvert ? (
        <Dialogue titre="Payer votre place" onFermer={() => setOuvert(false)}>
          <EnrolForm seance={{ id: seance.sessionId, price: seance.price }} />
        </Dialogue>
      ) : null}
    </>
  )
}

/**
 * « Mes cours » : les cours vidéo achetés (17/12), et depuis le 27/12 ce qui
 * en a été vu, compté par le serveur sur tous les appareils.
 */
function MesCoursAchetes({ avancement }: { avancement: Map<string, AvancementDUnCours> }) {
  const navigate = useNavigate()
  const achetes = useAsync(
    () => (serveurDisponible ? mesCours.achetes().catch(() => []) : Promise.resolve([])),
    [],
  )
  const liste = achetes.data ?? []
  return (
    <section className="card tb-carte tb-o8" aria-labelledby="mes-cours">
      <div className="tb-carte__tete">
        <h2 id="mes-cours" className="tb-carte__titre">Mes cours</h2>
      </div>
      {liste.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">Les cours vidéo que vous achetez s’affichent ici.</p>
          <AllerA vers="/cours" second>Voir la biblio</AllerA>
        </div>
      ) : (
        <ul className="tb-lignes">
          {liste.slice(0, 4).map((cours) => {
            const a = avancement.get(cours.id)
            return (
              <li key={cours.id}>
                <button
                  type="button"
                  className="tb-ligne"
                  onClick={() => navigate(`/cours/${cours.id}/lecture`)}
                >
                  <VignetteDeCours coursId={cours.id} sujet={cours.subject?.name} petite />
                  <span className="tb-ligne__corps">
                    <span className="tb-ligne__titre">{cours.title}</span>
                    <span className="tb-ligne__sous">
                      {a && a.total > 0
                        ? `${a.vues} vidéo${a.vues > 1 ? 's' : ''} vue${a.vues > 1 ? 's' : ''} sur ${a.total}`
                        : [cours.subject?.name, cours.teacherName].filter(Boolean).join(' · ')}
                    </span>
                    {a && a.total > 0 ? (
                      <Progress value={a.vues / a.total} label={`${cours.title} : ${a.vues} vidéos vues sur ${a.total}`} />
                    ) : null}
                  </span>
                  <Icon name="chevron" size={18} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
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

      {etat.error ? <Banner tone="ko" onReessayer={etat.reload}>{etat.error}</Banner> : null}

      {seances.length === 0 ? (
        <EmptyState
          icon="clock"
          chouette="dort"
          title="Aucune séance réservée"
          description="Vos séances passées et à venir s’afficheront ici."
          action={<AllerA vers="/direct">Trouver une séance en direct</AllerA>}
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
