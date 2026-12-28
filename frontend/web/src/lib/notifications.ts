/**
 * Où mène une notification, sur le site.
 *
 * Le serveur écrit un seul chemin, celui de l'application mobile : c'est elle
 * qui a eu des notifications la première. La plupart des adresses sont les
 * mêmes des deux côtés ; celles qui diffèrent se traduisent ici.
 *
 * Un chemin inconnu rend `null`, et la ligne se lit sans se toucher. Un lien
 * qui ne mène nulle part est pire qu'absent.
 */
const MEMES = [
  /^\/direct\/[^/]+\/salle$/,
  /^\/direct\/[^/]+\/rediffusion$/,
  /^\/seances\/[^/]+$/,
  /^\/cours\/[^/]+$/,
  // Une demande pour rejoindre une classe (20/12) : le profil de l'élève.
  /^\/demandes-groupe\/[^/]+$/,
  /*
   * Les relances et le rapport de la semaine (23/12). Le serveur les écrit
   * depuis le 20/12, et ces quatre adresses n'étaient pas reconnues ici :
   * « Faites votre premier quiz » s'affichait sans aucun bouton. L'épreuve
   * ne lisait que les chemins écrits entre accents graves.
   */
  /^\/direct$/,
  /^\/quiz$/,
  /^\/examens$/,
  /^\/rapport$/,
]

const TRADUITS: Record<string, string> = {
  '/teacher/identity': '/profil/dossier',
  '/teacher/tests': '/tests',
  '/teacher/applications': '/candidatures',
  '/teacher/offers': '/offres',
  '/institution/jobs': '/offres',
  '/institution/promotions': '/mises-en-avant',
  '/discussions': '/messages',
  // Une demande de cours à domicile reçue (17/12).
  '/teacher/tutoring': '/domicile',
  // La vérification de l'établissement, par l'équipe (23/12).
  '/institution/profile': '/profil',
  // Une demande d'inscription arrivée par le lien d'une classe (28/12).
  '/institution': '/configuration',
  // La réponse de l'établissement à un élève (28/12).
  '/eleve': '/accueil',
}

export function cheminDuSite(chemin: string | null): string | null {
  if (!chemin) return null
  // Le salon de recrutement : `/rooms/:id` pour l'application, `/recrutement/:id` ici.
  const salon = chemin.match(/^\/rooms\/([^/]+)$/)
  if (salon) return `/recrutement/${salon[1]}`
  if (MEMES.some((forme) => forme.test(chemin))) return chemin
  return TRADUITS[chemin] ?? null
}

/**
 * Le mot du bouton, d'après l'endroit où mène la notification (23/12).
 *
 * Demande du propriétaire : une action claire dans la carte, pour celles qui
 * mènent quelque part. « Ouvrir » ne disait pas quoi : le bouton nomme ce
 * qu'on obtient. Une adresse du site sans mot ici est un oubli, et l'épreuve
 * le signale.
 */
const MOTS: [RegExp, string][] = [
  [/\/salle$/, 'Entrer dans la salle'],
  [/\/rediffusion$/, 'Voir l’enregistrement'],
  [/^\/seances\/[^/]+$/, 'Voir ma présence'],
  [/^\/cours\/[^/]+$/, 'Voir le cours'],
  [/^\/demandes-groupe\/[^/]+$/, 'Voir la demande'],
  [/^\/recrutement\/[^/]+$/, 'Ouvrir le recrutement'],
  [/^\/direct$/, 'Voir les cours en direct'],
  [/^\/quiz$/, 'Faire un quiz'],
  [/^\/examens$/, 'Passer un examen blanc'],
  [/^\/rapport$/, 'Voir mon rapport'],
  [/^\/profil\/dossier$/, 'Ouvrir mon dossier'],
  [/^\/profil$/, 'Voir mon établissement'],
  [/^\/tests$/, 'Passer un test de compétence'],
  [/^\/candidatures$/, 'Voir mes candidatures'],
  [/^\/offres$/, 'Voir les offres'],
  [/^\/mises-en-avant$/, 'Voir mes annonces'],
  [/^\/messages$/, 'Ouvrir les messages'],
  [/^\/domicile$/, 'Voir la demande de cours'],
  // Les demandes d'inscription se lisent dans leur classe (28/12).
  [/^\/configuration$/, 'Voir les demandes'],
  [/^\/accueil$/, 'Aller à mon accueil'],
]

/**
 * L'action d'une notification : où elle mène sur le site, et le mot de son
 * bouton. Nul quand elle ne mène nulle part : la carte se lit, sans bouton.
 */
export function actionDe(chemin: string | null): { vers: string; mot: string } | null {
  const vers = cheminDuSite(chemin)
  if (!vers) return null
  const mot = MOTS.find(([forme]) => forme.test(vers))?.[1]
  return { vers, mot: mot ?? 'Ouvrir' }
}

/** « 9+ » au-delà : un compte exact n'aide plus à décider d'ouvrir. */
export const pastille = (nonLues: number): string =>
  nonLues > 9 ? '9+' : String(nonLues)
