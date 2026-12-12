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
    image: '/apercus/bande-direct.png',
    alt: 'Écran de l’application : les prochaines séances en direct',
    titre: 'Le cours a lieu en direct',
    phrase:
      'Quinze places, pas une de plus. On lève la main pour parler, et le professeur reprend avant de continuer.',
  },
  {
    image: '/apercus/bande-preuve.png',
    alt: 'Écran de l’application : les minutes de présence d’une élève',
    titre: 'La présence se compte, elle ne se déclare pas',
    phrase:
      'Les minutes suivies, l’heure d’arrivée, les réponses aux points de contrôle toutes les quinze minutes.',
  },
  {
    image: '/apercus/bande-cours.png',
    alt: 'Écran de l’application : des cours vidéo en vente',
    titre: 'Les cours enregistrés se vendent',
    phrase:
      'Le professeur dépose ses vidéos et fixe son prix. Les achats s’affichent sur la même page.',
  },
]

/** Les quatre publics, une carte chacun. Un titre, une phrase. */
const PUBLICS = [
  {
    pour: 'Tu es élève',
    phrase:
      'Suis le cours depuis chez toi, et rattrape sur l’enregistrement si le courant coupe.',
  },
  {
    pour: 'Tu es professeur',
    phrase:
      'Donne tes cours en direct, vends tes vidéos, et reçois sur Orange Money ou MTN MoMo.',
  },
  {
    pour: 'Tu diriges une école',
    phrase:
      'Monte tes classes, suis la présence de chaque élève, et montre-la aux familles.',
  },
  {
    pour: 'Tu tiens un cabinet de formation',
    phrase:
      'Tes classes, tes séances et tes annonces au même endroit. Le premier mois est offert.',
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
            <Affiche
              before="Tout pour apprendre. Tout pour "
              accented="réussir"
              after="."
            />
            <p className="accueil__promesse">
              Des cours en direct avec un professeur, des vidéos à revoir
              autant de fois qu’il faut, et la présence de chaque élève
              comptée par EduQuali.
            </p>

            {/*
              Deux boutons, et un seul principal.

              « Créer un compte » d'abord : c'est le geste que la page
              prépare. « Me connecter » est pour ceux qui reviennent, et il
              n'a pas à peser autant.
            */}
            <div className="accueil__actions">
              <Link className="btn btn--primary btn--grand" to="/inscription">
                Créer un compte
              </Link>
              <Link className="btn btn--ghost btn--grand" to="/connexion">
                Me connecter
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
        <h2 className="accueil__titre">Ce que tu fais avec EduQuali</h2>
        <div className="accueil__apercus">
          {APERCUS.map((apercu) => (
            <article className="accueil__apercu" key={apercu.titre}>
              <img
                className="accueil__capture"
                src={apercu.image}
                alt={apercu.alt}
                loading="lazy"
                width={390}
                height={250}
              />
              <h3>{apercu.titre}</h3>
              <p>{apercu.phrase}</p>
            </article>
          ))}
        </div>
      </section>

      {/* --- D : le désir, un public par carte -------------------------- */}
      <section className="accueil__section accueil__section--pale">
        <h2 className="accueil__titre">Dans quel cas es-tu ?</h2>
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
          <h2>Commence aujourd’hui.</h2>
          <p>
            Crée ton compte en trois champs : ton nom, ton numéro, et ce que
            tu viens faire.
          </p>
          <div className="accueil__actions">
            <Link className="btn btn--primary btn--grand" to="/inscription">
              Créer un compte
            </Link>
          </div>
          <p className="accueil__rassure">
            Tu as déjà un compte&nbsp;? <Link to="/connexion">Connecte-toi</Link>
            .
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
        </nav>
        <p>EduQuali — Conakry, Guinée</p>
      </footer>
    </div>
  )
}
