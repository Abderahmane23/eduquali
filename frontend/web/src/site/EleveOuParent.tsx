import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { Icon, type IconName } from '../components/ui'
import { LiensDuSite } from './LiensDuSite'

/**
 * « Élèves et parents » : deux portes, une par lecteur (18/12).
 *
 * L'élève cherche un cours qui lui répond, le parent la preuve que son
 * enfant l'a suivi. Une seule page pour les deux mêlerait deux promesses ;
 * celle-ci ne fait que choisir, et chaque page garde son adresse.
 *
 * Revue du 19/12 : une page courte, une question centrée, deux cartes côte à
 * côte sur un ordinateur et l'une sous l'autre sur un téléphone. Chaque carte
 * porte un bouton qui dit la suite ; le bouton couvre la carte entière.
 */
const PORTES: { vers: string; icone: IconName; titre: string; texte: string; bouton: string }[] = [
  {
    vers: '/eleves',
    icone: 'user',
    titre: 'Vous êtes élève',
    texte: 'Posez vos questions en direct, et retrouvez le cours si vous l’avez manqué.',
    bouton: 'Découvrir les cours',
  },
  {
    vers: '/parents',
    icone: 'home',
    titre: 'Vous êtes parent',
    texte: 'Après chaque cours, voyez combien de temps votre enfant a suivi.',
    bouton: 'Suivre la présence de mon enfant',
  },
]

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
      <section className="site-bande site-bande--pale">
        <div className="site-grille">
          <h1 className="site-titre site-porte__titre">Que souhaitez-vous faire&nbsp;?</h1>
          <ul className="site-roles">
            {PORTES.map((porte) => (
              <li className="site-role site-choix" key={porte.vers}>
                <span className="site-role__icone">
                  <Icon name={porte.icone} size={24} />
                </span>
                <div>
                  <h2>{porte.titre}</h2>
                  <p>{porte.texte}</p>
                  <Link className="btn btn--primary site-choix__bouton" to={porte.vers}>
                    {porte.bouton}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
