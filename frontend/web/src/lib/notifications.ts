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
}

export function cheminDuSite(chemin: string | null): string | null {
  if (!chemin) return null
  // Le salon de recrutement : `/rooms/:id` pour l'application, `/recrutement/:id` ici.
  const salon = chemin.match(/^\/rooms\/([^/]+)$/)
  if (salon) return `/recrutement/${salon[1]}`
  if (MEMES.some((forme) => forme.test(chemin))) return chemin
  return TRADUITS[chemin] ?? null
}

/** « 9+ » au-delà : un compte exact n'aide plus à décider d'ouvrir. */
export const pastille = (nonLues: number): string =>
  nonLues > 9 ? '9+' : String(nonLues)
