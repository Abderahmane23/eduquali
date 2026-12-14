import { Link } from 'react-router-dom'

import { Affiche } from '../components/kit'

/**
 * La page d'accueil publique, refaite le 12/12.
 *
 * --- Ce qu'elle remplace ------------------------------------------------
 *
 * Un dégradé plein écran avec une boîte de recherche, et rien d'autre. Elle
 * ne parlait qu'à **une** personne : celle qui cherche un professeur à
 * domicile. Un professeur, une école, un cabinet de formation arrivaient sur
 * une page qui ne leur disait rien — et le produit fait aujourd'hui quatre
 * choses pour quatre publics.
 *
 * Elle ne menait pas non plus à l'inscription : le premier geste était une
 * recherche, et « Créer un compte » n'existait nulle part en haut de page.
 *
 * --- L'ordre, et pourquoi c'est celui-là --------------------------------
 *
 * AIDA, qui est la forme d'une page qui vend une offre :
 *
 *   * **l'attention** — la promesse, et deux boutons. Rien à lire avant
 *     d'agir pour qui est déjà décidé ;
 *   * **l'intérêt** — ce que l'application fait, en **captures**. Trois
 *     écrans valent mieux que trois paragraphes : on reconnaît un produit
 *     qui existe, et on cesse de se demander si c'est un projet ;
 *   * **le désir** — ce que chacun des quatre publics y gagne, une carte
 *     chacun. C'est là que la personne se reconnaît ;
 *   * **l'action** — un seul bouton, le même qu'en haut.
 *
 * --- Les cartes n'ont pas de sous-texte ---------------------------------
 *
 * Un titre et une phrase. C'était la demande, et c'est aussi la règle : on
 * lit une carte en deux secondes, et un paragraphe sous un titre ne se lit
 * pas — il se saute, et il pousse la carte suivante hors de l'écran.
 *
 * --- Aucun chiffre qui ne soit mesuré -----------------------------------
 *
 * Pas de « 2 000 élèves », pas de « 98 % de satisfaction ». Ce qui est écrit
 * ici est ce que le produit fait : quinze places, un point de contrôle tous
 * les quarts d'heure, une présence comptée par le serveur. Une preuve
 * inventée se retourne contre celui qui l'affiche, et celle-ci se vérifie en
 * ouvrant l'application.
 */

/** Les trois écrans qui montrent que le produit existe. */
const APERCUS = [
  {
    image: '/apercus/ecran-direct.webp',
    largeur: 780,
    hauteur: 1800,
    alt: 'Écran de l’application : les prochaines séances en direct',
    titre: 'Le cours a lieu en direct',
    phrase:
      'Quinze places par séance, pas une de plus. L’élève lève la main pour parler, et le professeur reprend avant de continuer.',
  },
  {
    image: '/apercus/ecran-preuve.webp',
    largeur: 780,
    hauteur: 1688,
    alt: 'Écran de l’application : les minutes de présence d’une élève',
    titre: 'La présence se compte, elle ne se déclare pas',
    phrase:
      'Les minutes suivies, l’heure d’arrivée, les réponses aux points de contrôle toutes les quinze minutes.',
  },
  {
    image: '/apercus/ecran-cours.webp',
    largeur: 780,
    hauteur: 1733,
    alt: 'Écran de l’application : des cours vidéo en vente',
    titre: 'Vendez vos cours enregistrés',
    phrase:
      'Le professeur dépose ses vidéos et fixe son prix. Les achats s’affichent sur la même page.',
  },
]

/** Les quatre publics, une carte chacun. Un titre, une phrase. */
const PUBLICS = [
  {
    pour: 'Vous êtes élève',
    phrase:
      'Le cours se suit depuis chez vous, et se rattrape sur l’enregistrement si le courant coupe.',
  },
  {
    pour: 'Vous êtes professeur',
    phrase:
      'Vos cours en direct, vos vidéos vendues au prix que vous fixez, et le paiement sur Orange Money ou MTN MoMo.',
  },
  {
    pour: 'Vous dirigez une école',
    phrase:
      'Vos classes montées en ligne, la présence de chaque élève suivie, et montrée aux familles.',
  },
  {
    pour: 'Vous tenez un cabinet de formation',
    phrase:
      'Vos classes, vos séances et vos annonces au même endroit, et vos cours mis en avant devant les élèves.',
  },
]

export function Accueil() {
  return (
    <div className="accueil">
      {/* --- A : l'attention ------------------------------------------- */}
      <section className="accueil__hero">
        <div className="accueil__hero-inner">
          <div className="stack">
            {/*
              Le slogan de la marque, gardé tel quel.

              Il promet un **résultat** et non une recherche, et il parle à
              l'élève plutôt qu'à celui qui cherche pour lui — la moitié des
              comptes du catalogue sont des universitaires inscrits seuls.

              Un seul mot surligné, et c'est « réussir » : des deux
              promesses, c'est celle qu'on achète. « Apprendre » est le moyen.
            */}
            {/*
              Le titre dit CE QUE LE PRODUIT FAIT, et ce que le lecteur y
              gagne. Il disait « Tout pour apprendre. Tout pour réussir. » —
              une promesse qu'un concurrent signerait telle quelle, et qui
              ne dit pas de quoi il s'agit.

              Celui-ci nomme les deux choses que personne d'autre ne fait
              ici : le cours a vraiment lieu, et la présence est mesurée.
              Un seul segment surligné, comme partout dans la charte.
            */}
            <Affiche
              before="Des cours en direct, suivis "
              accented="à la minute près"
              after="."
            />
            <p className="accueil__promesse">
              Quinze places par séance, et un professeur qui répond. Les
              minutes de présence sont comptées par EduQuali, pas déclarées
              par l’élève.
            </p>

            {/*
              Deux boutons, et un seul principal.

              « Créer un compte » d'abord : c'est le geste que la page
              prépare. « Me connecter » est pour ceux qui reviennent, et il
              n'a pas à peser autant.
            */}
            {/*
              Du blanc sur le violette, et non le bouton violette.

              `btn--primary` porte le fond violette : pose sur le bandeau,
              il disparaissait dans son propre fond — seul son contour se
              devinait. Sur un fond de marque, le bouton principal
              s'inverse ; c'est la regle, et c'est aussi la seule facon de
              garder le contraste.
            */}
            <div className="accueil__actions">
              <Link className="btn btn--inverse btn--grand" to="/inscription">
                Créer un compte
              </Link>
              <Link className="btn btn--contour btn--grand" to="/connexion">
                Se connecter
              </Link>
            </div>

            {/* La peur à laquelle cette ligne répond : « est-ce qu'il faut
                une carte bancaire ? » */}
            <p className="accueil__rassure">
              Sans carte bancaire. Le paiement passe par Orange Money et
              MTN&nbsp;MoMo.
            </p>
          </div>
        </div>
      </section>

      {/* --- I : l'intérêt, en captures --------------------------------- */}
      <section className="accueil__section">
        <h2 className="accueil__titre">Le professeur est là, et ça se vérifie.</h2>
        <div className="accueil__apercus">
          {APERCUS.map((apercu) => (
            <article className="accueil__apercu" key={apercu.titre}>
              <img
                className="accueil__capture"
                src={apercu.image}
                alt={apercu.alt}
                loading="lazy"
                width={apercu.largeur}
                height={apercu.hauteur}
              />
              <h3>{apercu.titre}</h3>
              <p>{apercu.phrase}</p>
            </article>
          ))}
        </div>
      </section>

      {/* --- D : le désir, un public par carte -------------------------- */}
      <section className="accueil__section accueil__section--pale">
        <h2 className="accueil__titre">Dans quel cas êtes-vous&nbsp;?</h2>
        <div className="accueil__publics">
          {PUBLICS.map((cas) => (
            <article className="accueil__public" key={cas.pour}>
              <h3>{cas.pour}</h3>
              <p>{cas.phrase}</p>
            </article>
          ))}
        </div>
      </section>

      {/* --- A : l'action, et c'est la même qu'en haut ------------------ */}
      <section className="accueil__final">
        <div className="accueil__final-inner stack">
          <h2>Ouvrez votre compte.</h2>
          <p>
            Trois champs suffisent&nbsp;: votre nom, votre numéro, et ce que
            vous venez faire. Puis soixante jours, tout ouvert, sans rien
            payer.
          </p>
          <div className="accueil__actions">
            <Link className="btn btn--inverse btn--grand" to="/inscription">
              Créer un compte
            </Link>
          </div>
          <p className="accueil__rassure">
            Vous avez déjà un compte&nbsp;?{' '}
            <Link to="/connexion">Se connecter</Link>.
          </p>
        </div>
      </section>

      {/*
        --- Le pied, et pourquoi il existe ------------------------------

        Les quatre onglets publics sont partis du haut : ils proposaient
        quatre chemins à quelqu'un qui n'en avait choisi aucun, et
        poussaient hors de l'écran le seul geste que la page prépare.

        Mais ces pages sont **publiques et indexables**, et c'est par elles
        qu'on trouve le produit. Les supprimer de la navigation sans les
        remettre nulle part les rendrait introuvables : une page que
        personne ne peut atteindre n'est lue par personne.

        Un pied de page en liens de texte est l'endroit où ces liens se
        rangent sur un site professionnel. Il ne dispute rien au bouton du
        haut, et il garde les pages atteignables.
      */}
      <footer className="accueil__pied">
        <nav aria-label="Le reste du site">
          <Link to="/recherche">Chercher un professeur</Link>
          <Link to="/professeurs">Les professeurs</Link>
          <Link to="/cours">Les cours enregistrés</Link>
          <Link to="/direct">Les cours en direct</Link>
          <Link to="/contact">Nous joindre</Link>
          <Link to="/mentions-legales">Mentions légales</Link>
        </nav>
        <p>EduQuali — Conakry, Guinée</p>
      </footer>
    </div>
  )
}
