import { useEffect, useRef, useState } from 'react'

/**
 * De combien un compteur a monté depuis qu'on l'a lu sur cet appareil
 * (21/12) : « 3 nouvelles places vendues », « 12 élèves de plus ».
 *
 * La règle de la chouette : une phrase vraie, ou rien. Donc :
 *
 *   * la première lecture est muette (on n'a rien à comparer) ;
 *   * un compteur qui baisse ou ne bouge pas ne dit rien ;
 *   * le gain reste affiché le temps de la visite, puis la valeur lue
 *     devient la référence ;
 *   * la mémoire est celle du navigateur : un passage par un autre appareil
 *     n'est pas connu. La phrase dit donc le gain et le total, jamais
 *     « depuis votre dernière visite ».
 */
export function gainDepuis(vu: string | null, valeur: number): number {
  if (vu === null) return 0
  const avant = Number(vu)
  if (!Number.isFinite(avant) || valeur <= avant) return 0
  return valeur - avant
}

export function useGainDepuis(cle: string, valeur: number | null | undefined): number {
  const [gain, setGain] = useState(0)
  // Une seule lecture par visite : relire après avoir écrit rendrait zéro.
  const lu = useRef(false)
  useEffect(() => {
    if (valeur === null || valeur === undefined || lu.current) return
    lu.current = true
    try {
      setGain(gainDepuis(window.localStorage.getItem(cle), valeur))
      window.localStorage.setItem(cle, String(valeur))
    } catch {
      // Sans stockage, la chouette se tait.
    }
    // La valeur d'arrivée fait foi : un rechargement de données ne rejoue rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, valeur === null || valeur === undefined])
  return gain
}
