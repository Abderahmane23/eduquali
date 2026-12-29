import { useEffect, useState } from 'react'

import { quiz } from '../api/server'

/**
 * Le nombre de quiz que l'élève n'a pas encore passés (20/12).
 *
 * Demande du propriétaire : une pastille chiffrée sur « Examens blancs » et
 * sur le sous-onglet « Quiz », pour inviter l'élève à aller voir. Le chiffre
 * est réel : les quiz du catalogue sans `passe`. Zéro, pas de pastille.
 *
 * Un compteur, et non le catalogue entier (revue de performance, 29/12) :
 * une seule lecture pour la barre et l'en-tête, gardée cinq minutes ; un
 * quiz terminé l'oublie (`oublierQuizAFaire`).
 */
let memoire: { quand: number; promesse: Promise<number> } | null = null
const DUREE = 5 * 60_000

function lire(): Promise<number> {
  if (memoire && Date.now() - memoire.quand < DUREE) return memoire.promesse
  const promesse = quiz
    .aFaire()
    .then((r) => r.nombre)
    .catch(() => 0)
  memoire = { quand: Date.now(), promesse }
  return promesse
}

export function oublierQuizAFaire() {
  memoire = null
}

export function useQuizAFaire(actif = true): number {
  const [nombre, setNombre] = useState(0)
  useEffect(() => {
    if (!actif) return
    let vivant = true
    void lire().then((n) => {
      if (vivant) setNombre(n)
    })
    return () => {
      vivant = false
    }
  }, [actif])
  return nombre
}
