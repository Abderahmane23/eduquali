/** Formatage partage — memes conventions que l'application mobile. */

const CURRENCY = 'GNF'

/**
 * La part retenue sur la vente d'un cours video.
 *
 * 0,20 : le taux arrete le 08/12 par le proprietaire. Il etait monte a 0,30
 * le 22/10 — le contrat annoncait deux prix pour le meme geste, « 30 % de
 * commission » et « paiement unique de 100 000 GNF », et c'est la commission
 * qui avait ete retenue, parce qu'un professeur guineen ne peut pas avancer
 * deux mois d'abonnement avant sa premiere vente. Ce raisonnement tient ; le
 * taux est revenu a 0,20.
 *
 * C'est desormais LE taux de la plateforme, et plus seulement celui des cours
 * video : une seance en direct se partageait a 60/40 dans
 * `revenus_enseignant`, pendant que le Worker encaissait au taux des cours
 * video. Deux taux pour un meme geste, et aucun ecran ne pouvait les dire
 * juste tous les deux. Migration 0069.
 *
 * Elle etait ecrite DEUX fois dans ce depot, en dur, sous la forme
 * `prix * 0.8` — dont une fois sous un commentaire annoncant « les
 * constantes partagees ». Les deux endroits appellent `netVente`
 * desormais, et une epreuve compare ce taux a
 * `shared/formules/formules.json`, que lisent aussi le mobile et le Worker.
 */
export const COMMISSION_VENTE = 0.2

/**
 * Ce que touche le professeur sur un cours vendu.
 *
 * La commission se calcule sur le prix affiche, pas en plus : l'eleve paie
 * ce qu'il voit, et le professeur sait ce qui lui revient.
 */
export const netVente = (prix: number): number =>
  Math.round(prix * (1 - COMMISSION_VENTE))

const number = new Intl.NumberFormat('fr-FR')
const longDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export const money = (value: number): string =>
  `${number.format(value)} ${CURRENCY}`

/**
 * Le prix d'un cours vidéo (30/12) : « Gratuit » à zéro, jamais « 0 GNF ».
 * Une seule fonction pour tous les écrans, élève, professeur et école.
 */
export const prixDuCours = (prix: number): string =>
  prix > 0 ? money(prix) : 'Gratuit'

/** Fourchette de rémunération, ou `null` si l'offre ne la publié pas. */
export function salaryRange(
  min: number | undefined,
  max: number | undefined,
  published: boolean,
): string | null {
  if (!published || (min == null && max == null)) return null
  if (min != null && max != null && min !== max) {
    return `${number.format(min)} – ${money(max)}`
  }
  return money((min ?? max)!)
}

/**
 * Le tarif horaire d'une offre de cours a domicile, tel qu'il s'affiche.
 *
 * --- Pourquoi un intervalle ---------------------------------------------
 *
 * Jusqu'au 22/10 une offre portait **un** prix. En Guinee le tarif se
 * negocie — cette page l'ecrit elle-meme : « Les tarifs affiches sont un
 * point de depart : on negocie toujours avec les parents. » Un nombre unique
 * disait donc le contraire de ce que tout le monde fait, et chaque famille
 * devait ecrire pour savoir si c'etait discutable.
 *
 * --- Pourquoi ici, et eprouve contre une fixture partagee ----------------
 *
 * La meme regle existe cote mobile dans `core/utils/tarif.dart`. Les deux
 * sont eprouvees contre `shared/tarifs/intervalles.json` : une formule
 * ecrite deux fois diverge deux fois, et c'est exactement ce qui est arrive
 * a l'heure, affichee « 17 h 00 » ici et « 17:00 » dans l'application pour
 * la meme seance.
 *
 * Rend `null` quand il n'y a rien d'affichable : pas de plancher, un
 * plancher a zero — une heure gratuite se dit en toutes lettres, pas avec un
 * zero dans une grille de tarifs — ou un plafond **sous** le plancher. Ce
 * dernier cas n'est pas corrige en silence en inversant les deux bornes :
 * inverser ferait annoncer un tarif que le professeur n'a jamais ecrit.
 */
export function hourlyRange(
  min: number | null | undefined,
  max: number | null | undefined,
): string | null {
  if (min == null || min <= 0) return null
  if (max != null && max < min) return null
  if (max == null || max === min) return `${money(min)} / h`
  // L'unite n'est ecrite qu'une fois : « 50 000 GNF – 80 000 GNF » repete
  // une unite qui n'a pas change entre les deux nombres.
  return `${number.format(min)} – ${money(max)} / h`
}

export const formatDate = (iso: string): string => longDate.format(new Date(iso))

/**
 * « de Mathématiques », « d’Anglais », avec l'espace devant : la suite de
 * « Votre séance ». Rien quand la matière manque. L'élision suit la lettre
 * (voyelle ou h) : toutes les matières du programme ont un h muet.
 */
export function deLaMatiere(matiere?: string | null): string {
  const nom = (matiere ?? '').trim()
  if (nom === '') return ''
  return /^[aeiouyhàâéèêîôû]/i.test(nom) ? ` d’${nom}` : ` de ${nom}`
}

export const publishedOn = (iso: string): string =>
  `Publiée le ${formatDate(iso)}`

/** Durée relative compacte. */
export function relative(iso: string): string {
  const diff = Date.now() - Date.parse(iso)
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'hier'
  if (days < 30) return `il y a ${days} j`
  const months = Math.floor(days / 30)
  if (months < 12) return `il y a ${months} mois`
  // « 1 an », « 2 ans » (31/12) : « an(s) » se lisait sous chaque vieux cours.
  const ans = Math.floor(days / 365)
  return ans <= 1 ? 'il y a 1 an' : `il y a ${ans} ans`
}

/** Chronomètre du test : « 14:05 ». */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

/**
 * Une duree : « 48 min », « 1 h », « 1 h 02 ».
 *
 * --- Pourquoi elle est ici, et pas dans l'ecran qui l'affiche -----------
 *
 * Trois ecrans ecrivaient leur propre version, et l'une d'elles oubliait le
 * zero : un cours d'une heure et deux minutes s'affichait « 1 h 2 ».
 * Constate en pilotant le site a 1440 points — la carte du catalogue
 * annoncait « 3 chapitres · 6 videos · 1 h 2 ». Sa propre documentation
 * promettait pourtant « 1 h 12 ».
 *
 * En francais, les minutes s'ecrivent sur deux chiffres apres l'heure :
 * « 1 h 02 ». Sans le zero, le lecteur hesite entre deux minutes et vingt.
 *
 * Le meme defaut avait deja ete corrige dans l'application mobile. Il avait
 * survecu ici parce que chaque ecran portait sa copie — d'ou cette
 * fonction, et une seule.
 */
export function duree(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  if (total < 60) return `${total} min`
  const heures = Math.floor(total / 60)
  const reste = total % 60
  return reste === 0
    ? `${heures} h`
    : `${heures} h ${String(reste).padStart(2, '0')}`
}

/** La meme duree, donnee en secondes. */
export const dureeSecondes = (secondes: number): string =>
  duree(Math.round(secondes / 60))

export const initials = (first: string, last: string): string =>
  `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || '?'

export const experienceLabel = (years: number): string =>
  years <= 0
    ? 'Débutant'
    : years === 1
      ? '1 an d’expérience'
      : `${years} ans d’expérience`

export const contractLabel = (code: string): string =>
  ({
    PERMANENT: 'CDI',
    FIXED_TERM: 'CDD',
    HOURLY: 'Vacation',
    INTERNSHIP: 'Stage',
  })[code] ?? code

export const availabilityLabel = (code: string): string =>
  ({
    AVAILABLE: 'Disponible',
    AVAILABLE_SOON: 'Bientôt disponible',
    UNAVAILABLE: 'Indisponible',
  })[code] ?? code

export const applicationStatusLabel = (code: string): string =>
  ({
    SENT: 'Candidature envoyée',
    VIEWED: 'Vue',
    SHORTLISTED: 'Présélectionné',
    INTERVIEW: 'Entretien',
    OFFER_RECEIVED: 'Offre reçue',
    ACCEPTED: 'Acceptée',
    REJECTED: 'Refusée',
    HIRED: 'Recruté',
  })[code] ?? code

/** Le rôle d'un compte, en français : la supervision affichait « STUDENT ». */
export const roleLabel = (code: string): string =>
  ({
    STUDENT: 'Élève',
    TEACHER: 'Professeur',
    INSTITUTION: 'Établissement',
    ADMIN: 'Équipe EduQuali',
  })[code] ?? code

/** L'abonnement d'un compte, sous le nom qu'on lui vend. */
export const abonnementLabel = (code: string): string =>
  ({ FREE: 'Gratuit', PRO: 'Découverte', MASTER: 'Illimité' })[code] ?? code

export const institutionTypeLabel = (code: string): string =>
  ({
    SCHOOL: 'École',
    HIGH_SCHOOL: 'Lycée',
    UNIVERSITY: 'Université',
    INSTITUTE: 'Institut',
    // Les cabinets de formation sont des clients (28/12) : ils se rangent ici.
    TRAINING_CENTER: 'Cabinet ou centre de formation',
    OTHER: 'Établissement',
  })[code] ?? code

/**
 * Une durée en heures et minutes (27/12) : « 45 min », « 12 h 05 », « 3 h ».
 *
 * Les minutes suivies sont comptées par le serveur, à la minute ; on les dit
 * en heures dès qu'il y en a une, parce qu'« 1 240 min » ne se lit pas d'un
 * coup d'œil et « 20 h 40 » si.
 */
export function dureeEnMots(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  if (total < 60) return `${total} min`
  const heures = Math.floor(total / 60)
  const reste = total % 60
  return reste === 0 ? `${heures} h` : `${heures} h ${String(reste).padStart(2, '0')}`
}
