/**
 * Les défis des laboratoires (21/12, lot 1).
 *
 * Les labos tournent dans le navigateur ; le serveur ne fait que créditer les
 * points d'un défi réussi, une fois par défi et par élève. Il n'accepte que
 * les identifiants de cette liste, qui doit rester celle de
 * `frontend/web/src/labo/defis.ts` (une épreuve web les compare).
 *
 * Depuis le 21/12 au soir, chaque labo tire CINQ DÉFIS PAR JOUR dans un
 * grand choix de consignes (`frontend/web/src/labo/defis.ts`). Leur
 * identifiant est « AAAA-MM-JJ-k » : le serveur n'accepte que ceux du jour,
 * de la veille ou du lendemain (les fuseaux), k de 0 à 4. Les douze défis
 * fixes d'avant restent acceptés pour les lignes déjà écrites.
 *
 * Le défi est vérifié par le navigateur : un tricheur peut s'accorder au plus
 * les vingt défis d'un jour (deux cents points). C'est le plafond assumé.
 *
 * Depuis le 23/12 les labos sont plus de quatre, et ce plafond ne tient plus
 * tout seul : seize labos feraient huit cents points par jour, de quoi écraser
 * les quiz au classement. Il est donc écrit (`PLAFOND_PAR_JOUR`) : les vingt
 * premiers défis du jour rapportent, les suivants se réussissent sans points.
 */
export const DEFIS_DU_LABO: Readonly<Record<string, readonly string[]>> = {
  ohm: ['allumer', 'cinquante', 'plus-faible'],
  fonctions: ['origine', 'decroissante', 'sans-racine'],
  chimie: ['eau', 'methane', 'ammoniac'],
  chute: ['vingt-metres', 'trois-secondes', 'lune'],
  // Les labos du 23/12 n'ont que des défis du jour : aucun défi fixe.
  droites: [],
  tangente: [],
  projectile: [],
  ph: [],
  pile: [],
  optique: [],
  triangle: [],
  balance: [],
  stats: [],
  complexes: [],
  genetique: [],
  phrase: [],
}

/** Les défis du jour qui rapportent des points, tous labos confondus. */
export const PLAFOND_PAR_JOUR = 20

/**
 * Dix points par défi, comme la question du jour : vingt défis par jour à
 * vingt points écraseraient les quiz au classement.
 */
export const POINTS_PAR_DEFI = 10

/** L'identifiant d'un défi du jour : sa date et son rang. */
const DEFI_DU_JOUR = /^(\d{4}-\d{2}-\d{2})-([0-4])$/

/** Le préfixe des lignes du grand livre : il compte dans la série. */
export const LABO = 'labo:'

export function defiConnu(labo: unknown, defi: unknown, maintenant = new Date()): boolean {
  if (typeof labo !== 'string' || typeof defi !== 'string' || !(labo in DEFIS_DU_LABO)) return false
  if ((DEFIS_DU_LABO[labo] ?? []).includes(defi)) return true
  const m = DEFI_DU_JOUR.exec(defi)
  if (!m) return false
  const jour = Date.parse(`${m[1]}T12:00:00Z`)
  if (Number.isNaN(jour)) return false
  // Le jour, la veille ou le lendemain : un téléphone n'est pas à l'heure de Greenwich.
  return Math.abs(jour - Date.parse(`${maintenant.toISOString().slice(0, 10)}T12:00:00Z`)) <= 86_400_000
}

/** Le jour d'un défi du jour, « AAAA-MM-JJ » ; nul pour un défi fixe d'avant. */
export function jourDuDefi(defi: string): string | null {
  return DEFI_DU_JOUR.exec(defi)?.[1] ?? null
}

/**
 * Le motif `LIKE` des lignes du grand livre pour les défis d'un jour, tous
 * labos confondus : « labo:%:AAAA-MM-JJ-_:<compte> ». Le nom d'un labo ne
 * porte ni `%` ni `_` : seuls nos deux jokers en sont.
 */
export function motifDuJour(jour: string, userId: string): string {
  return `${LABO}%:${jour}-_:${userId}`
}

/** Ce défi rapporte-t-il encore des points, vu ce qui est déjà crédité ce jour-là ? */
export function rapporte(dejaCredites: number): boolean {
  return dejaCredites < PLAFOND_PAR_JOUR
}

export function referenceDuDefi(labo: string, defi: string, userId: string): string {
  return `${LABO}${labo}:${defi}:${userId}`
}

/** « labo:ohm:allumer:<compte> » → « ohm:allumer ». */
export function defiDeLaReference(reference: string): string | null {
  const m = /^labo:([a-z-]+):([a-z0-9-]+):/.exec(reference)
  return m ? `${m[1]}:${m[2]}` : null
}
