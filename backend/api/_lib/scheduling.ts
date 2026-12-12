/**
 * Les créneaux, et la génération des séances.
 *
 * La liste des créneaux vit dans `shared/scheduling/slots.json` — une seule
 * source, copiée vers les deux clients par `shared/onboarding/sync.mjs`, qui
 * vérifie au passage que chaque créneau dure exactement une séance. Ce module
 * en est le lecteur côté serveur.
 *
 * Pourquoi un fichier et non six constantes ici : ces créneaux apparaissent
 * dans le formulaire du professeur, la grille de l'élève, ce générateur et une
 * validation d'inscription. Quatre copies finissent par diverger — ce dépôt a
 * déjà payé cette erreur sur le référentiel des matières, sur les seuils
 * d'affichage et sur le taux de commission.
 */

import slotsFile from '../../../shared/scheduling/slots.json' with { type: 'json' }

export type Weekday = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN'

export interface Slot {
  id: string
  label: string
  days: Weekday[]
  /** « 18:00 » */
  start: string
  /** « 19:30 » */
  end: string
}

/** Durée d'une séance, en minutes. */
export const SESSION_MINUTES: number = slotsFile.sessionMinutes

export const SLOTS: Slot[] = slotsFile.slots as Slot[]

export const WEEKDAY_LABELS: Record<string, string> = slotsFile.weekdayLabels

/** Un créneau par identifiant, ou `undefined` si inconnu. */
export function slotById(id: string): Slot | undefined {
  return SLOTS.find((s) => s.id === id)
}

/**
 * Les identifiants valides. Sert à refuser un créneau inventé côté client.
 *
 * La liste n'est pas recopiée en contrainte SQL : une contrainte à mettre à
 * jour à chaque changement d'horaire finirait par mentir, et c'est ici que le
 * refus doit se faire — au moment où une valeur entre.
 */
export function isKnownSlot(id: string): boolean {
  return SLOTS.some((s) => s.id === id)
}

/** Les jours de la semaine, dans l'ordre JavaScript (`Date.getUTCDay`). */
const ORDRE: Weekday[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

/**
 * Le décalage horaire de la Guinée.
 *
 * **UTC+0, toute l'année, sans heure d'été.** C'est ce qui permet de composer
 * un instant à partir d'une heure locale sans bibliothèque de fuseaux : « 18 h
 * à Conakry » est « 18 h UTC ». Écrit ici parce que cette hypothèse est la
 * seule raison pour laquelle le calcul ci-dessous est juste, et qu'elle
 * cesserait de l'être le jour d'une ouverture en Côte d'Ivoire ou au Sénégal.
 */
export const GUINEA_UTC_OFFSET_HOURS = 0

/** « 18:30 » → `{ hours: 18, minutes: 30 }`, ou `null` si mal formé. */
function parseTime(value: string): { hours: number; minutes: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!m) return null
  const hours = Number(m[1])
  const minutes = Number(m[2])
  if (hours > 23 || minutes > 59) return null
  return { hours, minutes }
}

/** La durée d'un créneau, en minutes. */
export function slotMinutes(slot: Slot): number | null {
  const debut = parseTime(slot.start)
  const fin = parseTime(slot.end)
  if (!debut || !fin) return null
  return fin.hours * 60 + fin.minutes - (debut.hours * 60 + debut.minutes)
}

/** Une séance à créer : le moment, et le créneau dont elle vient. */
export interface PlannedOccurrence {
  slotId: string
  startsAt: Date
  durationMinutes: number
}

/**
 * Les occurrences d'un ensemble de créneaux, sur les `weeks` prochaines
 * semaines.
 *
 * Rendues triées, et **toujours dans le futur** : regénérer ne doit pas créer
 * des séances passées, qu'on ne pourrait ni annuler ni tenir.
 *
 * Un créneau inconnu est ignoré en silence ici — c'est l'écriture du cours qui
 * doit le refuser, pas le générateur, qui tourne sans personne pour lire son
 * erreur.
 */
/**
 * Un creneau choisi : une plage, et le jour ou elle tombe.
 *
 * --- Pourquoi un identifiant composite, et non deux champs --------------
 *
 * Le modele d'origine donnait une plage pour **plusieurs jours en bloc** :
 * `WD_18` signifie « lundi a vendredi, 18 h – 19 h 30 ». Un professeur qui
 * cochait `WD_18` s'engageait sur cinq seances par semaine sans que l'ecran
 * le dise, et il ne pouvait pas en choisir trois.
 *
 * La demande du 25/10 — sept jours, quatre creneaux au plus — veut donc des
 * paires. Trois formes etaient possibles ; celle-ci a ete choisie pour une
 * raison de migration :
 *
 *   * deux colonnes : il faudrait changer `live_courses.slot_ids`, qui est un
 *     `text[]`, et donc migrer les cours deja publies ;
 *   * un objet `{ day, slotId }` par element : le JSON et la colonne
 *     changent tous les deux ;
 *   * **`'MON:WD_18'`** : la colonne reste un tableau de chaines, la forme du
 *     JSON ne change pas, et un identifiant nu garde son sens.
 *
 * **La compatibilite n'est pas un detail ici** : les cours deja en ligne
 * portent `['WD_18']`. Un identifiant sans deux-points vaut donc toujours
 * « tous les jours de cette plage », et leurs seances continuent de se
 * generer comme avant. Rien a migrer, rien a reprendre a la main.
 */
export interface CreneauChoisi {
  jour: Weekday | null
  slotId: string
}

/**
 * --- La troisième forme : une date et une heure écrites (28/10) ---------
 *
 * `'2026-11-03T18:30'`. Une séance, à ce moment-là, et pas une récurrence.
 *
 * Pourquoi l'ajouter plutôt que de remplacer la liste fermée : les six plages
 * du fichier partagé décrivent **quand les familles sont disponibles** — le
 * soir après les devoirs, le samedi dans la journée. Elles ont une valeur de
 * défaut. Ce qu'elles n'avaient pas, c'est la possibilité d'en sortir : un
 * professeur qui veut 16 h 30 le mardi n'avait aucun moyen de le dire, et
 * « choisir dans une liste » devenait « renoncer ».
 *
 * La colonne ne change pas. `live_courses.slot_ids` reste un tableau de
 * chaînes, et les trois formes y cohabitent :
 *
 *   | Écrit             | Veut dire                                  |
 *   |-------------------|--------------------------------------------|
 *   | `WD_18`           | tous les jours de la plage *(avant 25/10)* |
 *   | `MON:WD_18`       | un jour de la plage, chaque semaine        |
 *   | `2026-11-03T18:30`| **une** séance, ce jour-là, à cette heure  |
 *
 * La durée d'une séance libre est `SESSION_MINUTES` — la même que celle que
 * le fichier partagé impose aux six plages. Laisser le professeur écrire
 * aussi sa durée aurait fait trois champs, et une séance de 20 minutes
 * vendue au prix d'une séance en est une autre discussion.
 */
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{1,2}):(\d{2})$/

/**
 * Jusqu'où une date écrite est acceptée. Six mois.
 *
 * Une borne existe parce que le générateur **crée la séance tout de suite**
 * pour une date libre, sans attendre la fenêtre de quatre semaines : une
 * faute de frappe sur l'année — 2062 pour 2026 — poserait sinon une séance
 * dans l'agenda pour trente-six ans, que personne ne verrait jamais et que
 * rien ne nettoierait.
 *
 * Lue dans le fichier partagé, comme tout le reste de ce module : le
 * formulaire doit poser **la même** limite sur son champ `max`, sans quoi il
 * accepte une date que le serveur refuse — un refus après le clic, qui est
 * la pire des deux façons de dire non.
 */
export const HORIZON_JOURS: number = slotsFile.horizonDays

/**
 * Lit `'2026-11-03T18:30'`, ou `null` si ce n'est pas cette forme.
 *
 * L'heure est lue **comme une heure de Conakry**, donc comme de l'UTC
 * (`GUINEA_UTC_OFFSET_HOURS`). Passer par `new Date('2026-11-03T18:30')`
 * serait l'erreur à ne pas faire : sans fuseau écrit, cette forme est lue
 * dans le fuseau **de la machine** — celui du navigateur du professeur, puis
 * celui du Worker. Deux lectures, deux instants, et un cours qui ne commence
 * pas à l'heure annoncée.
 *
 * Le contrôle de réalité compte autant que la forme : `2026-02-31T18:30`
 * s'écrit sans faute et n'existe pas. On recompose la date et on vérifie
 * qu'elle rend bien les trois nombres qu'on y a mis, parce que `Date.UTC`
 * **reporte** silencieusement le 31 février au 3 mars.
 */
export function lireInstant(brut: string): Date | null {
  const m = INSTANT.exec(brut)
  if (!m) return null

  const annee = Number(m[1])
  const mois = Number(m[2])
  const jour = Number(m[3])
  const heures = Number(m[4])
  const minutes = Number(m[5])

  if (mois < 1 || mois > 12 || jour < 1 || jour > 31) return null
  if (heures > 23 || minutes > 59) return null

  const date = new Date(
    Date.UTC(
      annee,
      mois - 1,
      jour,
      heures - GUINEA_UTC_OFFSET_HOURS,
      minutes,
      0,
      0,
    ),
  )

  if (
    date.getUTCFullYear() !== annee
    || date.getUTCMonth() !== mois - 1
    || date.getUTCDate() !== jour
  ) {
    return null
  }

  return date
}

/**
 * Lit `'MON:WD_18'`, ou `'WD_18'` seul.
 *
 * Rend `jour: null` pour un identifiant nu, ce qui veut dire « tous les jours
 * que cette plage sert ». C'est la forme des cours publies avant le 25/10.
 */
export function lireCreneau(brut: string): CreneauChoisi {
  const coupe = brut.indexOf(':')
  if (coupe < 0) return { jour: null, slotId: brut }

  const jour = brut.slice(0, coupe) as Weekday
  return {
    jour: ORDRE.includes(jour) ? jour : null,
    slotId: brut.slice(coupe + 1),
  }
}

/**
 * Ce creneau est-il possible ?
 *
 * Deux refus, et le second est celui qui compte : une plage qui ne sert pas
 * ce jour-la. `'SUN:WD_18'` est syntaxiquement valable et n'existe pas — le
 * jeu partage ne donne `WD_18` que du lundi au vendredi.
 *
 * Sans ce controle, le cours s'ecrirait et **aucune seance ne serait
 * generee** : `occurrencesFor` ignore en silence un jour que la plage ne
 * sert pas. Le professeur verrait « cours publie » et pas une seule seance,
 * ce qui est exactement la forme de panne que ce depot produit le plus.
 */
export function creneauPossible(
  brut: string,
  /**
   * Le moment où l'on juge. Paramètre et non `new Date()` enterré dedans :
   * une épreuve qui doit avancer l'horloge pour vérifier un refus n'est pas
   * une épreuve qu'on écrit.
   */
  maintenant: Date = new Date(),
): boolean {
  /*
   * La forme libre d'abord, et ce n'est pas un goût d'ordre : `lireCreneau`
   * coupe au **premier** deux-points, donc `'2026-11-03T18:30'` lui donnerait
   * `{ jour: null, slotId: '30' }`. Elle rendrait `false`, ce qui est le bon
   * refus pour une mauvaise raison — et le jour où une plage s'appellerait
   * `30`, elle rendrait `true` pour une pire raison encore.
   */
  const instant = lireInstant(brut)
  if (instant) {
    // Le passé est refusé **ici** et pas seulement ignoré par le générateur.
    // C'est tout l'enjeu : `occurrencesFor` écarte le passé en silence, donc
    // sans ce refus un professeur qui se trompe d'une journée verrait
    // « cours publié » et pas une seule séance. C'est la forme de panne que
    // ce dépôt produit le plus : un état normal à la place d'une erreur.
    if (instant.getTime() <= maintenant.getTime()) return false

    const limite = maintenant.getTime() + HORIZON_JOURS * 24 * 60 * 60 * 1000
    return instant.getTime() <= limite
  }

  const { jour, slotId } = lireCreneau(brut)
  const slot = slotById(slotId)
  if (!slot) return false
  return jour === null || slot.days.includes(jour)
}

/**
 * Pourquoi ce créneau est refusé, en une phrase pour le professeur.
 *
 * `creneauPossible` suffit à refuser ; elle ne suffit pas à **expliquer**, et
 * « Créneau inconnu : 2026-10-20T18:30 » est un message qui envoie chercher
 * une faute de frappe là où il n'y en a pas. Rend `null` quand le créneau
 * passe.
 */
export function refusDuCreneau(
  brut: string,
  maintenant: Date = new Date(),
): string | null {
  if (creneauPossible(brut, maintenant)) return null

  const instant = lireInstant(brut)
  if (instant) {
    if (instant.getTime() <= maintenant.getTime()) {
      return `La date ${brut.slice(0, 10)} est déjà passée.`
    }
    return `La date ${brut.slice(0, 10)} est trop loin : ${HORIZON_JOURS} jours au plus.`
  }

  if (INSTANT.test(brut)) return `La date ${brut.slice(0, 10)} n'existe pas.`

  return `Créneau inconnu : ${brut}.`
}

export function occurrencesFor(
  slotIds: string[],
  options: { from?: Date; weeks?: number } = {},
): PlannedOccurrence[] {
  const depart = options.from ?? new Date()
  const semaines = options.weeks ?? 4
  const occurrences: PlannedOccurrence[] = []

  for (const brut of slotIds) {
    /*
     * Une date écrite ne se balaie pas : elle rend **une** occurrence, ou
     * aucune si elle est passée.
     *
     * Et elle ne respecte pas `weeks`, délibérément. `weeks` borne la
     * fenêtre d'une **récurrence** — un mois d'agenda visible, regarni à
     * chaque passage du cron. Une date précise est un engagement unique : la
     * repousser hors de la fenêtre la ferait apparaître trois semaines avant
     * la séance, et un élève ne pourrait pas réserver une séance annoncée
     * pour dans deux mois. C'est `HORIZON_JOURS`, au moment de l'écriture,
     * qui borne cette forme-là.
     */
    const instant = lireInstant(brut)
    if (instant) {
      if (instant.getTime() > depart.getTime()) {
        occurrences.push({
          slotId: brut,
          startsAt: instant,
          durationMinutes: SESSION_MINUTES,
        })
      }
      continue
    }

    // Un identifiant nu garde son sens : tous les jours de la plage. C'est
    // ce que portent les cours publies avant le 25/10.
    const { jour: jourChoisi, slotId } = lireCreneau(brut)
    const slot = slotById(slotId)
    if (!slot) continue
    const heure = parseTime(slot.start)
    const duree = slotMinutes(slot)
    if (!heure || duree == null) continue

    // On balaie jour par jour plutôt que de calculer le prochain lundi : un
    // calcul de « prochain jour J » est l'endroit classique des erreurs de
    // bord, et 7 × 4 itérations ne coûtent rien.
    for (let decalage = 0; decalage < semaines * 7; decalage++) {
      const jour = new Date(
        Date.UTC(
          depart.getUTCFullYear(),
          depart.getUTCMonth(),
          depart.getUTCDate() + decalage,
          heure.hours - GUINEA_UTC_OFFSET_HOURS,
          heure.minutes,
          0,
          0,
        ),
      )
      const nomDuJour = ORDRE[jour.getUTCDay()]
      if (!slot.days.includes(nomDuJour)) continue
      // Le jour choisi, quand il y en a un. Sans ce filtre, cocher le lundi
      // creerait aussi les quatre autres jours de la plage — et un
      // professeur qui s'engage pour une seance en tiendrait cinq.
      if (jourChoisi !== null && nomDuJour !== jourChoisi) continue
      // Une séance qui a déjà commencé ne se crée pas.
      if (jour.getTime() <= depart.getTime()) continue

      occurrences.push({
        // L'identifiant **tel qu'il a ete choisi**, composite compris : c'est
        // lui que la seance garde, et c'est par lui qu'on la retrouve. Y
        // mettre `slot.id` nu perdrait le jour, et deux seances du meme
        // creneau deviendraient indistinguables.
        slotId: brut,
        startsAt: jour,
        durationMinutes: duree,
      })
    }
  }

  return occurrences.sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  )
}
