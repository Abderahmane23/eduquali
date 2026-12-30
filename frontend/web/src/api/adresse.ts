/**
 * Les adresses publiques du serveur, sans dépendance (29/12, lot 9).
 *
 * `server.ts` calcule la même racine ; ce petit module la redonne aux
 * lectures directes de la base (`supabase-rows.ts`), qui ne peuvent pas
 * importer `server.ts` sans boucle.
 */
const racine = (): string | null => {
  const url = import.meta.env.VITE_API_BASE_URL?.trim()
  if (url) return url.replace(/\/$/, '')
  return import.meta.env.PROD ? '/api/v1' : null
}

/** La photo qu'un professeur a choisi de montrer ; le serveur répond 404 sinon. */
export function photoDuProfesseur(teacherId: string): string | undefined {
  const r = racine()
  return r && teacherId ? `${r}/photos/professeurs/${encodeURIComponent(teacherId)}` : undefined
}

/** La racine de l'API (`…/api/v1`), ou `null` sans serveur (31/12, mesure du réseau). */
export function racineDeLAPI(): string | null {
  return racine()
}
