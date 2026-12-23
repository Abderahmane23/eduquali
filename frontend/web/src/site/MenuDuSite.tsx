import { useId, useRef, useState } from 'react'
import { List } from '@phosphor-icons/react/dist/csr/List'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Link, useLocation } from 'react-router-dom'

import { LiensDuSite, useSeRefermer } from './LiensDuSite'

/**
 * Le menu du site sur un petit écran (23/12).
 *
 * Sous 840 px, la barre n'a pas la place des cinq entrées. Elles vivaient
 * dans la page, sous l'en-tête : deux rangées de liens avant le premier mot
 * sur un téléphone. Le propriétaire a demandé un bouton de menu à la place.
 *
 * Le volet s'ouvre sous l'en-tête, sur toute la largeur. Les pages d'une
 * liste (« Activités ») s'y lisent directement : sur un téléphone, un second
 * bouton à toucher pour deux liens ne ferait gagner aucune place.
 *
 * « Se connecter » y est aussi, sous 600 px : avec lui dans l'en-tête, le
 * bouton du menu ne tenait pas à 390 px.
 */
export function MenuDuSite() {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  const racine = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()

  useSeRefermer(ouvert, () => setOuvert(false), racine, bouton, pathname)

  return (
    <div className="entete__menu" ref={racine}>
      <button
        ref={bouton}
        type="button"
        className="iconbtn entete__hamburger"
        aria-expanded={ouvert}
        aria-controls={id}
        // Le libellé dit ce que le geste fera, comme dans l'espace connecté.
        aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
        onClick={() => setOuvert((etat) => !etat)}
      >
        {ouvert ? <X size={24} weight="bold" aria-hidden /> : <List size={24} weight="bold" aria-hidden />}
      </button>
      <div
        className="entete__volet"
        id={id}
        hidden={!ouvert}
        // Un lien vers la page déjà ouverte ne change pas d'adresse : le
        // volet se referme quand même.
        onClick={(evenement) => {
          if ((evenement.target as HTMLElement).closest('a')) setOuvert(false)
        }}
      >
        <LiensDuSite className="entete__volet-liens" lienClassName="entete__volet-lien" aPlat />
        <Link className="btn btn--ghost entete__volet-connexion" to="/connexion">
          Se connecter
        </Link>
      </div>
    </div>
  )
}
