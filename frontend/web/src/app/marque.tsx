import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

import { marqueBlanche, serveurDisponible, type Marque } from '../api/server'
import { appliquerMarque } from '../lib/marque'
import { useSession } from './session'

/**
 * La marque de l'espace connecté (31/12).
 *
 * Lue une fois par connexion (`GET /marque`) et gardée pour la session du
 * navigateur : elle s'affiche dès le premier écran au rechargement, sans
 * clignoter de la violette à la couleur de l'école.
 *
 * Seule l'ossature connectée la pose sur le thème (`useCouleurDeMarque`) :
 * la vitrine publique reste aux couleurs d'EduQuali, même pour un compte
 * connecté qui la parcourt.
 */

interface ValeurDeMarque {
  marque: Marque | null
  /** Relire après un changement de réglages. */
  relire: () => void
}

const Contexte = createContext<ValeurDeMarque>({ marque: null, relire: () => undefined })

const cleDuCache = (userId: string) => `marque:${userId}`

function lireDuCache(userId: string | undefined): Marque | null {
  if (!userId) return null
  try {
    const brut = window.sessionStorage.getItem(cleDuCache(userId))
    return brut ? (JSON.parse(brut) as Marque | null) : null
  } catch {
    return null
  }
}

export function FournisseurDeMarque({ children }: { children: ReactNode }) {
  const { session } = useSession()
  const userId = session?.userId
  const [marque, setMarque] = useState<Marque | null>(() => lireDuCache(userId))
  const [tour, setTour] = useState(0)

  useEffect(() => {
    if (!userId || !serveurDisponible) {
      setMarque(null)
      return
    }
    setMarque(lireDuCache(userId))
    let vivant = true
    marqueBlanche
      .duCompte()
      .then(({ marque: lue }) => {
        if (!vivant) return
        setMarque(lue)
        try {
          window.sessionStorage.setItem(cleDuCache(userId), JSON.stringify(lue))
        } catch {
          // Stockage refusé (navigation privée) : la marque se relira au prochain chargement.
        }
      })
      // Une marque qui ne se lit pas laisse EduQuali : rien d'autre ne dépend d'elle.
      .catch(() => undefined)
    return () => {
      vivant = false
    }
  }, [userId, tour])

  const relire = useCallback(() => setTour((n) => n + 1), [])

  return <Contexte.Provider value={{ marque, relire }}>{children}</Contexte.Provider>
}

export const useMarque = (): ValeurDeMarque => useContext(Contexte)

/**
 * Pose une couleur sur le thème tant que le composant est affiché, puis rend
 * la violette. Sert à l'ossature connectée et à la page du lien de classe.
 */
export function useCouleurDeMarque(couleur: string | null | undefined): void {
  useEffect(() => {
    appliquerMarque(couleur ?? null)
    return () => appliquerMarque(null)
  }, [couleur])
}
