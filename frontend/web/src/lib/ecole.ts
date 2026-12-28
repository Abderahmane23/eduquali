import type {
  PresenceDUnEleve,
  TableauEcole,
} from '../api/server'

/**
 * Ce que le tableau de bord d'une école dit, et dans quel ordre.
 *
 * --- Pourquoi ces règles vivent ici ------------------------------------
 *
 * Le serveur rend des comptes : des places, des présences, des minutes. Ce
 * module en tire ce qu'un directeur lit — une part, une phrase, la prochaine
 * chose à faire. Aucune de ces règles n'ouvre un droit ; elles décident
 * seulement de ce qui s'affiche, et elles se trompent sans rien lever : une
 * division par zéro donne « NaN % », un tri inversé met en tête les élèves
 * qui vont bien.
 */

/** La part suivie, entre 0 et 1. Zéro quand il n'y a rien à suivre. */
export function part(suivies: number, dues: number): number {
  if (!(dues > 0)) return 0
  return Math.min(1, Math.max(0, suivies / dues))
}

/**
 * « 18 sur 20 », et non « 90 % ».
 *
 * Le dénombrable se lit sans calcul et se vérifie : vingt places, deux
 * absences. Un pourcentage sur quatre places dit « 75 % » d'une seule
 * absence, et fait plus de bruit que le fait.
 */
export function surCombien(suivies: number, dues: number): string {
  return `${suivies} sur ${dues}`
}

/** « 1 séance », « 3 séances » : l'accord, une fois pour toutes. */
export function pluriel(nombre: number, un: string, plusieurs: string): string {
  return `${nombre} ${nombre > 1 ? plusieurs : un}`
}

/**
 * Une école qui n'a encore rien configuré.
 *
 * Sans classe, tous les chiffres valent zéro : un tableau de zéros ne dit pas
 * « rien ne va », il dit « rien n'est fait », et il faut le dire autrement —
 * par les trois gestes qui manquent.
 */
export function estVide(tableau: TableauEcole): boolean {
  return tableau.ecole.classes === 0
}

/**
 * Les semaines du graphique (20/12) : celles du serveur, ou des semaines
 * vides quand il n'en rend pas assez. Le graphique reste visible, pistes
 * vides, pour une école qui commence : il dit où la présence s'affichera.
 */
export function semainesAffichees(
  tableau: TableauEcole,
  aujourdhui: Date = new Date(),
): TableauEcole['parSemaine'] {
  if (tableau.parSemaine.length >= 2) return tableau.parSemaine
  const n = Math.min(13, Math.max(4, Math.round(tableau.jours / 7)))
  const lundi = new Date(aujourdhui)
  lundi.setHours(0, 0, 0, 0)
  lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7))
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(lundi)
    d.setDate(lundi.getDate() - 7 * (n - 1 - i))
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return tableau.parSemaine.find((s) => s.semaine === iso) ?? { semaine: iso, places: 0, presences: 0 }
  })
}

/** Une chose à faire, et où elle se fait. */
export interface AFaire {
  cle: 'professeurs' | 'eleves' | 'demandes' | 'invites' | 'candidatures' | 'seances'
  titre: string
  vers: string
}

/**
 * Ce qui attend l'école, du plus bloquant au moins bloquant.
 *
 * L'ordre est celui de la dépendance : sans professeur, pas de séance ; sans
 * élève, personne à compter ; un élève invité qui n'a pas ouvert son compte
 * ne peut rien suivre. Les candidatures viennent après — elles attendent une
 * réponse, mais ne bloquent aucune classe.
 *
 * Trois au plus : une liste de sept choses à faire ne se lit pas, elle se
 * ferme.
 */
export function aFaire(tableau: TableauEcole): AFaire[] {
  const liste: AFaire[] = []
  const { ecole, seances, recrutement } = tableau

  if (ecole.professeurs === 0) {
    liste.push({
      cle: 'professeurs',
      titre: 'Ajoutez vos professeurs',
      vers: '/configuration',
    })
  }
  if (ecole.elevesSaisis === 0) {
    liste.push({
      cle: 'eleves',
      titre: 'Inscrivez vos élèves dans leurs classes',
      vers: '/configuration',
    })
  }
  // Les demandes arrivées par le lien d'une classe (28/12) : un élève attend.
  if (ecole.demandes && ecole.demandes > 0) {
    liste.push({
      cle: 'demandes',
      titre: `${pluriel(ecole.demandes, 'demande d’inscription attend', 'demandes d’inscription attendent')} votre réponse`,
      // Les demandes se lisent dans la fenêtre de leur classe (28/12).
      vers: '/configuration',
    })
  }
  if (ecole.elevesInvites > 0) {
    liste.push({
      cle: 'invites',
      titre:
        ecole.elevesInvites > 1
          ? `${ecole.elevesInvites} élèves invités n’ont pas encore ouvert leur compte`
          : '1 élève invité n’a pas encore ouvert son compte',
      vers: '/configuration',
    })
  }
  if (recrutement.candidaturesATraiter > 0) {
    liste.push({
      cle: 'candidatures',
      titre: `${pluriel(
        recrutement.candidaturesATraiter,
        'candidature attend',
        'candidatures attendent',
      )} votre réponse`,
      vers: '/candidatures',
    })
  }
  if (
    ecole.professeurs > 0
    && ecole.elevesInscrits > 0
    && seances.tenues === 0
    && seances.aVenir === 0
  ) {
    liste.push({
      cle: 'seances',
      titre: 'Aucune séance n’est programmée par vos professeurs',
      vers: '/configuration',
    })
  }
  return liste.slice(0, 3)
}

/**
 * Les élèves, ceux qu'il faut appeler d'abord.
 *
 * Trois groupes, dans cet ordre :
 *
 *   1. ceux qui avaient des séances et en ont le moins suivi — c'est pour eux
 *      que l'écran existe ;
 *   2. ceux qui n'avaient aucune séance sur la période : rien à leur dire ;
 *   3. les invités, qui n'ont pas encore de compte.
 *
 * À part égale, l'ordre alphabétique : une liste qui change d'ordre à chaque
 * ouverture fait chercher le même nom deux fois.
 */
export function aSuivreDAbord(eleves: PresenceDUnEleve[]): PresenceDUnEleve[] {
  const rang = (e: PresenceDUnEleve) =>
    e.statut === 'INVITED' ? 2 : e.places === 0 ? 1 : 0

  return [...eleves].sort((a, b) => {
    const ecart = rang(a) - rang(b)
    if (ecart !== 0) return ecart
    if (rang(a) === 0) {
      const parts = part(a.presences, a.places) - part(b.presences, b.places)
      if (parts !== 0) return parts
    }
    return a.nom.localeCompare(b.nom, 'fr')
  })
}

/**
 * Ce qu'on dit de la présence d'un élève.
 *
 * Un fait, jamais un reproche : « 1 séance sur 4 », pas « absent ». Le
 * directeur sait quoi en faire, et l'écran ne juge personne.
 */
export function presenceEnMots(eleve: PresenceDUnEleve): string {
  if (eleve.statut === 'INVITED') return 'Invité, compte pas encore ouvert'
  if (eleve.places === 0) return 'Aucune séance sur la période'
  const suivies = eleve.presences > 1 ? 'séances suivies' : 'séance suivie'
  return `${eleve.presences} ${suivies} sur ${eleve.places}`
}

/** « 8 déc. » : le lundi de la semaine, court, pour l'axe du graphique. */
export function semaineEnMots(iso: string): string {
  const jour = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(jour.getTime())) return ''
  return jour.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

/** « lun. 15 déc. · 16 h 00 » : quand une séance a lieu, comme on l'écrit. */
export function quandEnMots(iso: string): string {
  const quand = new Date(iso)
  if (Number.isNaN(quand.getTime())) return ''
  const jour = quand.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const heure = quand
    .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    .replace(':', ' h ')
  return `${jour} · ${heure}`
}
