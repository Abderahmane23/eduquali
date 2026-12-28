import { Suspense, lazy, useEffect, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'

import { Affiche, Surlignage } from '../components/kit'
import { POURCENT_PROFESSEUR } from '../lib/formules'
import { AnimationDuHero } from './AnimationDuHero'
import { TEMOIGNAGES } from './contenu'
import { Section } from './PagePublique'
import { VisuelDuSite } from './Visuels'

const LaboTableau = lazy(() => import('../labo/LaboTableau').then((m) => ({ default: m.LaboTableau })))

/**
 * La page d'accueil du site (28/12), une seule, pour les élèves et les
 * enseignants d'abord.
 *
 * Demande du propriétaire, dans cet ordre :
 *   1. la mission, et à droite l'animation : l'assistant, le labo, le cours,
 *      l'exercice ;
 *   2. ce qu'en disent ceux qui l'utilisent ;
 *   3. un labo à essayer, sans compte ;
 *   4. les cours vidéo, et ce qu'ils changent pour l'élève ;
 * avec beaucoup d'air, et peu de texte.
 */
const rang = (n: number) => ({ '--rang': n }) as CSSProperties

const POUR_L_ELEVE = [
  {
    titre: 'Apprenez avec votre professeur, et faites-le gagner plus.',
    texte: `Quand vous achetez son cours, ${POURCENT_PROFESSEUR} du prix lui reviennent.`,
  },
  {
    titre: 'Ne manquez plus un cours, même absent de l’école.',
    texte: 'Le cours en direct s’enregistre : vous le revoyez le soir même.',
  },
  {
    titre: 'Revoyez la leçon autant de fois qu’il le faut.',
    texte: 'Sur votre téléphone, chapitre par chapitre, avec ses exercices.',
  },
]

/**
 * Le drapeau de la Guinée (28/12) : trois bandes verticales, rouge, jaune et
 * vert. Ses couleurs sont celles du drapeau, pas de la charte : elles vivent
 * ici, et non dans `app.css`.
 */
function DrapeauGuineen() {
  return (
    <svg className="accueil__drapeau" viewBox="0 0 3 2" width="24" height="16" role="img" aria-label="Drapeau de la Guinée">
      <rect width="1" height="2" x="0" fill="#ce1126" />
      <rect width="1" height="2" x="1" fill="#fcd116" />
      <rect width="1" height="2" x="2" fill="#009460" />
    </svg>
  )
}

export function AccueilDuSite() {
  useEffect(() => {
    const avant = document.title
    document.title = 'EduQuali — Le savoir, par des Guinéens, pour les Guinéens'
    return () => {
      document.title = avant
    }
  }, [])

  return (
    <div className="site">
      {/* --- 1. La mission, et l'application qui la tient ------------------ */}
      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette accueil__mission">
              <DrapeauGuineen />
              Notre mission
            </p>
            <Affiche before="Le savoir, par des Guinéens, " accented="pour les Guinéens." after="" />
            <p className="site-hero__promesse">
              Des cours de qualité, en ligne et à petit prix : de l’école aux compétences professionnelles.
            </p>
            <div className="site-gestes">
              <Link className="btn btn--primary btn--grand site-appel" to="/inscription">
                Créer un compte gratuit
              </Link>
              <p className="site-lien">
                <a href="#labo">Essayer un labo, sans compte</a>
              </p>
              <p className="site-rassure">Inscription gratuite, sans carte bancaire.</p>
            </div>
          </div>
          <div className="site-hero__ecran site-ecran site-ecran--violette accueil__animation">
            <AnimationDuHero />
          </div>
        </div>
      </header>

      {/* --- 2. Ce qu'en disent ceux qui l'utilisent ---------------------- */}
      <Section className="site-bande site-bande--feuille accueil__bande">
        <h2 className="site-titre site-tete site-monte">{TEMOIGNAGES.titre}</h2>
        <ul className="site-temoignages">
          {TEMOIGNAGES.liste.map((t, index) => (
            <li key={t.nom} className="site-temoignage site-monte" style={rang(index)}>
              <figure>
                <blockquote className="site-temoignage__citation">
                  <p>« {t.citation} »</p>
                </blockquote>
                <figcaption className="site-temoignage__nom">
                  <span className="site-temoignage__initiales" aria-hidden="true">
                    {t.nom
                      .split(' ')
                      .map((mot) => mot.charAt(0))
                      .join('')
                      .slice(0, 2)}
                  </span>
                  {t.nom}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Section>

      {/* --- 3. Un labo à essayer, ici ------------------------------------ */}
      <Section className="site-bande site-bande--pale accueil__bande accueil__labo" id="labo">
        <div className="site-tete-gauche site-monte">
          <h2 className="site-titre">Essayez un labo, ici, sans compte.</h2>
          <p>
            Réglez, lancez, mesurez : la physique, la chimie et les maths se testent en direct.{' '}
            <Link to="/laboratoires">Voir tous les laboratoires</Link>.
          </p>
        </div>
        <Suspense fallback={null}>
          <LaboTableau mode="visiteur" />
        </Suspense>
      </Section>

      {/* --- 4. Les cours vidéo ------------------------------------------- */}
      <Section className="site-bande site-bande--feuille accueil__bande">
        <div className="accueil__cours">
          <div className="accueil__cours-texte">
            <h2 className="site-titre site-monte">
              Vos cours, <Surlignage>en vidéo et en direct.</Surlignage>
            </h2>
            <ul className="accueil__messages">
              {POUR_L_ELEVE.map((m, index) => (
                <li key={m.titre} className="site-monte" style={rang(index)}>
                  <strong>{m.titre}</strong>
                  <span>{m.texte}</span>
                </li>
              ))}
            </ul>
            <Link className="btn btn--ghost" to="/cours">
              Voir les cours
            </Link>
          </div>
          <div className="site-ecran site-ecran--violette accueil__ecrans">
            <div className="eventail">
              {(['cours', 'direct', 'catalogue'] as const).map((nom, i) => (
                <div className={`eventail__ecran eventail__ecran--${i}`} key={nom}>
                  <VisuelDuSite nom={nom} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {/* --- 5. Pour qui enseigne ----------------------------------------- */}
      <Section className="site-bande site-bande--pale accueil__bande">
        <div className="accueil__enseignant site-monte">
          <h2 className="site-titre">Vous enseignez ? Vendez vos cours, au prix que vous fixez.</h2>
          <p>Cours en direct, vidéos, cours à domicile : {POURCENT_PROFESSEUR} de chaque vente vous reviennent.</p>
          <div className="gestes">
            <Link className="btn btn--primary" to="/inscription/enseignant">
              Publier mon cours
            </Link>
            <Link className="btn btn--ghost" to="/enseignants">
              Découvrir l’espace enseignant
            </Link>
          </div>
        </div>
      </Section>

      {/* --- 6. L'appel ---------------------------------------------------- */}
      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            Commencez aujourd’hui. <Surlignage>C’est gratuit.</Surlignage>
          </h2>
          <p>Un compte, et tout est là : l’assistant, les labos, les cours.</p>
          <div className="site-gestes">
            <Link className="btn btn--inverse btn--grand site-appel" to="/inscription">
              Créer un compte gratuit
            </Link>
          </div>
        </div>
      </Section>
    </div>
  )
}
