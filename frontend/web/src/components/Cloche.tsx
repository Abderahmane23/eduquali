import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { discussion, notifications, serveurDisponible } from '../api/server'
import { pastille } from '../lib/notifications'
import { Icon } from './ui'

/**
 * La cloche, et combien de notifications attendent.
 *
 * Relue à chaque changement de page et toutes les minutes — seulement quand
 * l'onglet est regardé : un onglet oublié toute la nuit n'a pas à interroger
 * le serveur cinq cents fois.
 *
 * Une lecture qui échoue ne se dit pas : la cloche reste une porte, et une
 * panne de compteur n'est pas une information.
 */
export function Cloche() {
  const { pathname } = useLocation()
  const [nonLues, setNonLues] = useState(0)

  useEffect(() => {
    if (!serveurDisponible) return
    let vivant = true
    const relire = () => {
      if (document.visibilityState !== 'visible') return
      notifications
        .lire()
        .then((r) => {
          if (vivant) setNonLues(r.nonLues)
        })
        .catch(() => undefined)
    }
    relire()
    const minuterie = window.setInterval(relire, 60_000)
    document.addEventListener('visibilitychange', relire)
    return () => {
      vivant = false
      window.clearInterval(minuterie)
      document.removeEventListener('visibilitychange', relire)
    }
  }, [pathname])

  return (
    <Link to="/notifications" className="cloche">
      <Icon name="bell" size={18} />
      <span className="sr-only">
        {nonLues === 0
          ? 'Notifications'
          : `Notifications, ${nonLues} non ${nonLues > 1 ? 'lues' : 'lue'}`}
      </span>
      {nonLues > 0 ? (
        <span className="cloche__compte" aria-hidden="true">
          {pastille(nonLues)}
        </span>
      ) : null}
    </Link>
  )
}

/**
 * Messages, en icône (21/12) : l'élève a laissé l'onglet au Labo. Le compte
 * des messages non lus, tous groupes confondus, se relit comme la cloche.
 */
export function IconeMessages() {
  const { pathname } = useLocation()
  const [nonLus, setNonLus] = useState(0)

  useEffect(() => {
    if (!serveurDisponible) return
    let vivant = true
    const relire = () => {
      if (document.visibilityState !== 'visible') return
      discussion
        .groupes()
        .then((r) => {
          if (vivant) setNonLus(r.groups.reduce((n, g) => n + (g.unread ?? 0), 0))
        })
        .catch(() => undefined)
    }
    relire()
    const minuterie = window.setInterval(relire, 60_000)
    document.addEventListener('visibilitychange', relire)
    return () => {
      vivant = false
      window.clearInterval(minuterie)
      document.removeEventListener('visibilitychange', relire)
    }
  }, [pathname])

  return (
    <Link to="/messages" className="cloche">
      <Icon name="chat" size={18} />
      <span className="sr-only">
        {nonLus === 0 ? 'Messages' : `Messages, ${nonLus} non ${nonLus > 1 ? 'lus' : 'lu'}`}
      </span>
      {nonLus > 0 ? (
        <span className="cloche__compte" aria-hidden="true">
          {pastille(nonLus)}
        </span>
      ) : null}
    </Link>
  )
}
