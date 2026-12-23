import { ADRESSE_DU_PANNEAU } from './hote'

/**
 * Sur le site principal, à la place de l'exploitation et de la supervision
 * (23/12) : elles vivent sur le panneau de l'équipe, à son adresse. Un
 * compte de l'équipe qui se connecte ici, ou un ancien favori, trouve le
 * chemin au lieu d'une page vide.
 */
export function VersLePanneau() {
  return (
    <div className="screen screen--narrow stack stack--loose">
      <h1 className="page-title">L’espace de l’équipe a sa propre adresse</h1>
      <p className="page-lede">
        Les dossiers, les établissements, les comptes et l’exploitation se traitent sur le
        panneau de l’équipe. Vous vous y connectez avec le même numéro.
      </p>
      <div className="row-actions">
        <a className="btn btn--primary" href={ADRESSE_DU_PANNEAU}>
          Ouvrir le panneau de l’équipe
        </a>
      </div>
    </div>
  )
}
