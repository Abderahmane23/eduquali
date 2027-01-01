import { useState } from 'react'
import { DotsThreeVertical } from '@phosphor-icons/react/dist/csr/DotsThreeVertical'
import { Link } from 'react-router-dom'

import { MotifDeMatiere } from './Motif'
import { Partager } from './Partager'
import { Dialogue, Icon } from './ui'

/**
 * La carte d'un cours écrit (31/12), au style des cartes vidéo.
 *
 * Demande du propriétaire : les cours écrits prennent l'allure des cours
 * vidéo. La miniature dessine la matière et porte la durée de lecture en bas
 * à droite ; dessous, le titre, une ligne (le résumé, ou l'auteur), et l'état
 * (« Lu », « Exercices 4/5 »). La barre sous la miniature dit ce qui est lu.
 * Les trois points ouvrent le menu : lire, faire les exercices, partager —
 * et modifier, pour l'auteur d'un cours ajouté.
 *
 * Mêmes classes que `CarteVideo` : sur un téléphone, la carte se couche dans
 * une liste ; dès 600 px, elle prend place dans une rangée qui défile.
 */
export function CarteDeLecon({
  vers,
  exercicesVers,
  modifierVers,
  titre,
  ligne,
  nomMatiere,
  duree,
  lu,
  score,
  sur,
}: {
  vers: string
  exercicesVers?: string
  /** L'auteur d'un cours ajouté le modifie depuis le menu. */
  modifierVers?: string
  titre: string
  /** Le résumé du chapitre, ou l'auteur d'un cours ajouté. */
  ligne?: string | null
  nomMatiere: string
  duree: number
  lu?: boolean
  score?: number
  sur?: number
}) {
  const [menu, setMenu] = useState(false)
  const [partage, setPartage] = useState(false)
  const etat = sur ? `Exercices ${score ?? 0}/${sur}` : lu ? 'Lu' : null
  const lien = `${typeof window !== 'undefined' ? window.location.origin : ''}${vers}`

  const partager = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: titre, text: titre, url: lien })
        setMenu(false)
        return
      } catch {
        // Annulé ou refusé : les liens de partage à la place.
      }
    }
    setPartage(true)
  }

  return (
    <div className="carte-video carte-lecon">
      <Link className="carte-video__miniature" to={vers} tabIndex={-1} aria-hidden="true">
        <span className="vignette">
          <span className="vignette__defaut">
            <MotifDeMatiere sujet={nomMatiere} className="vignette__motif" />
          </span>
          <span className="vignette__duree">{duree} min</span>
        </span>
        {lu || sur ? (
          <span className="carte-video__vu">
            <span style={{ inlineSize: sur ? `${Math.round(((score ?? 0) / sur) * 100)}%` : '100%' }} />
          </span>
        ) : null}
      </Link>
      <div className="carte-video__corps">
        <Link className="carte-video__texte" to={vers}>
          <strong className="carte-video__titre">{titre}</strong>
          {ligne ? <span className="muted small carte-lecon__ligne">{ligne}</span> : null}
          <span className="faint micro carte-video__meta">
            <span className="carte-video__bout">{nomMatiere}</span>
            {etat ? <span className="carte-video__bout">{` · ${etat}`}</span> : null}
          </span>
        </Link>
        <button
          type="button"
          className="carte-video__points"
          aria-label={`Plus d’actions : ${titre}`}
          aria-haspopup="dialog"
          onClick={() => setMenu(true)}
        >
          <DotsThreeVertical size={22} weight="bold" aria-hidden="true" />
        </button>
      </div>
      {menu ? (
        <Dialogue titre={titre} onFermer={() => { setMenu(false); setPartage(false) }}>
          <div className="menu-cours">
            <Link className="menu-cours__action" to={vers} onClick={() => setMenu(false)}>
              <Icon name="book" size={20} />
              Lire le cours
            </Link>
            {exercicesVers ? (
              <Link className="menu-cours__action" to={exercicesVers} onClick={() => setMenu(false)}>
                <Icon name="check" size={20} />
                Faire les exercices
              </Link>
            ) : null}
            {modifierVers ? (
              <Link className="menu-cours__action" to={modifierVers} onClick={() => setMenu(false)}>
                <Icon name="file" size={20} />
                Modifier ce cours
              </Link>
            ) : null}
            <button type="button" className="menu-cours__action" onClick={() => void partager()} aria-expanded={partage}>
              <Icon name="send" size={20} />
              Partager
            </button>
            {partage ? <Partager lien={lien} texte={`Un cours à lire sur EduQuali : ${titre}`} /> : null}
          </div>
        </Dialogue>
      ) : null}
    </div>
  )
}
