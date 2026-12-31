import { Link } from 'react-router-dom'

import { COURRIEL, LIEN_COURRIEL } from '../lib/contact'

/**
 * Le pied : les pages qu'on doit pouvoir atteindre sans qu'elles disputent
 * rien à l'appel du haut.
 *
 * Les listes publiques (professeurs, cours, directs, établissements) sont
 * indexables, et c'est par elles qu'on trouve le produit. Les retirer de la
 * navigation sans les remettre ici les rendrait introuvables.
 *
 * Posé par l'ossature depuis le 15/12, et non plus par le gabarit des quatre
 * pages : « Nous joindre », les mentions légales et les listes s'arrêtaient
 * net, sans aucun chemin vers le reste du site.
 */
export function PiedDuSite() {
  return (
    <footer className="site-pied">
      <div className="site-grille">
        <div className="site-pied__marque">
          <strong>EduQuali</strong>
          <p>Conakry, République de Guinée</p>
          {/* L'ouverture prévue (31/12), dite une fois, ici : le paiement ne
              passe aujourd'hui qu'en francs guinéens. */}
          <p>Bientôt au Sénégal, au Mali, au Burkina Faso et en Côte d’Ivoire.</p>
          <a href={LIEN_COURRIEL}>{COURRIEL}</a>
        </div>
        <nav className="site-pied__menu" aria-label="EduQuali pour">
          <strong>EduQuali pour</strong>
          {/*
            Écrits en toutes lettres, et non tirés de `PAGES` : l'épreuve de
            navigation cherche une porte vers chaque route déclarée, et elle
            lit des adresses, pas des variables.
          */}
          <Link to="/ecoles">Les écoles et les cabinets</Link>
          <Link to="/enseignants">Les professeurs</Link>
          <Link to="/eleves">Les élèves</Link>
          <Link to="/parents">Les parents</Link>
        </nav>
        <nav className="site-pied__menu" aria-label="Parcourir">
          <strong>Parcourir</strong>
          {/* Hors de l'en-tête depuis le 31/12 : elles gardent leur porte ici. */}
          <Link to="/fonctionnalites">Les fonctionnalités</Link>
          <Link to="/olympiades">Les Olympiades</Link>
          <Link to="/recherche">Chercher un professeur</Link>
          <Link to="/professeurs">Tous les professeurs</Link>
          <Link to="/direct">Les cours en direct</Link>
          <Link to="/cours">Les cours enregistrés</Link>
          <Link to="/etablissements">Tous les établissements</Link>
        </nav>
        <nav className="site-pied__menu" aria-label="Aide">
          <strong>Aide</strong>
          <Link to="/contact">Nous joindre</Link>
          <Link to="/mentions-legales">Mentions légales</Link>
          <Link to="/connexion">Se connecter</Link>
        </nav>
      </div>
    </footer>
  )
}
