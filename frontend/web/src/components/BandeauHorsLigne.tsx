import { useEffect, useState } from 'react'

import { ecouterLeReseau, etatDuReseau, type EtatDuReseau } from '../lib/garde'

/**
 * « Hors ligne » : ce que l'écran montre, et de quand cela date (lot 1, 25/12).
 *
 * Trois cas, et un seul bandeau à la fois :
 *
 *   * le navigateur se sait coupé et rien n'a encore été servi de mémoire :
 *     « Hors ligne. Les écrans déjà ouverts restent lisibles. » ;
 *   * une copie gardée a été servie : « Hors ligne · dernière mise à jour
 *     le 25 déc. à 16 h 40 » — la date de la plus ancienne copie, pour ne
 *     jamais faire passer une vieille liste pour une liste du jour ;
 *   * le réseau revient après une copie servie : on propose d'actualiser,
 *     plutôt que de recharger sous les doigts de quelqu'un qui lit.
 */
const heure = (t: number) => {
  const d = new Date(t)
  const jour = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  const aujourdhui = new Date().toDateString() === d.toDateString()
  const h = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`
  return aujourdhui ? `aujourd’hui à ${h}` : `le ${jour} à ${h}`
}

export function BandeauHorsLigne() {
  const [reseau, setReseau] = useState<EtatDuReseau>(etatDuReseau)
  const [coupe, setCoupe] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)
  const [revenu, setRevenu] = useState(false)

  useEffect(() => ecouterLeReseau(setReseau), [])
  useEffect(() => {
    const horsLigne = () => {
      setCoupe(true)
      setRevenu(false)
    }
    const enLigne = () => {
      setCoupe(false)
      // Une copie était affichée : elle peut être périmée.
      if (etatDuReseau().horsLigne) setRevenu(true)
    }
    window.addEventListener('offline', horsLigne)
    window.addEventListener('online', enLigne)
    return () => {
      window.removeEventListener('offline', horsLigne)
      window.removeEventListener('online', enLigne)
    }
  }, [])

  if (revenu && !coupe) {
    return (
      <p className="offline-bar offline-bar--retour" role="status">
        Le réseau est revenu.{' '}
        <button type="button" className="offline-bar__action" onClick={() => window.location.reload()}>
          Actualiser
        </button>
      </p>
    )
  }
  if (reseau.horsLigne && reseau.depuis !== null) {
    return (
      <p className="offline-bar" role="status">
        Hors ligne · dernière mise à jour {heure(reseau.depuis)}
      </p>
    )
  }
  if (coupe) {
    return (
      <p className="offline-bar" role="status">
        Hors ligne. Les écrans déjà ouverts restent lisibles.
      </p>
    )
  }
  return null
}
