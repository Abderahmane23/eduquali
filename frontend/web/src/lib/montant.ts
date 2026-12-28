/**
 * Le montant à retirer, masqué par défaut (28/12).
 *
 * Un professeur ouvre son tableau devant ses élèves, ou prête son
 * téléphone : ce qu'il peut retirer ne s'affiche que s'il le demande. Son
 * choix tient d'un écran à l'autre, et se perd à la déconnexion.
 */
import { useEffect, useState } from 'react'

const CLE = 'eq:montant-visible'
const abonnes = new Set<(visible: boolean) => void>()

function lire(): boolean {
  try {
    return window.localStorage.getItem(CLE) === '1'
  } catch {
    return false
  }
}

function ecrire(visible: boolean): void {
  try {
    if (visible) window.localStorage.setItem(CLE, '1')
    else window.localStorage.removeItem(CLE)
  } catch {
    /* Sans stockage, le choix vaut pour l'écran ouvert. */
  }
  abonnes.forEach((prevenir) => prevenir(visible))
}

/** Vrai quand le montant s'affiche ; le second élément l'inverse. */
export function useMontantVisible(): [boolean, () => void] {
  const [visible, setVisible] = useState(lire)
  useEffect(() => {
    abonnes.add(setVisible)
    return () => {
      abonnes.delete(setVisible)
    }
  }, [])
  return [visible, () => ecrire(!visible)]
}

/** À la déconnexion : le prochain compte retrouve le montant masqué. */
export function oublierLeMontant(): void {
  ecrire(false)
}

/** Ce qui remplace le montant quand il est masqué. */
export const MONTANT_MASQUE = '•••••'
