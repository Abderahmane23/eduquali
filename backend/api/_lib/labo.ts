/**
 * Les défis des laboratoires (21/12, lot 1).
 *
 * Les labos tournent dans le navigateur ; le serveur ne fait que créditer les
 * points d'un défi réussi, une fois par défi et par élève. Il n'accepte que
 * les identifiants de cette liste, qui doit rester celle de
 * `frontend/web/src/labo/defis.ts` (une épreuve web les compare).
 *
 * Le défi est vérifié par le navigateur : un tricheur peut s'accorder les
 * points des douze défis, pas plus. C'est le plafond assumé.
 */
export const DEFIS_DU_LABO: Readonly<Record<string, readonly string[]>> = {
  ohm: ['allumer', 'cinquante', 'plus-faible'],
  fonctions: ['origine', 'decroissante', 'sans-racine'],
  chimie: ['eau', 'methane', 'ammoniac'],
  chute: ['vingt-metres', 'trois-secondes', 'lune'],
}

/** Vingt points par défi : entre la question du jour (10) et le quiz (80). */
export const POINTS_PAR_DEFI = 20

/** Le préfixe des lignes du grand livre : il compte dans la série. */
export const LABO = 'labo:'

export function defiConnu(labo: unknown, defi: unknown): boolean {
  return (
    typeof labo === 'string'
    && typeof defi === 'string'
    && (DEFIS_DU_LABO[labo] ?? []).includes(defi)
  )
}

export function referenceDuDefi(labo: string, defi: string, userId: string): string {
  return `${LABO}${labo}:${defi}:${userId}`
}

/** « labo:ohm:allumer:<compte> » → « ohm:allumer ». */
export function defiDeLaReference(reference: string): string | null {
  const m = /^labo:([a-z-]+):([a-z-]+):/.exec(reference)
  return m ? `${m[1]}:${m[2]}` : null
}
