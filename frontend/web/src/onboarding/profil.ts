import {
  competences,
  dossier,
  dossierComplet,
  eleveFiche,
  serveurDisponible,
} from '../api/server'
import type { Answers, Role } from './spec'

/**
 * Écrire les réponses repoussées après l'inscription.
 *
 * --- Pourquoi ce module existe -------------------------------------------
 *
 * L'inscription s'arrête à trois informations depuis le 08/12 — nom, prénom,
 * numéro. Les autres questions n'ont pas disparu : les matières d'un
 * professeur, la classe d'un élève et les horaires d'une école font marcher
 * le rapprochement.
 *
 * Elles sont posées plus tard, par le même moteur de parcours, et il faut
 * bien que quelqu'un les écrive. C'était le corps de `SignupRoute.onDone`,
 * collé entre la création du compte et la redirection ; il n'était
 * appelable qu'à l'inscription.
 *
 * **Ce que l'absence de ce module coûterait.** Le parcours demandait déjà
 * les matières et les classes, et jusqu'au 28/10 le site les jetait : un
 * professeur inscrit ici s'affichait sans aucune matière chez les familles,
 * son onglet d'offres restait vide, et aucune recherche par matière ne le
 * trouvait. Inscrit, visible, introuvable — trois pannes, aucune erreur.
 *
 * Couper l'inscription à trois champs sans déplacer cette écriture
 * reproduirait exactement cette panne, et de la même façon : sans rien
 * lever.
 */

/** Lit une réponse comme texte, vide si absente. */
const texte = (answers: Answers, cle: string): string => {
  const valeur = answers[cle]
  return valeur == null ? '' : String(valeur)
}

/** Lit une réponse comme liste de textes non vides. */
const liste = (answers: Answers, cle: string): string[] => {
  const valeur = answers[cle]
  return Array.isArray(valeur)
    ? valeur.map(String).filter((v) => v.trim() !== '')
    : []
}

/**
 * Ce qu'une personne a encore à déclarer, en une phrase.
 *
 * Sert le pop-up de fin d'inscription : « il reste N questions » ne dit pas
 * à quoi elles servent, et une question dont on ne voit pas l'usage ne se
 * répond pas.
 */
export function pourquoiCompleter(role: Role): string {
  switch (role) {
    case 'TEACHER':
      // Le fait, pas la promesse : c'est la recherche par matière qui le
      // trouve, et sans matière déclarée elle ne le trouve pas.
      return 'Sans vos matières et vos classes, aucune famille ne vous trouve '
        + 'en cherchant un professeur.'
    case 'INSTITUTION':
      // Ces réponses ne sont gardées nulle part pour l'instant : on ne
      // promet rien qu'elles ne font pas (16/12).
      return 'Quelques questions pour mieux connaître votre établissement.'
    case 'STUDENT':
      return 'Votre classe décide des cours qu’on vous montre.'
    default:
      return 'Quelques questions pour que la plateforme vous serve.'
  }
}

/**
 * Écrit ce qui a été répondu après l'inscription.
 *
 * Rend ce qui a été écrit, pour que l'écran puisse le dire. Ne lève pas : un
 * échec ici ne doit pas bloquer quelqu'un sur un écran de complétion — il
 * repassera, et c'est la même règle que celle qui laissait le compte
 * exister quand les compétences échouaient.
 */
export async function enregistrerLeProfil(
  role: Role,
  answers: Answers,
): Promise<{ competences: boolean; depotsEchoues: number }> {
  let ecrites = false
  let depotsEchoues = 0

  /*
   * --- Pourquoi chaque matière reçoit toutes les classes -----------------
   *
   * Le parcours pose deux listes à plat : les matières, puis les classes. Il
   * ne demande pas « quelles classes pour quelle matière », et le téléphone
   * fait le même produit croisé. Un professeur qui veut distinguer le fait
   * ensuite dans `/profil/competences`, qui existe pour cela.
   */
  if (role === 'TEACHER' && serveurDisponible) {
    const matieres = liste(answers, 'subject_ids')
    const classes = liste(answers, 'level_ids')

    if (matieres.length > 0 && classes.length > 0) {
      try {
        await competences.declarer(
          matieres.map((subjectId) => ({ subjectId, levelIds: classes })),
        )
        ecrites = true
      } catch {
        // Le professeur arrive sans matières et les déclare depuis son
        // dossier, ce qui est exactement l'état d'avant.
      }
    }
  }

  /*
   * Le reste du parcours du professeur (19/12) : ce qu'il cherche, s'il peut
   * déménager, ses heures — et son CV, son diplôme. Tout était perdu : seules
   * les matières partaient, et l'étape des documents disait « joint » à un
   * fichier qui ne quittait jamais le navigateur.
   */
  if (role === 'TEACHER' && serveurDisponible) {
    const preferences: Record<string, unknown> = {}
    if (Array.isArray(answers.service_types)) preferences.serviceTypes = answers.service_types
    if (typeof answers.mobility === 'string') preferences.mobility = answers.mobility
    if (estUnObjet(answers.home_availability)) preferences.tutoringHours = answers.home_availability
    if (estUnObjet(answers.availability)) preferences.workHours = answers.availability
    if (Object.keys(preferences).length > 0) {
      try {
        await dossierComplet.preferences(preferences)
      } catch {
        // Les heures se redonnent depuis le dossier ; l'accueil reste utilisable.
      }
    }

    const pieces: [string, 'CV' | 'DIPLOMA'][] = [
      ['cv_path', 'CV'],
      ['diploma_path', 'DIPLOMA'],
    ]
    for (const [cle, type] of pieces) {
      const fichier = answers[cle]
      if (!(fichier instanceof File)) continue
      try {
        await dossier.deposer(type, fichier)
      } catch {
        depotsEchoues += 1
      }
    }
  }

  /*
   * L'élève : sa classe (16/12). La question était posée, la réponse perdue —
   * `students.level_id` restait vide, et rien ne s'ordonnait selon elle.
   */
  if (role === 'STUDENT' && serveurDisponible) {
    const classe = texte(answers, 'level_id')
    if (classe) {
      try {
        await eleveFiche.classe(classe)
        ecrites = true
      } catch {
        // La classe se redonne depuis le profil ; l'accueil reste utilisable.
      }
    }
  }

  return { competences: ecrites, depotsEchoues }
}

function estUnObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof File)
}

/**
 * Ce que l'inscription transmet à `register`, et rien de plus.
 *
 * Trois informations, plus le mot de passe. Les champs de lieu ne sont plus
 * demandés depuis le 07/12, et les réponses du profil arrivent par
 * `enregistrerLeProfil` — les lire ici donnerait des chaînes vides, et une
 * chaîne vide envoyée à `register` est un champ qu'on croit rempli.
 */
export function infosDInscription(
  role: Role,
  answers: Answers,
): {
  firstName: string
  lastName: string
  phone: string
  password: string
  institutionName?: string
  institutionType?: string
} {
  const t = (cle: string) => texte(answers, cle)

  return {
    // Une école est nommée par son établissement, et son contact par son
    // responsable : `manager_name` partait en `firstName` et
    // `institutions.name` prenait cette valeur, donc l'établissement
    // s'appelait d'après son directeur.
    firstName:
      role === 'INSTITUTION' ? t('manager_name') || 'Direction' : t('first_name'),
    lastName: role === 'INSTITUTION' ? '' : t('last_name'),
    phone: t('phone'),
    // Sans elle, le compte s'ouvrait avec un secret partagé écrit dans le
    // bundle et n'appartenait à personne.
    password: t('password'),
    institutionName: t('institution_name') || undefined,
    institutionType: t('institution_type') || undefined,
  }
}
