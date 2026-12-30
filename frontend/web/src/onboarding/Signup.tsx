import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { OnboardingFlow } from './OnboardingFlow'
import {
  AUDIENCE_BY_ROLE,
  type Answers,
  type Audience,
  type Role,
} from './spec'

/**
 * Inscription complete : decouverte, choix du profil, puis parcours du profil.
 *
 *   intro.json ─ role_select ─┬→ teacher_onboarding.json
 *                             ├→ institution_onboarding.json
 *                             └→ student_onboarding.json
 *
 * Quatre, et non trois : le parcours parent manquait a cette liste alors que
 * `AUDIENCE_BY_ROLE` le sert depuis toujours. Un commentaire faux sur le
 * nombre de parcours est exactement ce qui a fait oublier `STUDENT` une
 * premiere fois.
 *
 * Deux parcours distincts plutot qu'un seul enorme fichier : les ecrans de
 * decouverte sont communs aux trois profils, et une question ajoutee cote
 * enseignant n'a pas a etre relue par un etablissement.
 *
 * Les reponses de l'intro sont transmises au second parcours : le profil
 * choisi reste dans `answers.role`, ce qui evite de le redemander et permet
 * a l'appelant de savoir quel type de compte creer.
 */
export function Signup({
  onDone,
  /** Profil impose par l'entree utilisee (lien « Publier une offre »). */
  presetRole,
  /**
   * La carte qu'on aurait choisie, quand elle n'est pas le role : le bouton
   * de la page des parents ouvre un compte eleve, mais le parcours doit
   * savoir que c'est un parent qui le remplit (19/12).
   */
  presetCarte,
}: {
  onDone: (role: Role, answers: Answers) => void | Promise<void>
  presetRole?: Role
  presetCarte?: string
}) {
  const [role, setRole] = useState<Role | undefined>(presetRole)
  const navigate = useNavigate()
  const [introAnswers, setIntroAnswers] = useState<Answers>(
    presetRole ? { role: presetCarte ?? presetRole } : {},
  )

  if (!role) {
    return (
      <OnboardingFlow
        flow="intro"
        // Un retour et « Se connecter » dès le choix du profil (30/12) :
        // qui avait déjà un compte restait bloqué ici.
        onBackOut={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        connexion
        onDone={(answers) => {
          setIntroAnswers(answers)
          setRole(roleReel(answers))
        }}
      />
    )
  }

  const audience: Audience = AUDIENCE_BY_ROLE[role]

  return (
    <OnboardingFlow
      // Remonter le parcours remet le moteur a zero sur le nouveau fichier.
      key={audience}
      flow={audience}
      initialAnswers={introAnswers}
      // Revenir depuis le premier ecran du profil ramene au choix du profil,
      // au lieu de sortir de l'inscription sans prevenir. Une entree directe
      // (« Créer un compte » d'une page du site) y ramene aussi (19/12) :
      // sans cela, son premier ecran n'avait aucun retour.
      onBackOut={
        presetRole ? () => navigate('/inscription', { replace: true }) : () => setRole(undefined)
      }
      onDone={(answers) => onDone(role, answers)}
    />
  )
}

/** Les cartes du choix qui ouvrent un compte eleve. */
const CARTES_FAMILLE = ['FAMILY', 'FAMILY_PARENT']

/**
 * Le profil reel, derriere la carte choisie.
 *
 * --- Pourquoi une carte de moins que de profils ------------------------
 *
 * Le choix proposait « Parent d'eleve » et « Universitaire » cote a cote.
 * Deux cartes pour une meme famille : le parent d'un lyceen hesitait, et
 * l'eleve de terminale qui s'inscrit seul ne se reconnaissait dans aucune
 * des deux. Il n'y a plus qu'une carte, « Eleve ou etudiant », suivie
 * d'une question simple : « Etes-vous parent ? ».
 *
 * --- Pourquoi les roles de la base ne bougent pas ----------------------
 *
 * `PARENT` et `STUDENT` restent deux roles distincts dans Postgres. Ils
 * sont ecrits dans `profiles.role`, et surtout dans les politiques RLS :
 * un parent voit les seances de ses enfants, un etudiant majeur voit les
 * siennes. Les fondre en un seul role voudrait dire reecrire ces
 * politiques, et une erreur a cet endroit ouvre les donnees d'un enfant a
 * quelqu'un d'autre.
 *
 * `FAMILY` ne vit donc que le temps du choix. Il n'est jamais ecrit nulle
 * part : cette fonction le traduit avant que le parcours ne commence.
 */
export function roleReel(reponses: Answers): Role {
  const choisi = reponses.role
  // `FAMILY` ouvrait deux parcours jusqu'au 30/10 : la question
  // « Etes-vous parent ? » departageait `PARENT` et `STUDENT`. Le role
  // parent a disparu, donc la question aussi — elle n'avait plus qu'une
  // reponse.
  //
  // La carte « Parent » est revenue le 19/12 (revue du site) : un parent ne
  // se reconnaissait pas dans « Eleve ou etudiant ». Elle ouvre le meme
  // compte, au nom de l'enfant ; seul un ecran du parcours eleve, conditionne
  // sur `FAMILY_PARENT`, le lui explique.
  return CARTES_FAMILLE.includes(String(choisi)) ? 'STUDENT' : (choisi as Role)
}
