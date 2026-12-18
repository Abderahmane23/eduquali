import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'

import { DEMO } from './contenu'
import { VisuelDuSite } from './Visuels'

/**
 * La démo par profil, sous le haut de l'accueil (18/12).
 *
 * Trois onglets ; chacun montre un vrai écran du produit, marqué « Exemple »,
 * les trois étapes de ce profil et un lien vers la suite. Les onglets se
 * parcourent aux flèches, comme le veut le motif ARIA d'une liste d'onglets.
 * Rien ne s'ouvre seul à l'arrivée.
 */
export function DemoParProfil() {
  const id = useId()
  const [choisi, setChoisi] = useState(0)
  const onglets = useRef<(HTMLButtonElement | null)[]>([])
  const profil = DEMO.profils[choisi]

  const aller = (i: number) => {
    const n = DEMO.profils.length
    const suivant = (i + n) % n
    setChoisi(suivant)
    onglets.current[suivant]?.focus()
  }
  const clavier = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'ArrowRight') aller(i + 1)
    else if (e.key === 'ArrowLeft') aller(i - 1)
    else if (e.key === 'Home') aller(0)
    else if (e.key === 'End') aller(DEMO.profils.length - 1)
    else return
    e.preventDefault()
  }

  return (
    <section className="site-bande site-bande--pale site-demo" aria-labelledby={`${id}-titre`}>
      <div className="site-grille">
        <h2 id={`${id}-titre`} className="site-titre site-tete">
          {DEMO.titre}
        </h2>
        <div className="site-demo__onglets" role="tablist" aria-label={DEMO.titre}>
          {DEMO.profils.map((p, i) => (
            <button
              key={p.cle}
              ref={(e) => {
                onglets.current[i] = e
              }}
              type="button"
              role="tab"
              id={`${id}-${p.cle}`}
              aria-selected={i === choisi}
              aria-controls={`${id}-panneau`}
              tabIndex={i === choisi ? 0 : -1}
              className="site-demo__onglet"
              onClick={() => setChoisi(i)}
              onKeyDown={(e) => clavier(e, i)}
            >
              {p.onglet}
            </button>
          ))}
        </div>
        {/* `key` : le panneau se refait à chaque onglet, et son glissement de
            soie rejoue. Le texte reste lisible à tout instant. */}
        <div
          key={profil.cle}
          className="site-demo__panneau"
          role="tabpanel"
          id={`${id}-panneau`}
          aria-labelledby={`${id}-${profil.cle}`}
        >
          <ol className="site-demo__etapes">
            {profil.etapes.map((etape, i) => (
              <li key={etape}>
                <span className="site-etape__rang" aria-hidden="true">
                  {i + 1}
                </span>
                <span>{etape}</span>
              </li>
            ))}
          </ol>
          <p>
            <Link to={profil.lien.vers}>{profil.lien.texte}</Link>
          </p>
          <div className="site-ecran site-demo__ecran">
            <VisuelDuSite nom={profil.visuel} />
          </div>
        </div>
      </div>
    </section>
  )
}
