/**
 * Le backend simulé, décidé par la configuration seule (18/12).
 *
 * `api/index.ts` charge le client Supabase, 218 Ko. L'en-tête du site a
 * seulement besoin de savoir s'il doit afficher « Données de démonstration » :
 * le lui demander à `api/index.ts` faisait télécharger Supabase à chaque
 * visiteur de la page d'accueil.
 *
 * Même règle que `api/index.ts` : sans Supabase configuré ni adresse d'API,
 * et hors production, c'est le backend simulé.
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const cle = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const adresse = import.meta.env.VITE_API_BASE_URL?.trim()

export const isMockBackend = !(url && cle) && !adresse && !import.meta.env.PROD
