/**
 * Le panneau de l'équipe a sa propre adresse (22/12) : `admin.eduquali.com`.
 *
 * Le même projet Cloudflare Pages sert les deux : c'est l'adresse qui décide
 * de l'application rendue. Une origine à part, donc une session à part — le
 * navigateur ne partage ni le jeton ni le stockage entre `eduquali.com` et
 * `admin.eduquali.com`. Ce qui protège les données reste le serveur, qui
 * vérifie le rôle à chaque appel.
 *
 * `admin.` en tête, et rien d'autre : `admin.eduquali.pages.dev` (l'adresse
 * de repli) et `admin.localhost` (le développement) entrent aussi.
 */
export const estLEspaceAdmin = (
  hote: string = typeof window === 'undefined' ? '' : window.location.hostname,
): boolean => hote.startsWith('admin.')

/** Où vit le panneau : le lien posé sur le site principal y mène. */
export const ADRESSE_DU_PANNEAU = 'https://admin.eduquali.com'
