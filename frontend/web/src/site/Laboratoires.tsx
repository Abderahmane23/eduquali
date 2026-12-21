import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { Affiche } from '../components/kit'
import { LaboTableau } from '../labo/LaboTableau'
import { LABORATOIRES, pageDe } from './contenu'
import { LiensDuSite } from './LiensDuSite'

/**
 * Les laboratoires, sur le site public (21/12, lot 2).
 *
 * On essaie avant d'ouvrir un compte : les quatre labos tournent ici, sans
 * connexion. Les défis réussis restent dans ce navigateur ; la chouette
 * propose de créer un compte pour garder les points.
 */
export function PageLaboratoires() {
  const page = LABORATOIRES
  const eleves = pageDe('eleves')

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />
      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">{page.hero.surTitre}</p>
            <Affiche before={page.hero.titre.avant} accented={page.hero.titre.surligne} after={page.hero.titre.apres} />
            <p className="site-hero__promesse">{page.hero.texte}</p>
          </div>
        </div>
      </header>
      <section className="site-bande site-bande--feuille">
        <div className="site-grille site-labo">
          <LaboTableau mode="visiteur" />
          <div className="site-gestes">
            <Link className="btn btn--primary" to={eleves.inscription}>
              Créer mon compte gratuit
            </Link>
            <p className="site-rassure">{page.hero.rassure}</p>
          </div>
        </div>
      </section>
    </div>
  )
}
