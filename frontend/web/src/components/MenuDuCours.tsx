import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Partager } from './Partager'
import { Dialogue, Icon } from './ui'

/**
 * Le menu « ⋮ » d'un cours vidéo (31/12), inspiré de YouTube.
 *
 * Demande du propriétaire, avec son croquis : les trois points en haut à
 * droite de la carte ouvrent un menu centré. Trois gestes, pas de favoris
 * (barré sur le croquis) :
 *   * acheter le cours, ou l'ouvrir s'il est gratuit, ou le continuer ;
 *   * partager — le partage du téléphone quand il existe, sinon WhatsApp,
 *     Facebook ou le lien copié ;
 *   * voir le profil du professeur.
 */
export interface ActionsDuCours {
  coursId: string
  titre: string
  teacherId?: string
  /** 0 : gratuit. */
  prix: number
  /** L'élève a déjà commencé : « Continuer le cours ». */
  commence?: boolean
}

export function libelleDOuverture(actions: Pick<ActionsDuCours, 'prix' | 'commence'>): string {
  if (actions.commence) return 'Continuer le cours'
  return actions.prix > 0 ? 'Acheter le cours' : 'Ouvrir le cours gratuit'
}

export function MenuDuCours({ actions, onFermer }: { actions: ActionsDuCours; onFermer: () => void }) {
  const [partage, setPartage] = useState(false)
  const lien = `${window.location.origin}/cours/${encodeURIComponent(actions.coursId)}`

  const partager = async () => {
    // Le partage du téléphone d'abord : il ouvre WhatsApp, SMS ou Bluetooth
    // sans que la page ait à les connaître.
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: actions.titre, text: actions.titre, url: lien })
        onFermer()
        return
      } catch {
        // Annulé, ou refusé : on propose les liens à la place.
      }
    }
    setPartage(true)
  }

  return (
    <Dialogue titre={actions.titre} onFermer={onFermer}>
      <div className="menu-cours">
        <Link className="menu-cours__action" to={`/cours/${encodeURIComponent(actions.coursId)}`} onClick={onFermer}>
          <Icon name="play" size={20} />
          {libelleDOuverture(actions)}
        </Link>
        <button type="button" className="menu-cours__action" onClick={() => void partager()} aria-expanded={partage}>
          <Icon name="send" size={20} />
          Partager
        </button>
        {partage ? <Partager lien={lien} texte={`Un cours à voir sur EduQuali : ${actions.titre}`} /> : null}
        {actions.teacherId ? (
          <Link
            className="menu-cours__action"
            to={`/professeurs/${encodeURIComponent(actions.teacherId)}`}
            onClick={onFermer}
          >
            <Icon name="user" size={20} />
            Voir le profil du professeur
          </Link>
        ) : null}
      </div>
    </Dialogue>
  )
}
