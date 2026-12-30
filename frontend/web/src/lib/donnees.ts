/**
 * Économiser les données de l'élève (31/12).
 *
 * En Guinée, un Go coûte environ 9 300 GNF en journée chez Orange : le
 * forfait de l'élève coûte plus cher que notre facture. Ces règles décident
 * de ce qu'un écran télécharge, et elles sont pures pour être testées.
 */

/** Ce que le navigateur dit de la connexion, quand il le dit (Chrome, Android). */
export interface EtatDeConnexion {
  /** L'utilisateur a demandé d'économiser les données (mode « Économiseur »). */
  saveData?: boolean
  /** 'slow-2g' | '2g' | '3g' | '4g' */
  effectiveType?: string
}

/** Lit `navigator.connection` sans le supposer présent : Safari et Firefox ne l'ont pas. */
export function connexionDuNavigateur(): EtatDeConnexion {
  const connexion = (
    globalThis.navigator as Navigator & { connection?: EtatDeConnexion } | undefined
  )?.connection
  return {
    saveData: connexion?.saveData === true,
    effectiveType: typeof connexion?.effectiveType === 'string' ? connexion.effectiveType : undefined,
  }
}

/**
 * Le format proposé en premier pour une rediffusion.
 *
 * L'audio seul quand l'élève a demandé d'économiser, ou quand sa ligne est en
 * 2G : six fois moins de données, et un cours de diapositives s'écoute. La
 * vidéo sinon — c'est ce qu'il est venu chercher, et le choix reste à un
 * geste.
 */
export function formatParDefaut(input: {
  audioDisponible: boolean
  connexion: EtatDeConnexion
}): 'video' | 'audio' {
  if (!input.audioDisponible) return 'video'
  const lente = input.connexion.effectiveType === '2g' || input.connexion.effectiveType === 'slow-2g'
  return input.connexion.saveData || lente ? 'audio' : 'video'
}

/**
 * Un poids lisible : « 134 Mo », « 4,5 Mo », « 1,2 Go ».
 *
 * Mo décimaux (10⁶ octets), comme les forfaits des opérateurs : un « 1,5 Go »
 * d'Orange se compare alors au chiffre affiché sans conversion.
 */
export function poidsLisible(octets: number): string {
  const mo = octets / 1_000_000
  if (mo < 1) return 'moins de 1 Mo'
  if (mo < 10) return `${mo.toFixed(1).replace('.', ',')} Mo`
  if (mo < 1000) return `${Math.round(mo)} Mo`
  return `${(mo / 1000).toFixed(1).replace('.', ',')} Go`
}

/**
 * Faut-il recevoir cette piste du direct ?
 *
 * En mode économie, l'élève ne reçoit plus la caméra : c'est elle qui pèse.
 * Il garde le son de tout le monde et l'écran partagé — les diapositives sont
 * le cours, le visage du professeur ne l'est pas.
 */
export function doitRecevoir(input: {
  kind: 'audio' | 'video' | string
  source: 'camera' | 'microphone' | 'screen_share' | 'screen_share_audio' | string
  econome: boolean
}): boolean {
  if (input.kind === 'audio') return true
  if (input.source === 'screen_share') return true
  return !input.econome
}
