import { useEffect, useRef, useState } from 'react'

/**
 * L'attente d'un paiement : une question toutes les cinq secondes, trente
 * fois au plus.
 *
 * Au-delà de deux minutes et demie, le payeur n'a pas validé, et continuer à
 * interroger ne sert plus qu'à consommer ses données. `epuise` le dit à
 * l'écran, qui propose alors de réessayer au lieu de laisser une attente
 * sans fin.
 *
 * Le même rythme sert l'achat d'un cours, l'abonnement et la place d'une
 * séance en direct : quelqu'un qui a déjà payé une fois sait déjà attendre.
 */
export const TOURS_D_ATTENTE = 30
export const PAS_D_ATTENTE_MS = 5000

export function useAttente<T>(
  /** Ce qu'on suit ; rien tant qu'aucun paiement n'est en cours. */
  cle: string | undefined,
  lire: (cle: string) => Promise<T>,
  termine: (etat: T) => boolean,
): { etat?: T; epuise: boolean } {
  const [etat, setEtat] = useState<T>()
  const [epuise, setEpuise] = useState(false)

  // Les deux fonctions changent à chaque rendu ; l'attente, non.
  const lireRef = useRef(lire)
  const termineRef = useRef(termine)
  lireRef.current = lire
  termineRef.current = termine

  useEffect(() => {
    setEtat(undefined)
    setEpuise(false)
    if (!cle) return
    let tours = 0
    let vivant = true

    const minuterie = window.setInterval(async () => {
      tours += 1
      if (tours > TOURS_D_ATTENTE) {
        window.clearInterval(minuterie)
        if (vivant) setEpuise(true)
        return
      }
      try {
        const frais = await lireRef.current(cle)
        if (!vivant) return
        setEtat(frais)
        if (termineRef.current(frais)) window.clearInterval(minuterie)
      } catch {
        // Une question qui se perd n'arrête pas l'attente : la suivante part
        // dans cinq secondes.
      }
    }, PAS_D_ATTENTE_MS)

    return () => {
      vivant = false
      window.clearInterval(minuterie)
    }
  }, [cle])

  return { etat, epuise }
}
