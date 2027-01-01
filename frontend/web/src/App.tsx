import { Suspense, lazy, useState, useCallback, useEffect } from 'react'
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom'
import { isMockBackend } from './api/mode'
import { useQuizAFaire } from './lib/quizAFaire'
import { useSession } from './app/session'
import { useCouleurDeMarque, useMarque } from './app/marque'
import { useAsync } from './lib/useAsync'
import { Chouette } from './components/Chouette'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Icon } from './components/ui'
import {
  Accueil,
  PageEcoles,
  PageEnseignants,
  PageEleves,
  PageParents,
} from './screens/Accueil'
import { PiedDuSite } from './site/PiedDuSite'
import { Tarifs } from './site/Tarifs'
import { LiensDuSite } from './site/LiensDuSite'
import { MenuDuSite } from './site/MenuDuSite'
import { BandeauHorsLigne } from './components/BandeauHorsLigne'
import { BarreAnnuler } from './components/BarreAnnuler'
import { SidebarSimple } from '@phosphor-icons/react/dist/csr/SidebarSimple'
import type { Session } from './api/types'
import type { Role } from './onboarding/spec'

/*
 * Decoupage du bundle (§5 du code_skill) : seul l'accueil est charge
 * d'emblee. Les autres ecrans arrivent a la demande — sur un reseau 3G, ce
 * que l'on ne telecharge pas est la seule optimisation qui compte vraiment.
 */
const Discover = lazy(() =>
  import('./screens/Discover').then((m) => ({ default: m.Discover })),
)
/*
 * Ce qui ne sert qu'à un compte, ou qu'à qui se connecte, arrive aussi à la
 * demande (18/12). Importés d'emblée, ces modules tiraient l'API et le client
 * Supabase dans le premier paquet : 543 Ko pour lire la page d'accueil.
 */
const Login = lazy(() =>
  import('./screens/Auth').then((m) => ({ default: m.Login })),
)
const Completer = lazy(() =>
  import('./onboarding/Completer').then((m) => ({ default: m.Completer })),
)
const Essentiel = lazy(() =>
  import('./onboarding/Completer').then((m) => ({ default: m.Essentiel })),
)
const PopUpCompte = lazy(() =>
  import('./onboarding/Completer').then((m) => ({ default: m.PopUpCompte })),
)
// Le menu du compte (25/12) : il lit les non-lus au serveur, donc il arrive
// à la demande, comme la cloche qu'il remplace.
const MenuDuCompte = lazy(() =>
  import('./components/MenuDuCompte').then((m) => ({ default: m.MenuDuCompte })),
)
const PresenceBanner = lazy(() =>
  import('./components/PresenceBanner').then((m) => ({ default: m.PresenceBanner })),
)
const RelanceEssai = lazy(() =>
  import('./components/RelanceEssai').then((m) => ({ default: m.RelanceEssai })),
)
const Signup = lazy(() =>
  import('./onboarding/Signup').then((m) => ({ default: m.Signup })),
)
const Offers = lazy(() =>
  import('./screens/Offers').then((m) => ({ default: m.Offers })),
)
const OfferDetail = lazy(() =>
  import('./screens/Offers').then((m) => ({ default: m.OfferDetail })),
)
const Formules = lazy(() =>
  import('./screens/Formules').then((m) => ({ default: m.Formules })),
)
const Profile = lazy(() =>
  import('./screens/Profile').then((m) => ({ default: m.Profile })),
)
const Applications = lazy(() =>
  import('./screens/Profile').then((m) => ({ default: m.Applications })),
)
const Tests = lazy(() =>
  import('./screens/Tests').then((m) => ({ default: m.Tests })),
)
const Schools = lazy(() =>
  import('./screens/Schools').then((m) => ({ default: m.Schools })),
)
const Teachers = lazy(() =>
  import('./screens/Teachers').then((m) => ({ default: m.Teachers })),
)
const Guide = lazy(() =>
  import('./screens/Guide').then((m) => ({ default: m.Guide })),
)
const LiveGrid = lazy(() =>
  import('./screens/Live').then((m) => ({ default: m.LiveGrid })),
)
const Notifications = lazy(() =>
  import('./screens/Notifications').then((m) => ({ default: m.Notifications })),
)
// Le profil d'un élève qui demande à rejoindre une classe (20/12).
const DemandeDeGroupe = lazy(() =>
  import('./screens/DemandeDeGroupe').then((m) => ({ default: m.DemandeDeGroupe })),
)
const LiveRoom = lazy(() =>
  import('./screens/Room').then((m) => ({ default: m.LiveRoom })),
)
/*
 * La rediffusion est chargée à part, comme la salle : elle n'a besoin d'aucune
 * bibliothèque (le lecteur vient de Cloudflare Stream dans un `iframe`), mais un visiteur
 * qui parcourt le catalogue n'a aucune raison d'en télécharger le code.
 */
const Replay = lazy(() =>
  import('./screens/Replay').then((m) => ({ default: m.Replay })),
)
const LiveCourseForm = lazy(() =>
  import('./screens/Live').then((m) => ({ default: m.LiveCourseForm })),
)
// L'onglet « Cours » (28/12) : les cours de 10e à lire, leurs exercices.
const Lecons = lazy(() => import('./screens/Lecons').then((m) => ({ default: m.Lecons })))
const LeconChapitre = lazy(() => import('./screens/Lecons').then((m) => ({ default: m.LeconChapitre })))
const LeconExercices = lazy(() => import('./screens/Lecons').then((m) => ({ default: m.LeconExercices })))
const CoursEcritEditeur = lazy(() =>
  import('./screens/CoursEcritEditeur').then((m) => ({ default: m.CoursEcritEditeur })),
)
const Courses = lazy(() =>
  import('./screens/Courses').then((m) => ({ default: m.Courses })),
)
const CourseDetail = lazy(() =>
  import('./screens/Courses').then((m) => ({ default: m.CourseDetail })),
)
const TeacherDetail = lazy(() =>
  import('./screens/Teachers').then((m) => ({ default: m.TeacherDetail })),
)
const SchoolDetail = lazy(() =>
  import('./screens/Schools').then((m) => ({ default: m.SchoolDetail })),
)
const TestRunner = lazy(() =>
  import('./screens/Tests').then((m) => ({ default: m.TestRunner })),
)

/*
 * Les ecrans ouverts le 11/10. Tous charges a la demande, comme les autres :
 * sur un reseau 3G, ce que l'on ne telecharge pas est la seule optimisation
 * qui compte vraiment.
 */
const Dashboard = lazy(() =>
  import('./screens/Dashboard').then((m) => ({ default: m.Dashboard })),
)
const Messages = lazy(() =>
  import('./screens/Messages').then((m) => ({ default: m.Messages })),
)
const Roster = lazy(() =>
  import('./screens/Roster').then((m) => ({ default: m.Roster })),
)
// L'ecole, ses professeurs, ses eleves (lot 4).
const Recruter = lazy(() =>
  import('./screens/Recruter').then((m) => ({ default: m.Recruter })),
)
const Classe = lazy(() =>
  import('./screens/Classe').then((m) => ({ default: m.Classe })),
)
// La supervision et l'exploitation ont quitté le site le 23/12 : elles vivent
// sur le panneau de l'équipe (`admin.eduquali.com`, `src/admin`). Ici, il ne
// reste qu'une page qui y mène.
const VersLePanneau = lazy(() =>
  import('./admin/VersLePanneau').then((m) => ({ default: m.VersLePanneau })),
)
const Dossier = lazy(() =>
  import('./screens/Dossier').then((m) => ({ default: m.Dossier })),
)
const Revenue = lazy(() =>
  import('./screens/Revenue').then((m) => ({ default: m.Revenue })),
)
const Tutoring = lazy(() =>
  import('./screens/Tutoring').then((m) => ({ default: m.Tutoring })),
)
const Assistant = lazy(() =>
  import('./screens/Assistant').then((m) => ({ default: m.Assistant })),
)
const Shop = lazy(() =>
  import('./screens/Shop').then((m) => ({ default: m.Shop })),
)
/*
 * Les ecrans d'une famille, ouverts le 17/10.
 *
 * Un parent ou un eleve connecte arrivait sur `/professeurs` — l'annuaire que
 * voit un visiteur. Ses seances existaient, au bas de `/direct`, sous une
 * grille d'une semaine entiere ; et la preuve de presence, servie par
 * `GET /live/sessions/:id/presence` depuis le 12/10, n'avait aucun ecran.
 */
const AccueilFamille = lazy(() =>
  import('./screens/Famille').then((m) => ({ default: m.AccueilFamille })),
)
const MesSeances = lazy(() =>
  import('./screens/Famille').then((m) => ({ default: m.MesSeances })),
)
const Contact = lazy(() =>
  import('./screens/Legal').then((m) => ({ default: m.Contact })),
)
// La mesure du réseau (31/12) : une page qu'on envoie par lien aux élèves.
const Mesure = lazy(() =>
  import('./site/Mesure').then((m) => ({ default: m.Mesure })),
)
const MentionsLegales = lazy(() =>
  import('./screens/Legal').then((m) => ({ default: m.MentionsLegales })),
)
const EcranSecours = lazy(() =>
  import('./screens/Secours').then((m) => ({ default: m.EcranSecours })),
)
const CandidaturesEcole = lazy(() =>
  import('./screens/Recrutement').then((m) => ({ default: m.CandidaturesEcole })),
)
const TableauEcole = lazy(() =>
  import('./screens/Ecole').then((m) => ({ default: m.TableauEcole })),
)
const PresenceEcole = lazy(() =>
  import('./screens/Ecole').then((m) => ({ default: m.PresenceEcole })),
)
const Presence = lazy(() =>
  import('./screens/Presence').then((m) => ({ default: m.Presence })),
)
/*
 * Les concours, ouverts le 17/10.
 *
 * Les quatre routes du serveur existent depuis la migration 0024 et
 * l'application Android a son ecran. Le site n'en avait aucun : un eleve
 * sans telephone Android voyait une boutique ou depenser des points, sans
 * la moitie des moyens d'en gagner.
 */
// La série du 20/12 : examens blancs, rapport aux parents, Olympiades.
const ExamensBlancs = lazy(() =>
  import('./screens/Examens').then((m) => ({ default: m.ExamensBlancs })),
)
const PasserExamen = lazy(() =>
  import('./screens/Examens').then((m) => ({ default: m.PasserExamen })),
)
const PageOlympiades = lazy(() =>
  import('./site/Olympiades').then((m) => ({ default: m.PageOlympiades })),
)
// Les laboratoires (21/12) : l'onglet des comptes, et la page publique.
const Labo = lazy(() => import('./screens/Labo').then((m) => ({ default: m.Labo })))
// Les fiches d'un cours (21/12) : la Biblio de l'élève, rayon « Mes fiches ».
const MesFiches = lazy(() => import('./screens/MesFiches').then((m) => ({ default: m.MesFiches })))
const FichesRangees = lazy(() =>
  import('./screens/MesFiches').then((m) => ({ default: m.FichesRangees })),
)
const PageLaboratoires = lazy(() =>
  import('./site/Laboratoires').then((m) => ({ default: m.PageLaboratoires })),
)
// Toutes les fonctionnalités, une page (28/12, soir).
const PageFonctionnalites = lazy(() =>
  import('./site/Fonctionnalites').then((m) => ({ default: m.Fonctionnalites })),
)
const NouvelExamen = lazy(() =>
  import('./screens/Examens').then((m) => ({ default: m.NouvelExamen })),
)
const RapportEleve = lazy(() =>
  import('./screens/Rapport').then((m) => ({ default: m.RapportEleve })),
)
const RapportParent = lazy(() =>
  import('./screens/Rapport').then((m) => ({ default: m.RapportParent })),
)
const MesOlympiades = lazy(() =>
  import('./screens/MesOlympiades').then((m) => ({ default: m.MesOlympiades })),
)
const SalonRecrutement = lazy(() =>
  import('./screens/SalonRecrutement').then((m) => ({ default: m.SalonRecrutement })),
)
const MesSalons = lazy(() =>
  import('./screens/SalonRecrutement').then((m) => ({ default: m.MesSalons })),
)
const ClasseEcole = lazy(() =>
  import('./screens/ClasseEcole').then((m) => ({ default: m.ClasseEcole })),
)
// Les élèves de l'établissement, rangés par classes (28/12).
// « Mon école » et « Mon établissement » (28/12).
const MonEcole = lazy(() =>
  import('./screens/MonEcole').then((m) => ({ default: m.MonEcole })),
)
const MonEtablissement = lazy(() =>
  import('./screens/MonEcole').then((m) => ({ default: m.MonEtablissement })),
)
// Le lien d'une classe, vu de l'élève (28/12) : public, avant tout compte.
const Rejoindre = lazy(() =>
  import('./screens/Rejoindre').then((m) => ({ default: m.Rejoindre })),
)
// La fiche d'un élève pour son école (27/12) : ses cours, son temps suivi, ses quiz.
// L'espace de l'établissement, réorganisé (29/12, lot 4).
const ProfesseursDeLEtablissement = lazy(() =>
  import('./screens/EspaceEtablissement').then((m) => ({ default: m.ProfesseursDeLEtablissement })),
)
const ElevesDeLEtablissement = lazy(() =>
  import('./screens/EspaceEtablissement').then((m) => ({ default: m.ElevesDeLEtablissement })),
)
const VideosDeLEtablissement = lazy(() =>
  import('./screens/EspaceEtablissement').then((m) => ({ default: m.VideosDeLEtablissement })),
)
// Les services aux établissements (29/12, lot 5).
const AttestationsDeLEtablissement = lazy(() =>
  import('./screens/ServicesEtablissement').then((m) => ({ default: m.AttestationsDeLEtablissement })),
)
const ServicesDeLEtablissement = lazy(() =>
  import('./screens/ServicesEtablissement').then((m) => ({ default: m.ServicesDeLEtablissement })),
)
const PaiementsDesApprenants = lazy(() =>
  import('./screens/ServicesEtablissement').then((m) => ({ default: m.PaiementsDesApprenants })),
)
const VerifierAttestation = lazy(() =>
  import('./screens/VerifierAttestation').then((m) => ({ default: m.VerifierAttestation })),
)
const FicheEleve = lazy(() =>
  import('./screens/FicheEleve').then((m) => ({ default: m.FicheEleve })),
)
// Un labo à soi, ouvert par l'élève (lot 3).
const LaboPerso = lazy(() => import('./screens/LaboPerso').then((m) => ({ default: m.LaboPerso })))
// Le Studio IA du professeur (28/12, lot 2).
const Studio = lazy(() => import('./screens/Studio').then((m) => ({ default: m.Studio })))
// Après la publication d'un cours en direct (28/12).
const CoursPublie = lazy(() =>
  import('./screens/CoursEnDirect').then((m) => ({ default: m.CoursPublie })),
)
const ModifierLeCours = lazy(() =>
  import('./screens/CoursEnDirect').then((m) => ({ default: m.ModifierLeCours })),
)
const MesSeancesProf = lazy(() =>
  import('./screens/MesSeancesProf').then((m) => ({ default: m.MesSeancesProf })),
)
/*
 * L'exploitation, ouverte le 17/10.
 *
 * Deux files se remplissaient sans que personne puisse y repondre : les
 * retraits des professeurs et les lots de la boutique. On y repondait dans
 * l'editeur SQL de Supabase — a la main, sans trace, avec la cle de service
 * ouverte dans un onglet.
 */
/*
 * Lire un cours video achete, ouvert le 17/10.
 *
 * `/videos/:itemId/url` etait servie depuis le premier jour et le site ne
 * l'appelait jamais : un eleve pouvait **acheter** un cours sur le web et
 * n'avait aucun moyen de le regarder.
 */
const CoursePlayer = lazy(() =>
  import('./screens/CoursePlayer').then((m) => ({ default: m.CoursePlayer })),
)
/*
 * Les mises en avant d'un etablissement, ouvertes le 17/10.
 *
 * La table existe depuis la migration 0006 et l'application Android a son
 * onglet. Le site n'avait rien : une ecole inscrite depuis un navigateur ne
 * pouvait ni publier une annonce ni savoir combien de familles l'avaient
 * vue — c'est-a-dire ni acheter de la visibilite, ni la mesurer.
 */
const Promotions = lazy(() =>
  import('./screens/Promotions').then((m) => ({ default: m.Promotions })),
)
// La facture imprimable d'une annonce (28/12, 0121).
const FactureDeLEcole = lazy(() =>
  import('./screens/Promotions').then((m) => ({ default: m.FactureDeLEcole })),
)
/*
 * Ce qu'un professeur declare enseigner, ouvert le 17/10.
 *
 * `/teacher/competences` existait depuis le premier jour et le site ne
 * l'appelait jamais : un professeur inscrit depuis un navigateur deposait
 * son diplome, passait le test — et n'apparaissait dans aucune recherche,
 * puisqu'une famille cherche par matiere et par niveau.
 */
const Configuration = lazy(() =>
  import('./screens/Configuration').then((m) => ({
    default: m.Configuration,
  })),
)
const Competences = lazy(() =>
  import('./screens/Competences').then((m) => ({ default: m.Competences })),
)

const MesCours = lazy(() =>
  import('./screens/CourseStudio').then((m) => ({ default: m.MesCours })),
)
const NouveauCours = lazy(() =>
  import('./screens/CourseStudio').then((m) => ({ default: m.NouveauCours })),
)
const ContenuCours = lazy(() =>
  import('./screens/CourseStudio').then((m) => ({ default: m.ContenuCours })),
)

// Les quiz (lot 13, 30/10). Six ecrans dans un fichier, comme le studio de
// cours : ils partagent leurs types et leur appel au serveur, et les separer
// en six fichiers ferait six imports croises pour rien.
const TypesDeQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.TypesDeQuiz })),
)
const NouveauQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.NouveauQuiz })),
)
const LancerQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.LancerQuiz })),
)
const PasserQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.PasserQuiz })),
)
const MesQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.MesQuiz })),
)
const GererQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.GererQuiz })),
)
const QuizGratuits = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.QuizGratuits })),
)
const MonResultatDeQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.MonResultatDeQuiz })),
)
const ResultatsQuiz = lazy(() =>
  import('./screens/Quiz').then((m) => ({ default: m.ResultatsQuiz })),
)

/** Ossature de l'application et routage. */
export default function App() {
  const { session, ready } = useSession()
  const location = useLocation()

  if (!ready) return <div className="screen" />

  // Le parcours d'inscription occupe l'ecran entier : ni barre d'onglets ni
  // en-tete ne doivent distraire de la question posee.
  // L'adresse de secours est la derniere question de l'inscription : la
  // barre de navigation y ferait croire qu'on est deja arrive.
  /*
   * L'accueil d'un compte neuf (25/12, demande du propriétaire : « lors de
   * l'onboarding, cacher le bouton Nav et les autres actions Menu ») : les
   * écrans essentiels, « votre compte est prêt » et « compléter mon profil »
   * passent eux aussi en plein écran. Chacun porte sa sortie (« Plus tard »,
   * « Continuer », le retour à l'accueil).
   */
  const isFlow =
    location.pathname.startsWith('/inscription')
    || ['/profil/secours', '/profil/essentiel', '/profil/compte-pret', '/profil/completer'].includes(location.pathname)

  /*
   * Les ecrans de lecture passent en plein ecran sur un ordinateur (08/11).
   *
   * Un lecteur video, une rediffusion et une salle de direct n'ont pas
   * besoin du rail : on y vient pour regarder, pas pour naviguer, et la
   * largeur rendue a l'image vaut mieux que huit onglets qu'on ne lira pas.
   * C'est la forme attendue d'un lecteur sur un bureau.
   *
   * --- Verifie avant de retirer la navigation --------------------------
   *
   * Cacher le rail enleve le seul chemin de sortie, sauf si l'ecran porte
   * le sien. Les trois l'ont : `CoursePlayer` et `Replay` ont un `AppBar
   * onBack`, et la salle a un bouton « Quitter » explicite — plus
   * « Terminer la seance » pour le professeur. Sans cela, on enfermait
   * quelqu'un au milieu d'un cours.
   *
   * Une liste nommee plutot qu'une expression sur le chemin : `lecture.tsx`
   * ou `/salle-des-profs` tomberaient dans un test de suffixe sans qu'on
   * l'ait voulu, et `plein-ecran.test.ts` verifie que les trois routes de
   * lecture sont bien celles-ci.
   */
  /*
   * Un quiz ou un examen blanc en cours (lot 3, 25/12) : ni barre ni menu.
   * Un chronomètre tourne, et un toucher sur un onglet faisait quitter le
   * quiz sans le vouloir. Les deux écrans portent leur sortie : la croix du
   * quiz, et « Quitter » sur l'examen. Pour un compte seulement : un
   * visiteur sur `/quiz/:id` lit une invitation, et garde son en-tête.
   */
  const enPassage =
    Boolean(session)
    && (/^\/quiz\/[^/]+(\/essai)?$/.test(location.pathname)
      && !['/quiz/types', '/quiz/nouveau', '/quiz/mes-quiz'].includes(location.pathname)
      || (/^\/examens\/[^/]+$/.test(location.pathname) && location.pathname !== '/examens/nouveau'))

  const isFocus = enPassage || ['/salle', '/rediffusion', '/lecture'].some((fin) =>
    location.pathname.endsWith(fin),
  )

  /*
   * --- La barre latérale se replie (12/12) ------------------------------
   *
   * L'état vit ICI et non dans `TopBar`, parce que c'est l'ossature qui
   * doit reprendre la place : `.topbar` est **dans** `.shell`, pas à côté,
   * donc aucun sélecteur frère ne peut faire bouger la marge. Lever l'état
   * d'un cran coûte un `prop` et évite de dépendre de `:has()`.
   *
   * Le choix est gardé dans le navigateur : quelqu'un qui replie veut de la
   * place, pas la reprendre à chaque page. `localStorage` peut lever en
   * navigation privée, d'où le `try`.
   */
  /*
   * Repliee par defaut.
   *
   * Elle s'ouvrait : la page s'ouvrait donc sur une barre de 256 px, son
   * aplat et ses sept icones, avant qu'on ait rien demande. Un menu est une
   * reponse a une question qu'on n'a pas encore posee — ce qu'on veut voir
   * en arrivant, c'est la page.
   *
   * Repliee, il ne reste que le bouton : pas de rail, pas d'aplat, pas
   * d'icones. Le choix se retient d'une page a l'autre, donc qui ouvre le
   * menu le garde ouvert.
   */
  const [repliee, setRepliee] = useState(() => {
    try {
      const garde = localStorage.getItem('barre-repliee')
      return garde === null ? true : garde === '1'
    } catch {
      return true
    }
  })

  const basculer = () => {
    setRepliee((avant) => {
      const apres = !avant
      try {
        localStorage.setItem('barre-repliee', apres ? '1' : '0')
      } catch {
        // Le pli ne se retient pas, il fonctionne quand même.
      }
      return apres
    })
  }

  /*
   * --- Un visiteur n'a pas d'onglets (12/12) ----------------------------
   *
   * La barre portait quatre onglets publics — Professeurs, À domicile,
   * Direct, Cours — a quelqu'un qui n'a pas de compte. Demande du
   * proprietaire : « je veux juste la landing page ».
   *
   * Ce n'est pas qu'une question de gout. Ces quatre onglets proposent
   * quatre chemins a quelqu'un qui n'en a encore choisi aucun, et ils
   * poussent hors de l'ecran le seul geste que la page prepare : creer un
   * compte. Un visiteur voit donc l'enseigne et deux boutons, rien d'autre.
   *
   * Les routes restent servies : `/professeurs` et `/cours` sont publiques
   * et un lien partage doit continuer de s'ouvrir. On cesse seulement de
   * les mettre en avant.
   */
  const visiteur = !session

  /** Les destinations du role, partagees par le rail et la barre basse. */
  const onglets: readonly Onglet[] = session
    ? (TABS_BY_ROLE[session.role] ?? TABS_BY_ROLE.TEACHER)
    : PUBLIC_TABS

  return (
    <div
      className={[
        'shell',
        isFocus ? 'shell--plein' : '',
        visiteur ? 'shell--public' : '',
        !visiteur && repliee ? 'shell--repliee' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>

      {/* La barre est le premier element de la page, dans le DOM comme a
          l'ecran. Elle etait derniere et remontait par `order: -1` : l'ordre
          de tabulation ne suivait donc pas l'ordre visuel, et un visiteur au
          clavier traversait toute la page avant d'atteindre la navigation. */}
      {isFlow || isFocus ? null : visiteur ? (
        <EnTetePublic />
      ) : (
        <TopBar repliee={repliee} onPlier={basculer} />
      )}

      {/*
        La mise en garde vit dans l'ossature, et non sur l'accueil seul.
        Depuis le 02/10, les listes sont publiques : on arrive directement sur
        `/etablissements` par un lien, et on y lisait des annonces d'ecoles
        reelles — avec des offres inventees — sans qu'un mot dise que ce sont
        des donnees de demonstration.
      */}
      {/* Hors ligne : ce que l'écran montre, et de quand cela date (25/12). */}
      {visiteur ? null : <BandeauHorsLigne />}
      {/* « Annuler » pendant cinq secondes après un geste qui détruit (lot 6). */}
      {visiteur ? null : <BarreAnnuler />}

      {isMockBackend ? (
        <p className="demo-note" role="status">
          Données de démonstration : aucun serveur n’est connecté. Les
          professeurs, écoles et annonces affichés sont fictifs.
        </p>
      ) : null}

      {/*
        « Fatoumata suit Mathématiques — en direct depuis 23 min ».

        Dans l'ossature et non sur une page : un parent qui veut savoir si son
        enfant est en cours ne va pas chercher un écran, il regarde là où il est
        déjà. Le composant ne rend rien quand personne ne suit de cours, donc il
        ne coûte rien aux autres comptes.
      */}
      {/* Un visiteur ne suit aucun cours : la bannière interrogeait pourtant
          le serveur toutes les trente secondes pour lui (18/12). */}
      {visiteur ? null : (
        <Suspense fallback={null}>
          <PresenceBanner />
        </Suspense>
      )}

      {/*
        Le rappel de fin d'essai : une fois par jour, les dix derniers jours.
        Ni pendant un parcours ni dans une salle — on n'interrompt pas un
        cours pour parler d'abonnement —, et pas sur la page des formules, où
        il enverrait vers l'endroit où l'on est déjà.
      */}
      {!visiteur
      && !isFlow
      && !isFocus
      && !location.pathname.startsWith('/formules') ? (
        <Suspense fallback={null}>
          <RelanceEssai />
        </Suspense>
      ) : null}

      <main id="contenu">
        <EnHautAChaquePage />
        <ErrorBoundary>
          <Suspense fallback={<ScreenFallback />}>
            <Routes>
              <Route
                path="/"
                element={
                  session ? (
                    // Chaque role sur son propre ecran. Un professeur
                    // arrivait sur `/offres` (corrige le 11/10), une famille
                    // sur `/professeurs` — l'annuaire d'un visiteur, pour
                    // quelqu'un qui a deja paye.
                    <Navigate to={accueilDe(session.role)} replace />
                  ) : (
                    <Accueil />
                  )
                }
              />
              {/* Publique : on regarde avant d'ouvrir un compte. Une
                  session ouverte peut la parcourir aussi — elle a les
                  memes raisons de chercher. */}
              <Route path="/recherche" element={<Discover />} />
              <Route path="/connexion" element={<Login />} />
              {/* Le lien d'une classe (28/12) : l'école et la classe d'abord, le compte ensuite. */}
              <Route path="/rejoindre/:code" element={<Rejoindre />} />
              {/*
                Les trois pages soeurs de l'accueil : une par lecteur. Une
                session ouverte peut les lire aussi — un professeur montre
                la page des parents a une famille.
              */}
              {/* Le choix « élève ou parent » a perdu son onglet le 28/12 et sa
                  dernière porte avec la démo (30/12) : l'adresse mène aux élèves. */}
              <Route path="/eleves-et-parents" element={<Navigate to="/eleves" replace />} />
              <Route path="/tarifs" element={<Tarifs />} />
              {/* Les Olympiades EduQuali (20/12), publiques. */}
              <Route path="/olympiades" element={<PageOlympiades />} />
              {/* Les laboratoires, publics : on les essaie sans compte (21/12). */}
              <Route path="/laboratoires" element={<PageLaboratoires />} />
              <Route path="/fonctionnalites" element={<PageFonctionnalites />} />
              <Route path="/eleves" element={<PageEleves />} />
              <Route path="/parents" element={<PageParents />} />
              <Route path="/ecoles" element={<PageEcoles />} />
              {/* Les cabinets ont rejoint la page des écoles le 31/12 : une
                  seule page « Écoles et cabinets ». L'adresse y mène encore. */}
              <Route path="/cabinets" element={<Navigate to="/ecoles" replace />} />
              {/* Vérifier une attestation, sans compte (lot 5). */}
              <Route path="/attestation" element={<VerifierAttestation />} />
              <Route path="/attestation/:numero" element={<VerifierAttestation />} />
              <Route path="/enseignants" element={<PageEnseignants />} />
              {/* La page des professeurs est la première depuis le 19/12 :
                  l'ancienne adresse y mène encore. */}
              <Route path="/enseigner" element={<Navigate to="/" replace />} />
              {/* Publiques : on les lit avant d'ouvrir un compte. */}
              <Route path="/contact" element={<Contact />} />
              {/* Le rapport de la semaine, lu par un parent sans compte. */}
              <Route path="/r/:jeton" element={<RapportParent />} />
              <Route path="/mentions-legales" element={<MentionsLegales />} />
              {/* Publique, sans compte : un élève l'ouvre depuis un lien (31/12). */}
              <Route path="/mesure" element={<Mesure />} />
              <Route path="/inscription" element={<SignupRoute />} />
              {/* Entrees directes : le lien « Publier une offre » saute la
                  decouverte et le choix du profil. */}
              <Route
                path="/inscription/etablissement"
                element={<SignupRoute presetRole="INSTITUTION" />}
              />
              <Route
                path="/inscription/enseignant"
                element={<SignupRoute presetRole="TEACHER" />}
              />
              <Route
                path="/inscription/eleve"
                element={<SignupRoute presetRole="STUDENT" />}
              />
              {/* Le parent ouvre le compte de son enfant : meme compte
                  eleve, et un ecran qui le lui dit (19/12). */}
              <Route
                path="/inscription/parent"
                element={<SignupRoute presetRole="STUDENT" presetCarte="FAMILY_PARENT" />}
              />

              {/*
                Publiques. Derriere une authentification, ces listes
                demandaient de s'inscrire pour savoir s'il y avait une raison
                de s'inscrire. RLS l'autorise cote serveur depuis la
                migration 0009.

                Cette justification citait l'application : « l'accueil promet
                deja que le compte n'est reclame qu'au moment de contacter
                quelqu'un ». Ce n'est plus vrai depuis le 23/10 — la porte du
                telephone se ferme, et le gratuit remplace la flanerie.

                Le site reste ouvert, et pour sa propre raison : c'est par lui
                qu'on trouve le produit. Une page que personne ne peut lire
                n'est indexee par personne et ne se partage pas, et un lien
                vers une liste vide ne convainc rien. L'application, elle,
                n'est installee que par quelqu'un qui a deja decide — la
                question n'y est pas la meme.

                Ce qu'elles ne montrent pas, et ne doivent jamais montrer :
                le telephone, le courriel et les documents. Ils ne circulent
                qu'apres mise en relation (§30), et c'est RLS qui le tient.
              */}
              <Route path="/offres" element={<Offers />} />
              <Route path="/offres/:id" element={<OfferDetail />} />
              <Route path="/etablissements" element={<Schools />} />
              <Route path="/etablissements/:id" element={<SchoolDetail />} />
              <Route path="/professeurs" element={<Teachers />} />
              <Route path="/professeurs/:id" element={<TeacherDetail />} />
              {/* Le programme d'un cours est public : on doit savoir ce qu'on
                  achete. La lecture, elle, vit dans l'application. */}
              {/* La grille des cours en direct est publique : on consulte
                  un emploi du temps avant d'ouvrir un compte. Ouvrir un cours,
                  en revanche, demande une fiche enseignant — l'ecran le dit. */}
              <Route path="/direct" element={<LiveGrid />} />
              <Route
                path="/direct/nouveau"
                element={<Guard><LiveCourseForm /></Guard>}
              />
              <Route
                path="/direct/publie"
                element={<Guard><CoursPublie /></Guard>}
              />
              <Route path="/studio" element={<Guard><Studio /></Guard>} />
              <Route path="/labo/perso/:id" element={<LaboPerso />} />
              <Route
                path="/direct/cours/:id/modifier"
                element={<Guard><ModifierLeCours /></Guard>}
              />
              {/* La salle est gardee : le serveur refusera de toute facon un
                  jeton a qui n'est pas inscrit, mais envoyer un visiteur sur un
                  ecran qui echoue vaut moins que l'envoyer se connecter. */}
              <Route
                path="/direct/:id/salle"
                element={<Guard><LiveRoom /></Guard>}
              />
              {/* Gardée pour la même raison : le serveur ne signera pas
                  l'adresse du lecteur à qui n'a pas payé la séance, et envoyer
                  un visiteur sur un écran qui échoue vaut moins que l'envoyer se
                  connecter. */}
              <Route
                path="/direct/:id/rediffusion"
                element={<Guard><Replay /></Guard>}
              />

              <Route path="/cours" element={<Courses />} />
              <Route path="/cours/:id" element={<CourseDetail />} />
              {/* Gardee : le sommaire d'un cours achete ne se lit qu'avec
                  une session, et RLS rend une liste vide a qui n'a pas
                  paye. */}
              <Route
                path="/cours/:id/lecture"
                element={<Guard><CoursePlayer /></Guard>}
              />

              {/* Ce qui appartient a un compte le reste : candidatures,
                  tests notes, profil. */}
              {/* Le catalogue des tests est public ; le passage reste garde,
                  et l'ecran lui-meme refuse de commencer quand le backend ne
                  sait pas corriger. */}
              <Route path="/tests" element={<Tests />} />

              <Route path="/candidatures" element={<Guard><Candidatures /></Guard>} />
              <Route path="/tests/:id" element={<Guard><TestRunner /></Guard>} />
              <Route path="/profil" element={<Guard><Profile /></Guard>} />
              {/* Les formules : là où mène le mur de fin d'essai, et où
                  l'on prend ou renouvelle une formule. */}
              <Route path="/formules" element={<Guard><Formules /></Guard>} />

              {/*
                Les neuf ecrans ouverts le 11/10.

                `/domicile` est publique : une famille cherche un repetiteur
                avant d'ouvrir un compte, exactement comme elle parcourt la
                liste des professeurs. Les autres sont gardees — elles ne
                montrent que ce qui appartient au compte.
              */}
              <Route path="/domicile" element={<Tutoring />} />

              <Route path="/tableau" element={<Guard><Tableau /></Guard>} />
              <Route path="/presence" element={<Guard><PresenceEcole /></Guard>} />
              {/*
                Deux chemins plutot qu'un ecran qui se dedouble selon le role :
                un professeur et une famille n'ont ni la meme question ni le
                meme code, et `/tableau` ferait telecharger le tableau du
                professeur a une famille pour ne jamais l'afficher.
              */}
              <Route
                path="/accueil"
                element={<Guard><AccueilFamille /></Guard>}
              />
              <Route path="/messages" element={<Guard><Messages /></Guard>} />
              <Route path="/messages/:id" element={<Guard><Messages /></Guard>} />
              <Route path="/recrutement" element={<Guard><MesSalons /></Guard>} />
              <Route
                path="/recrutement/:id"
                element={<Guard><SalonRecrutement /></Guard>}
              />
              <Route
                path="/classes/:id"
                element={<Guard><ClasseEcole /></Guard>}
              />
              <Route path="/mon-ecole" element={<Guard><MonEcole /></Guard>} />
              <Route path="/mon-etablissement" element={<Guard><MonEtablissement /></Guard>} />
              <Route path="/etablissement/professeurs" element={<Guard><ProfesseursDeLEtablissement /></Guard>} />
              <Route path="/etablissement/eleves" element={<Guard><ElevesDeLEtablissement /></Guard>} />
              <Route path="/etablissement/videos" element={<Guard><VideosDeLEtablissement /></Guard>} />
              <Route path="/etablissement/attestations" element={<Guard><AttestationsDeLEtablissement /></Guard>} />
              <Route path="/etablissement/services" element={<Guard><ServicesDeLEtablissement /></Guard>} />
              <Route path="/etablissement/paiements" element={<Guard><PaiementsDesApprenants /></Guard>} />
              <Route
                path="/presence/eleves/:id"
                element={<Guard><FicheEleve /></Guard>}
              />
              <Route
                path="/direct/mes-seances"
                element={<Guard><MesSeancesProf /></Guard>}
              />
              <Route
                path="/direct/:id/inscrits"
                element={<Guard><Roster /></Guard>}
              />
              <Route
                path="/recruter"
                element={<Guard><Recruter /></Guard>}
              />
              <Route
                path="/classe/:id"
                element={<Guard><Classe /></Guard>}
              />
              {/* Le panneau de l'équipe a sa propre adresse (23/12). Les
                  deux anciennes pages y mènent, pour un favori gardé. */}
              <Route path="/equipe" element={<Guard><VersLePanneau /></Guard>} />
              <Route path="/supervision" element={<Navigate to="/equipe" replace />} />
              <Route
                path="/profil/dossier"
                element={<Guard><Dossier /></Guard>}
              />
              {/*
                Compléter son profil après l’inscription à trois
                informations. Sous `Guard` : le compte existe déjà, et il
                n’y a rien à compléter pour qui n’est pas connecté.

                `retour` est passé plutôt qu’importé : `accueilDe` vit ici,
                et l’écran est importé par ce fichier — l’importer de là
                ferait un cycle.
              */}
              {/*
                Les ecrans essentiels, juste apres la creation du
                compte : ce qui decide du premier ecran. Sans eux, un
                professeur arrive sur une liste d’offres vide.
              */}
              <Route path="/profil/secours" element={<Guard><SecoursRoute /></Guard>} />
              <Route
                path="/profil/essentiel"
                element={<Guard><EssentielRoute /></Guard>}
              />
              {/*
                Le pop-up « votre compte est pret ». Une adresse et non un
                etat : les ecrans essentiels passent entre l’inscription
                et lui, et un etat ne survit pas a une navigation.
              */}
              <Route
                path="/profil/compte-pret"
                element={<Guard><ComptePretRoute /></Guard>}
              />
              <Route
                path="/profil/completer"
                element={<Guard><CompleterRoute /></Guard>}
              />
              <Route
                path="/profil/competences"
                element={<Guard><Competences /></Guard>}
              />
              <Route path="/revenus" element={<Guard><Revenue /></Guard>} />
              {/* Le guide du professeur (19/12), depuis son tableau. */}
              <Route path="/guide" element={<Guard><Guide /></Guard>} />
              <Route
                path="/configuration"
                element={<Guard><Configuration /></Guard>}
              />

              {/*
                Les ecrans d'une famille. Gardes : ils ne montrent que ce qui
                appartient au compte, et le serveur rend le meme 404 a qui
                demande la preuve d'une seance qu'il ne suit pas qu'a une
                seance inexistante.
              */}
              <Route path="/seances" element={<Guard><MesSeances /></Guard>} />
              <Route
                path="/seances/:id"
                element={<Guard><Presence /></Guard>}
              />
              <Route
                path="/notifications"
                element={<Guard><Notifications /></Guard>}
              />
              <Route path="/labo" element={<Guard><Labo /></Guard>} />
              <Route path="/fiches" element={<Guard><MesFiches /></Guard>} />
              <Route path="/fiches/:id" element={<Guard><FichesRangees /></Guard>} />
              <Route
                path="/demandes-groupe/:id"
                element={<Guard><DemandeDeGroupe /></Guard>}
              />
              <Route path="/assistant" element={<Guard><Assistant /></Guard>} />
              <Route path="/lecons" element={<Guard><Lecons /></Guard>} />
              {/* Écrire un cours pour ses élèves (31/12) : professeur et établissement. */}
              <Route path="/lecons/nouveau" element={<Guard><CoursEcritEditeur /></Guard>} />
              <Route path="/lecons/perso/:id/modifier" element={<Guard><CoursEcritEditeur /></Guard>} />
              <Route path="/lecons/:matiere/:chapitre" element={<Guard><LeconChapitre /></Guard>} />
              <Route path="/lecons/:matiere/:chapitre/exercices" element={<Guard><LeconExercices /></Guard>} />
              <Route path="/boutique" element={<Guard><Shop /></Guard>} />
              {/* Gardee : on ne participe pas a un concours sans compte, et
                  le serveur refuserait l'inscription. */}
              {/* Les concours ont quitté l'app de l'élève (20/12) : les examens
                  blancs les remplacent. Les anciennes adresses y mènent. */}
              <Route path="/concours" element={<Navigate to="/examens" replace />} />
              <Route path="/examens" element={<Guard><ExamensBlancs /></Guard>} />
              <Route path="/examens/nouveau" element={<Guard><NouvelExamen /></Guard>} />
              <Route path="/examens/:id" element={<Guard><PasserExamen /></Guard>} />
              <Route path="/rapport" element={<Guard><RapportEleve /></Guard>} />
              <Route path="/olympiades/equipe" element={<Guard><MesOlympiades /></Guard>} />
              <Route path="/concours/:id/passer" element={<Navigate to="/examens" replace />} />
              <Route path="/exploitation" element={<Navigate to="/equipe" replace />} />
              {/* Gardee : RLS ne rend les promotions qu'a l'ecole qui les a
                  creees, et l'ecran le redit a tout autre role. */}
              <Route
                path="/mises-en-avant"
                element={<Guard><Promotions /></Guard>}
              />
              <Route
                path="/mises-en-avant/factures/:id"
                element={<Guard><FactureDeLEcole /></Guard>}
              />

              {/*
                `/cours/nouveau` coexiste avec `/cours/:id` sans ordre a
                respecter : React Router classe les routes par specificite, et
                un segment fixe l'emporte sur un segment variable. L'ecrire
                ici parce que la regle n'est pas celle de la v5, ou le premier
                chemin qui correspondait gagnait — et ou « nouveau » aurait
                ete lu comme un identifiant de cours.
              */}
              <Route
                path="/cours/mes-cours"
                element={<Guard><MesCours /></Guard>}
              />
              <Route
                path="/cours/nouveau"
                element={<Guard><NouveauCours /></Guard>}
              />
              <Route
                path="/cours/:id/contenu"
                element={<Guard><ContenuCours /></Guard>}
              />

              {/*
                Les quiz.

                Comme pour `/cours`, l'ordre ne compte pas : React Router
                classe par specificite, donc `/quiz/types` l'emporte sur
                `/quiz/:quizId` sans qu'on ait a les ranger.

                `/quiz` et `/quiz/:quizId` ne sont PAS gardees : un quiz
                publie est public, et c'est tout son interet — on tombe
                dessus, on le passe, et c'est comme ca qu'on arrive sur le
                site. La correction, elle, ne descend jamais : voir
                l'en-tete de `screens/Quiz.tsx`.
              */}
              <Route path="/quiz" element={<QuizGratuits />} />
              <Route
                path="/quiz/types"
                element={<Guard><TypesDeQuiz /></Guard>}
              />
              <Route
                path="/quiz/nouveau"
                element={<Guard><NouveauQuiz /></Guard>}
              />
              <Route
                path="/quiz/mes-quiz"
                element={<Guard><MesQuiz /></Guard>}
              />
              <Route
                path="/quiz/:quizId/gerer"
                element={<Guard><GererQuiz /></Guard>}
              />
              <Route
                path="/quiz/:quizId/saisie"
                element={<Guard><NouveauQuiz /></Guard>}
              />
              <Route
                path="/quiz/:quizId/lancer"
                element={<Guard><LancerQuiz /></Guard>}
              />
              <Route
                path="/quiz/:quizId/essai"
                element={<Guard><PasserQuiz essai /></Guard>}
              />
              {/* Les resultats : derriere un compte, et la fonction
                  refuse si l'appelant n'est pas le professeur du quiz. */}
              <Route
                path="/quiz/:quizId/resultats"
                element={<Guard><ResultatsQuiz /></Guard>}
              />
              {/* Le résultat de l'élève sur un quiz déjà fait (24/12). Sans
                  garde, comme `/quiz/:quizId` : un visiteur y lit l'invitation. */}
              <Route path="/quiz/:quizId/mon-resultat" element={<MonResultatDeQuiz />} />
              <Route path="/quiz/:quizId" element={<PasserQuiz />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>

      {/*
        Le pied du site, pour qui visite : les quatre pages, les listes,
        l'aide. Une session ouverte a son menu, et sa barre basse passerait
        par-dessus.
      */}
      {!visiteur || isFlow || isFocus
      || location.pathname.startsWith('/connexion') ? null : (
        <PiedDuSite />
      )}

      {/*
        La barre basse, apres le contenu dans le DOM comme a l'ecran.

        Elle ne parait que sur telephone (la CSS la cache des 600 px, ou le
        rail prend le relais) et seulement pour un compte ouvert : un
        visiteur n'a pas de destinations, il a deux boutons.

        Ni dans le parcours d'inscription ni sur un ecran de lecture : on y
        repond a une question ou on y regarde une video, et les deux portent
        deja leur propre sortie.
      */}
      {visiteur || isFlow || isFocus ? null : <BarreBasse tabs={onglets} />}
    </div>
  )
}

/**
 * Le tableau de bord, selon qui l'ouvre.
 *
 * Un professeur y lit ses seances et ses revenus ; une ecole, ses classes et
 * la presence de ses eleves. Meme adresse — c'est « mon tableau de bord »
 * pour les deux — et deux ecrans charges a la demande : celui qu'on n'ouvre
 * pas n'est pas telecharge.
 */
function Tableau() {
  const { session } = useSession()
  return session?.role === 'INSTITUTION' ? <TableauEcole /> : <Dashboard />
}

/**
 * Les candidatures, selon qui les ouvre : celles qu'un professeur a
 * envoyees, ou celles qu'une ecole a recues. L'onglet « Candidatures » d'une
 * ecole chargeait l'ecran du professeur, qui n'avait rien a lui montrer.
 */
function Candidatures() {
  const { session } = useSession()
  return session?.role === 'INSTITUTION' ? (
    <CandidaturesEcole />
  ) : (
    <Applications />
  )
}

/**
 * Ou atterrit chaque role en ouvrant le site.
 *
 * Ecrite une fois, et lue par la redirection comme par le test de
 * navigation : deux listes de roles finiraient par diverger, et c'est la
 * page qu'on voit en se connectant.
 */
export function accueilDe(role: Session['role']): string {
  if (role === 'TEACHER') return '/tableau'
  if (role === 'STUDENT') return '/accueil'
  // Son tableau de bord, et non la liste des offres : une ecole qui ouvre
  // son compte lisait les annonces des autres, avec une invitation a postuler.
  if (role === 'INSTITUTION') return '/tableau'
  // Un compte de l'équipe travaille sur son panneau : ici, la page qui y mène.
  if (role === 'ADMIN') return '/equipe'
  return '/profil'
}

/** Squelette plutot que roue : l'attente garde la forme de la page. */
function ScreenFallback() {
  /*
   * La marque, et un coup de surligneur.
   *
   * C'etaient quatre blocs gris. Ils gardent la forme d'une page quand on
   * sait laquelle arrive — c'est leur role a l'interieur d'un ecran, ou ils
   * restent. Entre deux ecrans, on ne sait pas encore quelle forme prendra
   * la page : quatre blocs au hasard annoncent une mise en page qui ne
   * viendra pas.
   *
   * `aria-busy` et le `role="status"` disent l'attente a qui ne voit pas
   * l'animation. Le `alt` est vide : l'icone ne porte aucune information que
   * le texte ne porte deja.
   */
  return (
    <div className="chargement chargement--differe" role="status" aria-busy="true">
      <img className="chargement__marque" src="/favicon.svg" alt="" />
      <span className="chargement__trait" aria-hidden="true" />
      <span className="chargement__mot">Un instant…</span>
    </div>
  )
}

function NotFound() {
  return (
    <div className="screen stack stack--loose">
      {/* La chouette cherche, elle aussi (21/12). */}
      <Chouette pose="cherche" taille={80} />
      <h1 className="page-title">Cette page n’existe pas</h1>
      <p className="page-lede">
        Le lien est peut-être ancien. Les offres en cours sont toujours
        accessibles depuis l’accueil.
      </p>
      <a className="btn btn--primary btn--block" href="/">
        Revenir à l’accueil
      </a>
    </div>
  )
}

function Guard({ children }: { children: React.ReactNode }) {
  const { session } = useSession()
  const location = useLocation()
  if (!session) {
    // On garde la destination : après connexion, l'utilisateur revient là
    // où il voulait aller, et non sur une liste générique.
    return <Navigate to="/connexion" replace state={{ from: location }} />
  }

  /*
   * --- Le barrage de l'essentiel a été retiré (12/12) -------------------
   *
   * Il renvoyait à `/profil/essentiel` à **chaque navigation** tant que
   * `essentielRepondu` valait faux. Décision du propriétaire : le
   * questionnaire ne se présente qu'une fois, à la création du compte, et
   * jamais après.
   *
   * --- Ce que le barrage faisait réellement -----------------------------
   *
   * `essentielRepondu` est déduit de ce qui existe — les matières d'un
   * professeur, la classe d'un élève — et non lu dans un drapeau. Pour tous
   * les comptes créés **avant** que ces écrans existent, il valait donc faux
   * et le resterait pour toujours : à chaque connexion, le questionnaire.
   *
   * Et le pop-up n'en sortait pas non plus. Son bouton « Plus tard »
   * navigue vers l'accueil ; le barrage le reprenait au vol et le renvoyait
   * au questionnaire. Les deux sorties menaient au même endroit, et le
   * compte était clos.
   *
   * --- Ce qu'on perd, et ce qui le remplace -----------------------------
   *
   * Le barrage protégeait d'un vrai défaut : un professeur sans matière
   * déclarée est introuvable dans toute recherche, et son onglet d'offres
   * reste vide. Ce qui le remplace n'est pas rien, mais c'est moins :
   * l'invitation à l'inscription, et `/profil/completer` qui reste
   * atteignable depuis le profil, volontairement.
   *
   * Un produit vide qu'on peut quitter vaut mieux qu'un produit complet où
   * l'on est enfermé.
   */

  return <>{children}</>
}

/**
 * Inscription.
 *
 * Le parcours choisit lui-meme son profil (decouverte -> `role_select`) ;
 * cette route ne fait que traduire les reponses en creation de compte.
 */
/** `Completer`, avec la destination que ce fichier sait calculer. */
function CompleterRoute() {
  const { session } = useSession()
  return <Completer retour={accueilDe(session?.role ?? 'STUDENT')} />
}

/**
 * L'adresse de secours, puis la suite de l'inscription.
 *
 * La suite est calculee ici et non a l'inscription : un professeur a des
 * ecrans essentiels, une ecole n'en a aucun et va droit au pop-up.
 */
function SecoursRoute() {
  const { session } = useSession()
  const navigate = useNavigate()
  const role = session?.role ?? 'STUDENT'

  const suite = useCallback(async () => {
    let essentiels = 0
    try {
      const { AUDIENCE_BY_ROLE, etapesEssentielles, loadFlow } = await import(
        './onboarding/spec'
      )
      if (role in AUDIENCE_BY_ROLE) {
        const audience =
          AUDIENCE_BY_ROLE[role as keyof typeof AUDIENCE_BY_ROLE]
        essentiels = etapesEssentielles(await loadFlow(audience)).length
      }
    } catch {
      // Le parcours ne se charge pas : on passe au pop-up, qui dit « votre
      // compte est pret » — ce qui reste vrai.
    }
    navigate(essentiels > 0 ? '/profil/essentiel' : '/profil/compte-pret', {
      replace: true,
    })
  }, [role, navigate])

  return <EcranSecours role={role} onSuite={suite} />
}

/**
 * `Essentiel`, qui mene au pop-up et non a l’accueil.
 *
 * L’ordre compte : le pop-up annonce ce qui RESTE, donc il vient apres
 * les ecrans essentiels. Annonce avant, son nombre serait faux — il
 * compterait des questions auxquelles on est en train de repondre.
 */
function EssentielRoute() {
  return <Essentiel retour='/profil/compte-pret' />
}

/**
 * Le pop-up, et le compte des questions qui restent.
 *
 * Compte ici plutot qu’a l’inscription : les ecrans essentiels sont
 * passes entre-temps, et leurs reponses ne doivent plus etre comptees.
 */
function ComptePretRoute() {
  const { session } = useSession()
  const navigate = useNavigate()
  const role = session?.role

  const parcours = useAsync(async () => {
    const spec = await import('./onboarding/spec')
    if (!role || !(role in spec.AUDIENCE_BY_ROLE)) return null
    const flow = await spec.loadFlow(
      spec.AUDIENCE_BY_ROLE[role as keyof typeof spec.AUDIENCE_BY_ROLE],
    )
    return { restantes: spec.etapesProfil(flow).length }
  }, [role])

  if (!role) return null
  // Le pop-up ne vaut pas un ecran de chargement : il apparait avec son
  // nombre, ou avec zero. Dire « ton compte est pret » sans nombre reste
  // vrai, et c’est mieux qu’une attente devant un fond vide.
  if (parcours.loading) return null

  // Une école n'a plus de questions à compléter : ses réponses n'étaient
  // gardées nulle part, ni ici ni par le mobile (16/12). On ne pose pas une
  // question dont la réponse se perd.
  const restantes =
    role === 'INSTITUTION' || !parcours.data
      ? 0
      : parcours.data.restantes
  const accueil = accueilDe(role)

  return (
    <PopUpCompte
      role={role as Role}
      restantes={restantes}
      onCompleter={() => navigate('/profil/completer', { replace: true })}
      onPlusTard={() => navigate(accueil, { replace: true })}
    />
  )
}

function SignupRoute({
  presetRole,
  presetCarte,
}: {
  presetRole?: Role
  presetCarte?: string
}) {
  const { register } = useSession()
  const navigate = useNavigate()

  /*
   * --- Ce que ce gestionnaire ne fait plus (08/12) ---------------------
   *
   * Il lisait quinze reponses : la ville, la region, le quartier, la
   * classe, la filiere, les matieres, les classes enseignees,
   * l'etablissement. « Simplifier les inscriptions : max 3 infos -- nom,
   * prenom, numero » (07/12) : ces reponses ne sont plus posees ici.
   *
   * Les lire quand meme rendrait quinze chaines vides, et une chaine vide
   * envoyee a `register` est un champ qu'on croit rempli. Elles arrivent
   * par `enregistrerLeProfil`, depuis `/profil/completer`.
   *
   * ⚠ **Ce qui serait casse si le pop-up disparaissait.** Le parcours
   * demandait deja les matieres et les classes, et jusqu’au 28/10 le site
   * les jetait : un professeur inscrit ici s’affichait sans aucune matiere
   * chez les familles, son onglet d’offres restait vide, et aucune
   * recherche par matiere ne le trouvait. Inscrit, visible, introuvable —
   * trois pannes, aucune erreur. Couper l’inscription sans mener quelque
   * part reproduirait exactement cela, et de la meme facon : sans rien
   * lever.
   */



  return (
    <Signup
      presetRole={presetRole}
      presetCarte={presetCarte}
      onDone={async (role, answers) => {
        const { infosDInscription } = await import('./onboarding/profil')
        await register({
          ...infosDInscription(role, answers),
          /*
           * `pendingPlan` n'est plus envoye depuis le 28/10.
           *
           * Il lisait la reponse d'un ecran de formule retire des quatre
           * parcours, parce que **rien** n’etait encaisse a l’inscription.
           * `register` accepte toujours le champ et
           * `profiles.pending_plan` existe toujours : le chemin reste
           * ouvert pour le jour ou un paiement sera branche.
           */
          role,
        })

        /*
         * --- Ou va-t-on, et dans quel ordre (08/12) --------------------
         *
         *   inscription  →  ecrans essentiels  →  pop-up  →  accueil
         *
         * Les ecrans essentiels d’abord, le pop-up ensuite : il annonce ce
         * qui RESTE, et compte donc apres eux. Annonce avant, son nombre
         * compterait des questions auxquelles on repond tout de suite.
         *
         * Une ecole n’en declare aucun : elle va droit au pop-up. Son
         * premier ecran ne depend d’aucune reponse, et son type a un
         * defaut cote serveur.
         */
        /*
         * L'adresse de secours d'abord (15/12) : une question, pendant que le
         * mot de passe qu'elle protege vient d'etre choisi. `EcranSecours`
         * mene ensuite aux ecrans essentiels, ou au pop-up.
         */
        navigate('/profil/secours', { replace: true })
      }}
    />
  )
}

/*
 * Les onglets, par rôle.
 *
 * --- Ce qui a changé le 11/10 --------------------------------------------
 *
 * Un professeur arrivait sur `/offres` — un tableau d'offres d'emploi — et
 * n'avait aucun onglet vers ses propres cours, ses messages, ses revenus ou
 * son dossier. Sept de ces destinations n'existaient pas ; les trois
 * dernières existaient côté serveur et aucun écran ne les appelait.
 *
 * L'ordre n'est pas alphabétique : il suit la journée d'un professeur. Son
 * tableau de bord, ses élèves, ses messages, puis ce qui se gère plus
 * rarement — le dossier, les revenus.
 */
/** Une destination de la navigation : son chemin, son mot, son icone. */
type Onglet = {
  readonly to: string
  readonly label: string
  readonly icon: React.ComponentProps<typeof Icon>['name']
  /**
   * Les pages sœurs de cette rubrique : l'onglet reste allumé sur elles.
   *
   * Sur « Candidatures », aucune icône de la barre n'était active : on ne
   * savait plus dans quelle rubrique on se trouvait.
   */
  readonly aussi?: readonly string[]
  /** Une pastille chiffrée sur l'onglet : les quiz pas encore passés (20/12). */
  readonly pastille?: 'quiz-a-faire'
}

const TABS_BY_ROLE = {
  TEACHER: [
    { to: '/tableau', label: 'Tableau', icon: 'gauge' as const },
    // Le Studio IA (28/12, lot 2) : juste après le tableau. Le Labo passe
    // dans le menu latéral ; le Studio créera bientôt les labos à soi.
    { to: '/studio', label: 'Studio IA', icon: 'sparkle' as const },
    /*
     * « Catalogue » et « Offres » ont quitté la barre le 21/12 pour le Labo
     * (demande du propriétaire) : leurs portes sont sur le tableau de bord.
     * Les commentaires qui disent pourquoi ces pages existent restent plus
     * bas, à leur ancienne place.
     */
    /*
     * « Mes cours » (19/12) : « Direct » et « À domicile » etaient deux
     * onglets ; ils n'en font plus qu'un, avec les cours video. La page
     * porte trois sous-onglets (`EnteteMesCours`), et l'onglet reste
     * allume sur chacune.
     */
    // « Mes cours vidéo » (28/12, demande du propriétaire) : l'onglet ouvre
    // les vidéos ; le direct et le domicile restent ses sous-onglets.
    {
      to: '/cours/mes-cours',
      label: 'Mes cours vidéo',
      icon: 'video' as const,
      aussi: ['/direct', '/domicile', '/direct/mes-seances'],
    },
    /*
     * « Assistant » a quitte la barre le 19/12 : il s'ouvre depuis Messages,
     * par un bouton flottant, comme le (+). La route reste.
     */
    // Ses propres quiz : creer, suivre, lancer. Meme oubli que cote eleve,
    // meme correction.
    { to: '/quiz/mes-quiz', label: 'Quiz', icon: 'clipboard' as const },
    { to: '/messages', label: 'Messages', icon: 'chat' as const },
    // Le Labo (21/12) : préparer une expérience, la montrer en direct.
    // Dans le menu latéral depuis le 28/12, le Studio IA a pris sa place.
    { to: '/labo', label: 'Labo', icon: 'flask' as const },
    // Les cours de 10e à lire (28/12), aussi pour le professeur. Sixième :
    // la barre du téléphone garde ses cinq, il est dans le menu latéral.
    { to: '/lecons', label: 'Cours', icon: 'book' as const },
    /*
     * Le catalogue, et il s’appelle « Catalogue » et non « Cours ».
     *
     * `/cours` est la vitrine : les cours en vente, de tous les
     * professeurs. Un eleve l'a dans sa barre depuis le debut ; un
     * professeur ne l’avait pas du tout, et ne pouvait donc pas voir ce
     * que la plateforme propose — ni ce a quoi son propre cours est
     * compare au moment ou quelqu’un choisit.
     *
     * Le mot compte. Pour un eleve, « Cours » ne veut dire qu’une chose.
     * Pour un professeur, il en veut dire deux — les siens et ceux des
     * autres — et c’est la porte des siens qui vit au tableau de bord,
     * sous « Mes cours ». Deux noms differents pour deux pages
     * differentes.
     */
    /*
     * « Revenus » est parti de la barre le 28/10.
     *
     * **La route reste** (`/revenus`), et ce n'est pas un oubli : elle porte
     * l'historique des demandes, le minimum de retrait et le formulaire. Ce
     * qui change, c'est par où on y entre — les chiffres sont lus au tableau
     * de bord, et le geste part du profil, à cóté du compte qui reçoit
     * l'argent.
     *
     * `navigation.test.ts` vérifiait que chacun des sept écrans ouverts le
     * 11/10 avait un onglet. Il vérifie maintenant, pour celui-ci, qu'il est
     * atteint depuis le profil : une route sans aucune porte est une page que
     * personne ne trouvera, et c'est exactement ce que ce garde existe pour
     * empêcher.
     */
  ],
  /*
   * Les quatre onglets etaient tous partages avec d'autres roles : une ecole
   * n'avait pas un seul ecran a elle. « Mises en avant » est le premier, et
   * il passe en tete — c'est la seule chose qu'elle achete.
   */
  INSTITUTION: [
    /*
     * L'ordre suit la question qu'un directeur se pose, et les cinq
     * premiers sont ceux de la barre du telephone (14/12).
     *
     *   1. mes classes tournent-elles ?         le tableau de bord
     *   2. qui est dans mes classes ?           les classes
     *   3. qui sont mes eleves ?                les eleves et leurs demandes (28/12)
     *   4. qui etait la ?                       la presence
     *   5. qui m'a ecrit ?                      les messages
     *   puis le recrutement et les annonces, dans le menu du telephone.
     *
     * « Configuration » s'appelle « Classes » : c'est ce qu'on y trouve, et
     * le premier mot ne disait rien a quelqu'un qui cherche sa 10e annee.
     * La page d'arrivee etait `/offres` — les annonces des autres ecoles.
     */
    { to: '/tableau', label: 'Tableau', icon: 'gauge' as const },
    { to: '/configuration', label: 'Classes', icon: 'chalkboard' as const },
    // Ses professeurs et tous ses élèves (29/12, lot 4) : de vraies listes
    // dans l'espace, et non plus la page publique /eleves.
    { to: '/etablissement/professeurs', label: 'Professeurs', icon: 'diploma' as const },
    { to: '/etablissement/eleves', label: 'Élèves', icon: 'student' as const, aussi: ['/presence/eleves'] },
    // Les messages restent dans la barre du téléphone (28/12).
    { to: '/messages', label: 'Messages', icon: 'chat' as const },
    { to: '/presence', label: 'Présence', icon: 'check' as const },
    // Les cours vidéo de ses professeurs (lot 4).
    { to: '/etablissement/videos', label: 'Vidéos', icon: 'play' as const },
    // Les cours écrits (31/12) : lire ceux d'EduQuali, ajouter les siens
    // pour ses élèves.
    { to: '/lecons', label: 'Cours écrits', icon: 'book' as const },
    {
      // Ouvre sur les professeurs (19/12) : c'est le premier onglet.
      to: '/professeurs',
      label: 'Recrutement',
      icon: 'briefcase' as const,
      aussi: ['/offres', '/candidatures'],
    },
    /*
     * Ni « Candidatures » ni « Professeurs » (15/12) : ce sont deux onglets
     * de la page Recrutement, et une meme page ne se range pas a deux
     * endroits. « Recrutement » reste allume sur elles (`aussi`).
     */
    { to: '/mises-en-avant', label: 'Annonces', icon: 'gift' as const },
    // Les attestations vérifiables, et les services : paiements des
    // apprenants (cabinets), IA et labos sur mesure (lot 5).
    { to: '/etablissement/attestations', label: 'Attestations', icon: 'shield' as const },
    {
      to: '/etablissement/services',
      label: 'Services',
      icon: 'sparkle' as const,
      aussi: ['/etablissement/paiements'],
    },
    // Le profil de l'établissement : adresse, téléphone, site (lot 4).
    { to: '/profil', label: 'Profil', icon: 'file' as const },
  ],
  /*
   * L'ordre suit la journee d'une famille : ce qui se passe aujourd'hui,
   * ce qu'elle a paye, puis ce qu'elle peut chercher. « Professeurs » etait
   * en tete — l'annuaire d'abord, pour quelqu'un qui a deja reserve.
   */
  PARENT: [
    { to: '/accueil', label: 'Accueil', icon: 'home' as const },
    { to: '/seances', label: 'Mes séances', icon: 'clock' as const },
    { to: '/direct', label: 'Direct', icon: 'broadcast' as const },
    { to: '/professeurs', label: 'Professeurs', icon: 'diploma' as const },
    { to: '/domicile', label: 'À domicile', icon: 'pin' as const },
    { to: '/messages', label: 'Messages', icon: 'chat' as const },
    // La boutique est masquée de l'interface (20/12) ; sa route reste.
  ],
  // Un etudiant majeur voit la meme chose qu'une famille : c'est le meme
  // besoin, et c'est deja le choix fait cote mobile. Des onglets a lui
  // couteraient un second jeu d'ecrans a tenir sans rien ajouter.
  STUDENT: [
    { to: '/accueil', label: 'Accueil', icon: 'home' as const },
    // « Examens blancs » en deuxième (20/12, demande du propriétaire), avec
    // une pastille : le nombre de quiz que l'élève n'a pas encore passés.
    {
      to: '/examens',
      label: 'Examens blancs',
      icon: 'clipboard' as const,
      // Les fiches d'un cours y entrent le 21/12 (carte mentale, fiches,
      // QCM, résumé).
      aussi: ['/quiz', '/olympiades/equipe', '/fiches'],
      pastille: 'quiz-a-faire' as const,
    },
    // Le Labo (21/12) : quatre laboratoires et leurs défis, dans la barre.
    { to: '/labo', label: 'Labo', icon: 'flask' as const },
    // « Mes séances » et « Direct » en un onglet (19/12) : la page porte
    // deux sous-onglets (`EnteteDirectEleve`).
    { to: '/direct', label: 'Direct', icon: 'broadcast' as const, aussi: ['/seances'] },
    /*
     * « Messages » a quitté la barre le 21/12 pour le Labo : c'est une icône
     * en haut de chaque écran, à côté de la cloche, avec ses non-lus
     * (`IconeMessages`). Le groupe de la classe reste à un geste.
     */
    // « Cours » (28/12) : les cours de 10e à lire, et les vidéos (l'ancienne
    // « Biblio ») dans le même onglet, à un toucher.
    { to: '/lecons', label: 'Cours', icon: 'book' as const, aussi: ['/cours'] },
    // Les quiz, visibles depuis le 08/11.
    //
    // Six ecrans et huit routes existaient depuis le 30/10, et **aucun
    // onglet n'y menait** : on n'y arrivait qu'en tapant l'adresse. Un
    // ecran qu'aucun chemin ne touche est un ecran qui n'existe pas.
    // « Quiz » et « Concours » en un onglet (19/12), devenu « Examens
    // blancs » (20/12) et monté en deuxième place, plus haut.
    // La boutique est masquée de l'interface (20/12, demande du
    // propriétaire) : sa route `/boutique` et son code restent, pour revenir
    // d'un geste — remettre ici { to: '/boutique', label: 'Boutique', icon: 'gift' }.
  ],
  /*
   * L'exploitation d'abord : c'est la seule raison pour laquelle ce compte
   * ouvre le site. Le profil reste, parce qu'il faut pouvoir se deconnecter.
   */
  ADMIN: [
    // L'exploitation et la supervision sont sur le panneau de l'équipe
    // (23/12) : cet onglet y mène.
    { to: '/equipe', label: 'Équipe', icon: 'shield' as const },
    { to: '/profil', label: 'Profil', icon: 'user' as const },
  ],
}

/**
 * Ce qu'un visiteur peut parcourir.
 *
 * Les listes publiques, et rien de plus : la porte d'entree vit dans le
 * bouton de compte, a droite de la barre, et non au bout des onglets. On
 * regarde d'abord, on ouvre un compte quand on a trouve une raison.
 */
const PUBLIC_TABS = [
  { to: '/professeurs', label: 'Professeurs', icon: 'diploma' as const },
  { to: '/domicile', label: 'À domicile', icon: 'pin' as const },
  { to: '/direct', label: 'Direct', icon: 'broadcast' as const },
  { to: '/cours', label: 'Cours', icon: 'play' as const },
  /*
   * Plus d'onglet « Écoles » (06/11).
   *
   * Les quatre onglets restants mènent à ce qu'un élève cherche : un
   * professeur, un cours à domicile, un direct, une vidéo. La liste des
   * établissements répondait à une autre question — « quelle école
   * choisir » — qui n'est pas celle qui amène quelqu'un ici.
   *
   * Les routes `/etablissements` et `/etablissements/:id` restent servies :
   * elles sont publiques (voir `api/public-reads.test.ts`), une promotion
   * d'école y mène, et un lien déjà partagé ne doit pas tomber sur un 404.
   * Seule l'entrée dans la barre disparaît.
   */
]

/**
 * La barre de navigation.
 *
 * --- Pourquoi en haut, et en liens ---------------------------------------
 *
 * Elle était en bas sur téléphone et remontait en en-tête à 600 px : deux
 * mises en page pour une seule barre, et sur téléphone elle occupait la
 * hauteur basse de l'écran — celle où se trouvent les boutons d'action des
 * pages, et celle que le pouce atteint.
 *
 * Désormais une seule barre, en haut, en liens texte, qui défile
 * horizontalement sur un écran étroit. C'est ce que fait une rangée d'onglets
 * dans l'application, et cela permet d'en porter sept sans que le septième
 * disparaisse.
 *
 * Le bouton de compte est hors du défilement, à droite : il doit rester
 * atteignable même quand les onglets ont débordé.
 */
/** Une page sœur de cette rubrique est-elle ouverte ? */
function surUneSoeur(tab: Onglet, pathname: string): boolean {
  return (tab.aussi ?? []).some(
    (chemin) => pathname === chemin || pathname.startsWith(`${chemin}/`),
  )
}

/**
 * La barre basse, sur téléphone (12/12).
 *
 * --- Pourquoi elle revient en bas --------------------------------------
 *
 * Elle y était jusqu'au 08/11, et elle est remontée en en-tête pour éviter
 * deux mises en page. Le prix s'est vu à l'usage : en haut, sur un
 * téléphone, c'est une rangée qui **défile horizontalement**. On ne voit
 * que trois onglets sur huit, les cinq autres se devinent, et le pouce doit
 * remonter en haut de l'écran pour les atteindre.
 *
 * En bas, les cinq destinations sont visibles d'un coup, à l'endroit que le
 * pouce atteint sans lâcher le téléphone. C'est la forme attendue d'une
 * application sur mobile, et c'est pour cela qu'on la reconnaît.
 *
 * --- Cinq entrées, et aucune n'est le compte ---------------------------
 *
 * Un professeur a **huit** destinations. À huit, chaque cible fait 45 px
 * sur un écran de 360 : on tape à côté. On en montre donc cinq — et le
 * compte n'en est plus une depuis le 14/12 : son bouton est en haut à
 * droite de chaque écran, et le répéter ici prenait la place d'une vraie
 * destination.
 *
 * --- L'état actif ne se dit pas par la couleur seule -------------------
 *
 * L'onglet courant porte le trait du surligneur **au-dessus** de l'icône,
 * et son libellé passe en gras. La couleur appuie, elle ne porte rien
 * toute seule : c'est la règle de la charte, et c'est ce qui le rend
 * lisible en plein soleil comme pour quelqu'un qui distingue mal deux
 * teintes.
 */
function BarreBasse({ tabs }: { tabs: readonly Onglet[] }) {
  /*
   * Cinq destinations, et plus de compte (14/12).
   *
   * Le compte a son bouton en haut a droite, sur chaque ecran. Le repeter
   * ici prenait la cinquieme place — celle d'une vraie destination — pour
   * une page deja atteignable, et posait deux fois la meme silhouette dans
   * la barre quand « Professeurs » en etait.
   *
   * Pas de menu « Plus » : il cacherait des pages derriere un mot qui ne
   * dit pas lesquelles. Ce qui depasse cinq vit dans le menu lateral et
   * s'atteint depuis l'ecran d'arrivee.
   */
  const visibles = tabs.slice(0, 5)
  const { pathname } = useLocation()

  return (
    <nav
      className="barre-basse"
      aria-label="Navigation principale"
      style={{ gridTemplateColumns: `repeat(${visibles.length}, 1fr)` }}
    >
      {visibles.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className="barre-basse__item"
        >
          {({ isActive }) => (
            <>
              <span className="barre-basse__trait" aria-hidden="true" />
              <Icon name={tab.icon} size={22} />
              {tab.pastille ? <PastilleQuiz /> : null}
              <span
                className="barre-basse__mot"
                // « page » quand c'est elle, « true » quand c'est une sœur :
                // l'icône s'allume dans les deux cas, sans mentir à un
                // lecteur d'écran sur la page ouverte.
                aria-current={
                  isActive ? 'page' : surUneSoeur(tab, pathname) ? 'true' : undefined
                }
              >
                {tab.label}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/**
 * La pastille des quiz à faire, sur l'onglet « Examens blancs » (20/12).
 * Le nombre est réel ; à zéro, rien.
 */
function PastilleQuiz() {
  const nombre = useQuizAFaire()
  if (nombre <= 0) return null
  return (
    <span className="pastille-onglet" aria-label={`${nombre} quiz à faire`}>
      {nombre > 9 ? '9+' : nombre}
    </span>
  )
}

/**
 * Chaque page s'ouvre en haut (19/12).
 *
 * Une page publique quittée en bas laissait la suivante s'ouvrir au même
 * endroit : on arrivait au milieu de « Tarifs » ou de « Professeurs », et il
 * fallait remonter. Le retour arrière garde sa position (`POP`), et une
 * adresse avec ancre (`#…`) va à son ancre.
 */
function EnHautAChaquePage() {
  const { pathname, hash } = useLocation()
  const sens = useNavigationType()

  useEffect(() => {
    if (sens === 'POP' || hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, hash, sens])

  return null
}

/**
 * L'en-tête d'un visiteur : l'enseigne, et les deux gestes.
 *
 * --- Pourquoi il remplace les onglets ----------------------------------
 *
 * Les quatre onglets publics proposaient quatre chemins à quelqu'un qui
 * n'en avait choisi aucun, et poussaient hors de l'écran le seul geste que
 * la page prépare. Sur un téléphone, ils défilaient horizontalement : on ne
 * voyait ni le troisième onglet, ni le bouton de compte.
 *
 * Deux gestes, et un seul principal. « Créer un compte » d'abord : c'est ce
 * que la page prépare. « Me connecter » est pour ceux qui reviennent, et
 * n'a pas à peser autant.
 *
 * Il tient sur un téléphone de 320 px sans rien cacher : l'enseigne se
 * réduit à son signe, et les deux boutons gardent leurs mots.
 */
function EnTetePublic() {
  const location = useLocation()

  /*
   * Les deux boutons ne paraissent pas sur la connexion.
   *
   * La page de connexion EST le geste « me connecter », et elle porte déjà la
   * porte vers l'inscription en bas de sa carte. Les répéter en en-tête
   * donnait quatre chemins pour deux gestes, dont deux qui ne mènent nulle
   * part : « Me connecter » depuis la page de connexion ne fait rien, et rien
   * ne le dit.
   *
   * L'enseigne reste : c'est le seul retour vers la vitrine depuis cette
   * page, et la retirer enfermerait qui s'y est trompé.
   *
   * L'inscription, elle, n'affiche aucun en-tête du tout — `isFlow` la couvre
   * dans l'ossature, parce qu'un parcours en plusieurs écrans ne garde rien
   * autour de lui.
   */
  const surLaConnexion = location.pathname.startsWith('/connexion')

  return (
    <header className="entete">
      <Link to="/" className="entete__marque">
        <img src="/favicon.svg" alt="" width={28} height={28} />
        <span>EduQuali</span>
      </Link>

      {/* Les trois portes (18/12), dès que la largeur le permet. En
          dessous, c'est la page qui les porte, sous l'en-tête. */}
      {surLaConnexion ? null : (
        <LiensDuSite className="entete__lecteurs" lienClassName="entete__lien" />
      )}

      {surLaConnexion ? null : (
        <nav className="entete__actions" aria-label="Compte">
          {/* Sous 600 px, « Se connecter » est dans le menu (23/12) : avec
              lui, le bouton du menu ne tenait pas à 390 px. */}
          <Link className="btn btn--ghost entete__connexion" to="/connexion">
            Se connecter
          </Link>
          {/*
            « Créer un compte » et non plus « Essai gratuit » (18/12) : seul,
            « gratuit » laissait croire que les séances le sont aussi.

            Toujours vers le choix du profil (revue du 19/12) : sur l'accueil,
            il menait à l'inscription d'un établissement, même pour qui venait
            de choisir « Trouver un cours » dans le sélecteur. Le bouton de
            l'en-tête est générique ; ceux de la page mènent à son parcours.
          */}
          {/*
            « Essayer gratuitement », vers l'inscription d'un établissement
            (31/12) : le site sert d'abord les cabinets et les écoles, et leur
            essai de soixante jours comprend les séances de leurs formateurs.
            Les élèves et les professeurs s'inscrivent depuis leur page.
          */}
          {/* « Essai gratuit » sous 600 px : le libellé entier faisait passer
              le bouton du menu à la ligne sur un téléphone de 390 px. */}
          <Link className="btn btn--primary" to="/inscription/etablissement">
            <span className="entete__long">Essayer gratuitement</span>
            <span className="entete__court">Essai gratuit</span>
          </Link>
        </nav>
      )}

      {/* Sous 840 px, les pages du site s'ouvrent par ce bouton. */}
      {surLaConnexion ? null : <MenuDuSite />}
    </header>
  )
}

/**
 * La barre, repliable depuis le 12/12.
 *
 * Elle était « jamais repliée » : 256 px de large, et aucun moyen de les
 * reprendre. Repliée, elle redevient le rail de 80 px qui existe déjà entre
 * 600 et 840 px — mêmes icônes, mêmes destinations, le libellé passe en
 * info-bulle. **Aucune destination n'est cachée**, et c'est ce qui distingue
 * ce repli d'un menu « Plus ».
 */
function TopBar({
  repliee,
  onPlier,
}: {
  repliee: boolean
  onPlier: () => void
}) {
  const { session } = useSession()
  const { pathname } = useLocation()
  const tabs: readonly Onglet[] = session
    ? (TABS_BY_ROLE[session.role] ?? TABS_BY_ROLE.TEACHER)
    : PUBLIC_TABS
  /*
   * La marque blanche (31/12) : dans l'espace d'un établissement, sa couleur
   * remplace la violette et son logo l'enseigne. Posée ici, dans l'ossature
   * connectée : la vitrine publique garde les couleurs d'EduQuali.
   */
  const { marque } = useMarque()
  useCouleurDeMarque(session ? marque?.couleur : null)
  const enseigne = session && marque ? marque.nom : 'EduQuali'

  return (
    <header className={`topbar${repliee ? ' topbar--repliee' : ''}`}>
      <div className="topbar__inner">
        {/*
          Le bouton paraît dès 600 px, là où la navigation quitte la barre
          basse pour la colonne de gauche. Sous ce seuil il n'a rien à ouvrir
          : la barre basse porte déjà les cinq destinations, et un second
          menu dirait les mêmes choses à deux endroits.

          Le libellé dit ce que le geste FERA, pas l'état courant — et le
          signe change avec lui, parce qu'un menu ouvert se ferme par là où
          il s'est ouvert.
        */}
        <button
          type="button"
          className="topbar__plier"
          onClick={onPlier}
          aria-expanded={!repliee}
          // « La barre » et non plus « le menu » (25/12) : le menu du compte,
          // à droite, a pris le signe ☰. Deux boutons pareils ouvraient deux
          // choses différentes.
          aria-label={repliee ? 'Déplier la barre de navigation' : 'Replier la barre de navigation'}
          title={repliee ? 'Déplier la barre de navigation' : 'Replier la barre de navigation'}
        >
          <SidebarSimple size={22} aria-hidden="true" />
        </button>
        {/*
          Le signe seul, et non le signe suivi du mot.

          L'enseigne portait « EduQuali » a cote du Q. Dans une barre repliee
          elle n'a la place que du signe, et le mot y etait masque par la CSS
          — deux formes pour une meme enseigne, selon un etat. Le Q a la queue
          surlignee se reconnait seul : c'est son travail, et il est le meme
          sur l'icone de l'application et sur l'onglet du navigateur.

          `aria-label` porte le nom, puisque l'image n'en dit rien.

          Et elle mene au tableau de bord, pas a la vitrine. Pour un compte
          connecte, `/` est la page d'accueil publique : toucher son enseigne
          faisait sortir de l'application. Elle va donc la ou va la premiere
          entree du menu — le meme endroit que « Tableau ».
        */}
        <Link
          to={tabs[0]?.to ?? '/'}
          className="topbar__brand"
          aria-label={
            session ? `${enseigne}, mon tableau de bord` : 'EduQuali, accueil'
          }
        >
          {session && marque?.logo ? (
            <img className="topbar__marque topbar__marque--ecole" src={marque.logo} alt="" />
          ) : (
            <img className="topbar__marque" src="/favicon.svg" alt="" />
          )}
          {/* Le nom, sur ordinateur seulement : l'en-tête y est une rangée
              et il a la place. Le lien le dit déjà par `aria-label`. */}
          <span className="topbar__nom" aria-hidden="true">
            {enseigne}
          </span>
        </Link>

        <nav className="navlinks" aria-label="Navigation principale">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className="navlinks__item"
              aria-label={tab.label}
              /*
                `title` rend le libellé à la souris entre 600 et 840 px, où
                le rail fait 80 px et le masque à l’œil. L’info-bulle du
                navigateur paraît après son propre délai, voisin de
                `delai-infobulle` — la charte en veut une sur un bureau, et
                une info-bulle écrite à la main ne se poserait pas au doigt
                ni au clavier.

                Il double `aria-label` : un lecteur d’écran lit le libellé
                une seule fois, puisque les deux portent le même mot.
              */
              title={tab.label}
            >
              {({ isActive }) => (
                <>
                  {/* L'icone double le libelle : jamais d'information portee
                      par la seule icone ni par la seule couleur (§7). Elle
                      n'apparait qu'a partir de 600 px, ou il y a la place. */}
                  <Icon name={tab.icon} size={18} />
                  {tab.pastille ? <PastilleQuiz /> : null}
                  <span
                    aria-current={
                      isActive
                        ? 'page'
                        : surUneSoeur(tab, pathname)
                          ? 'true'
                          : undefined
                    }
                  >
                    {tab.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {session ? (
          <div className="topbar__compte">
            {/* Le menu du compte (25/12) : les notifications, les messages,
                le profil, ce qui n'a pas d'onglet, et la déconnexion. Il
                remplace la cloche et l'icône du profil. */}
            <Suspense fallback={null}>
              <MenuDuCompte />
            </Suspense>
          </div>
        ) : (
          <Link to="/connexion" className="topbar__account">
            Se connecter
          </Link>
        )}
      </div>
    </header>
  )
}

