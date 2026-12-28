import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'

import { Affiche, Surlignage } from '../components/kit'
import { ACCUEIL, FONCTIONNALITES } from './contenu'
import { Section } from './PagePublique'
import { VisuelDuSite } from './Visuels'

/**
 * Toutes les fonctionnalités sur une page (28/12, soir).
 *
 * Un bloc fermé par fonction : le visiteur n'ouvre que ce qui l'intéresse.
 * `<details>` fait le travail — clavier, lecteur d'écran et lien direct
 * (`#labos`) compris, sans une ligne de script.
 */
export function Fonctionnalites() {
  const page = FONCTIONNALITES

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  // Une adresse `#labos` ouvre son bloc.
  useEffect(() => {
    const cle = window.location.hash.slice(1)
    const bloc = cle ? document.getElementById(cle) : null
    if (bloc instanceof HTMLDetailsElement) bloc.open = true
  }, [])

  return (
    <div className="site">
      <header className="site-hero site-hero--seul">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">{page.hero.surTitre}</p>
            <Affiche before={page.hero.titre.avant} accented={page.hero.titre.surligne} after={page.hero.titre.apres} />
            <p className="site-hero__promesse">{page.hero.texte}</p>
          </div>
        </div>
      </header>

      <Section className="site-bande site-bande--feuille">
        <ul className="fonctions">
          {page.liste.map((f) => (
            <li key={f.cle}>
              <details className="fonction" id={f.cle}>
                <summary className="fonction__titre">
                  <span className="fonction__nom">
                    <strong>{f.titre}</strong>
                    <span className="fonction__resume">{f.resume}</span>
                  </span>
                  <CaretDown className="fonction__fleche" size={20} aria-hidden="true" />
                </summary>
                <div className="fonction__corps">
                  <div className="fonction__texte">
                    <p>{f.texte}</p>
                    {f.lien ? <Link to={f.lien.vers}>{f.lien.texte}</Link> : null}
                  </div>
                  <div className="fonction__ecran">
                    <VisuelDuSite nom={f.visuel} />
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Section>

      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            {page.final.titre.avant}
            <Surlignage>{page.final.titre.surligne}</Surlignage>
          </h2>
          <p>{page.final.texte}</p>
          <div className="site-gestes">
            <Link className="btn btn--inverse btn--grand site-appel" to="/inscription">
              {ACCUEIL.appel}
            </Link>
          </div>
        </div>
      </Section>
    </div>
  )
}
