import { useState } from 'react'

import { Icon } from './ui'

/**
 * Partager un lien, en un geste (19/12).
 *
 * Tiré de la revue marketing : un professeur partage son profil et ses
 * cours, un élève invite un ami, une école diffuse son lien d'inscription —
 * sur WhatsApp, Facebook ou TikTok. WhatsApp et Facebook ont une adresse de
 * partage ; TikTok n'en a pas : on copie le lien, pour le coller dans une
 * vidéo ou une bio.
 */
export function Partager({ lien, texte }: { lien: string; texte: string }) {
  const [copie, setCopie] = useState(false)
  const message = `${texte} ${lien}`

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 2500)
    } catch {
      // Le presse-papiers refusé : le lien reste lisible dans le champ.
    }
  }

  return (
    <div className="partager">
      <input className="field__input partager__lien" value={lien} readOnly aria-label="Lien à partager" />
      <div className="partager__boutons">
        <a
          className="btn btn--ghost"
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="send" size={18} />
          WhatsApp
        </a>
        <a
          className="btn btn--ghost"
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(lien)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Facebook
        </a>
        <button type="button" className="btn btn--ghost" onClick={() => void copier()}>
          {copie ? 'Lien copié' : 'Copier le lien'}
        </button>
      </div>
    </div>
  )
}
