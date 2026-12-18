import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { Icon } from '../components/ui'
import { LiensDuSite } from './LiensDuSite'

/**
 * « Élèves et parents » : deux portes, une par lecteur (18/12).
 *
 * L'élève cherche un cours qui lui répond, le parent la preuve que son
 * enfant l'a suivi. Une seule page pour les deux mêlerait deux promesses ;
 * celle-ci ne fait que choisir, et chaque page garde son adresse.
 */
export function EleveOuParent() {
  useEffect(() => {
    const avant = document.title
    document.title = 'EduQuali — Élèves et parents'
    return () => {
      document.title = avant
    }
  }, [])

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />
      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">Élèves et parents</p>
            <h1 className="affiche">Vous êtes élève, ou parent d’élève&nbsp;?</h1>
          </div>
        </div>
      </header>
      <section className="site-bande site-bande--pale">
        <div className="site-grille">
          <ul className="site-roles">
            <li className="site-role site-choix">
              <span className="site-role__icone">
                <Icon name="user" size={24} />
              </span>
              <div>
                <h2>
                  <Link to="/eleves">Je suis élève</Link>
                </h2>
                <p>
                  Posez vos questions en direct, et retrouvez le cours si vous
                  l’avez manqué.
                </p>
              </div>
            </li>
            <li className="site-role site-choix">
              <span className="site-role__icone">
                <Icon name="home" size={24} />
              </span>
              <div>
                <h2>
                  <Link to="/parents">Je suis parent</Link>
                </h2>
                <p>
                  Après chaque cours, voyez combien de temps votre enfant a
                  suivi.
                </p>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </div>
  )
}
