import { Suspense, lazy, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Affiche, Surlignage } from '../components/kit'
import { Icon } from '../components/ui'
import {
  COURRIEL,
  LIEN_COURRIEL,
  NUMEROS,
  lienTelephone,
  numeroAffiche,
} from '../lib/contact'
import { type Atout, type PageDuSite, type Visuel } from './contenu'
import { DemoParProfil } from './DemoParProfil'
import { LiensDuSite } from './LiensDuSite'
import { resumeDesTarifs } from './Tarifs'
import { VisuelDuSite } from './Visuels'

// Chargé à la demande : les autres pages publiques n'en ont pas besoin.
const LaboTableau = lazy(() =>
  import('../labo/LaboTableau').then((m) => ({ default: m.LaboTableau })),
)
const ExempleDeFiches = lazy(() =>
  import('../fiches/ExempleDeFiches').then((m) => ({ default: m.ExempleDeFiches })),
)

/**
 * Le gabarit des quatre pages publiques.
 *
 * --- Une mise en page, quatre lecteurs ----------------------------------
 *
 * L'accueil parle aux écoles, centres et cabinets de formation ; trois pages
 * sœurs parlent aux élèves, aux parents et aux professeurs. Le texte vient de
 * `contenu.ts` ; ce fichier ne contient aucune phrase destinée à un lecteur
 * en particulier.
 *
 * --- L'ordre des sections, et pourquoi c'est celui-là --------------------
 *
 *   1. la promesse, l'appel, et le produit montré tout de suite ; puis, sur
 *      l'accueil, le sélecteur de profil ;
 *   2. trois bénéfices, ou les trois questions que le lecteur se pose ;
 *   3. ce que le produit fait, une chose par rangée, le texte et l'écran
 *      alternés. L'argument le plus fort est sur l'ardoise, au milieu ;
 *   4. ce qui vient en plus, puis ce que voit chacun (accueil) ;
 *   5. les trois étapes : la première doit avoir l'air facile ;
 *   6. les données, les tarifs en bref, puis les objections, auxquelles on
 *      répond sans détour ;
 *   7. l'appel, le même qu'en haut, et un numéro pour qui préfère parler.
 *
 * C'est l'ordre de la revue du 19/12, page par page.
 *
 * Pas de témoignages : il n'en existe pas encore, et on n'en invente pas.
 *
 * --- Douze colonnes --------------------------------------------------------
 *
 * Le fond d'une bande touche les bords de l'écran ; `.site-grille`, dedans,
 * tient le contenu : quatre colonnes sur un téléphone, huit, puis douze, et
 * des marges automatiques de chaque côté. Chaque bloc s'y pose par sa classe,
 * dans la feuille de style : aucune largeur n'est écrite ici.
 *
 * --- Un seul appel à l'action -------------------------------------------
 *
 * `page.appel`, trois fois, vers la même inscription. Les autres liens de la page
 * sont du texte, jamais un second bouton.
 */

/**
 * Anime une section quand elle entre dans l'écran.
 *
 * Le contenu est visible par défaut : c'est le script qui pose « attend »,
 * puis « vu ». Sans script, ou si l'observateur n'existe pas, rien ne bouge
 * et rien n'est caché — une page qui reste blanche parce qu'une animation n'a
 * pas tourné est pire qu'une page sans animation. Et qui a demandé moins de
 * mouvement ne voit aucun effet.
 *
 * `part` : combien du bloc doit être à l'écran avant qu'il ne parte.
 */
export function useApparition<T extends HTMLElement>(part: number) {
  const cible = useRef<T>(null)

  useEffect(() => {
    const noeud = cible.current
    if (!noeud || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Déjà à l'écran : la reculer pour la faire revenir la ferait sursauter.
    if (noeud.getBoundingClientRect().top < window.innerHeight) return

    noeud.dataset.apparition = 'attend'
    const observateur = new IntersectionObserver(
      (entrees) => {
        for (const entree of entrees) {
          if (entree.isIntersecting) {
            noeud.dataset.apparition = 'vu'
            observateur.disconnect()
          }
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: part },
    )
    observateur.observe(noeud)
    return () => observateur.disconnect()
  }, [part])

  return cible
}

export function Section({
  className,
  children,
  id,
}: {
  className: string
  children: ReactNode
  /** Une ancre, pour un lien du haut de page (19/12). */
  id?: string
}) {
  const cible = useApparition<HTMLDivElement>(0)
  return (
    <section className={className} id={id}>
      <div className="site-grille" ref={cible}>
        {children}
      </div>
    </section>
  )
}

/**
 * L'écran d'une section, qui s'anime quand ON LE VOIT.
 *
 * Il a son propre déclencheur : sur un téléphone, il est sous son texte, et
 * ses barres se remplissaient pendant qu'on lisait encore le titre.
 */
function Ecran({ nom, className }: { nom: Visuel; className: string }) {
  const cible = useApparition<HTMLDivElement>(0.4)
  return (
    <div className={className} style={rang(2)} ref={cible}>
      <VisuelDuSite nom={nom} />
    </div>
  )
}

/** Le rang dans une suite : il décale l'arrivée, il ne change pas l'ordre. */
const rang = (n: number) => ({ '--rang': n }) as CSSProperties

function Appel({ page, inverse }: { page: PageDuSite; inverse?: boolean }) {
  return (
    <Link
      className={`btn ${inverse ? 'btn--inverse' : 'btn--primary'} btn--grand site-appel`}
      to={page.appelVers ?? page.inscription}
    >
      {page.appel}
    </Link>
  )
}

/** Une chose que le produit fait. Le numéro décide du côté de l'écran. */
function Rangee({ atout, numero }: { atout: Atout; numero: number }) {
  const inverse = Boolean(atout.visuel) && numero % 2 === 1
  return (
    <Section
      className={[
        'site-bande site-atout',
        atout.ardoise ? 'site-bande--ardoise' : 'site-bande--papier',
        // Sans écran, la rangée devient un énoncé : le titre à gauche, le
        // propos à droite. Avec, une sur deux se retourne.
        atout.visuel ? '' : 'site-atout--texte',
        inverse ? 'site-atout--inverse' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="site-atout__tete site-monte">
        <p className="etiquette">{atout.rubrique}</p>
        <h2 className="site-titre">{atout.titre}</h2>
      </div>
      <div className="site-atout__propos site-monte" style={rang(1)}>
        <p>{atout.texte}</p>
        {atout.fait ? <p className="site-fait">{atout.fait}</p> : null}
      </div>
      {atout.visuel ? (
        <Ecran
          nom={atout.visuel}
          className="site-atout__ecran site-ecran site-monte"
        />
      ) : null}
    </Section>
  )
}

export function PagePublique({ page }: { page: PageDuSite }) {
  const tarifs = resumeDesTarifs(page.cle)

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  return (
    <div className="site">
      {/*
        À qui parle cette page, et les trois autres. Dès 840 px l'en-tête les
        porte lui-même, et cette rangée s'efface.
      */}
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />

      {/* --- 1. La promesse ------------------------------------------- */}
      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            {page.hero.vision ? (
              <div className="site-hero__vision">
                <p className="site-hero__vision-titre">{page.hero.vision.titre}</p>
                <p className="site-hero__vision-texte">{page.hero.vision.texte}</p>
              </div>
            ) : null}
            <p className="etiquette">{page.hero.surTitre}</p>
            <Affiche
              before={page.hero.titre.avant}
              accented={page.hero.titre.surligne}
              after={page.hero.titre.apres}
            />
            <p className="site-hero__promesse">{page.hero.texte}</p>
            <div className="site-gestes">
              <Appel page={page} />
              {/* Un lien et non un second bouton : on peut regarder les cours
                  avant de créer un compte (revue du 19/12). */}
              {page.hero.lien ? (
                <p className="site-lien">
                  {/* Une ancre reste dans la page ; une adresse change de page. */}
                  {page.hero.lien.vers.startsWith('#') ? (
                    <a href={page.hero.lien.vers}>{page.hero.lien.texte}</a>
                  ) : (
                    <Link to={page.hero.lien.vers}>{page.hero.lien.texte}</Link>
                  )}
                </p>
              ) : null}
              <p className="site-rassure">{page.hero.rassure}</p>
              {/* Un numéro, en lien et non en second bouton (panel du 18/12) :
                  « qui est derrière ? » se demandait avant de cliquer. */}
              <p className="site-rassure">
                Vous avez une question&nbsp;? Appelez-nous au{' '}
                <a href={lienTelephone(NUMEROS[0])}>{numeroAffiche(NUMEROS[0])}</a>.
              </p>
            </div>
          </div>
          <div
            className={`site-hero__ecran site-ecran site-ecran--violette${
              page.hero.eventail ? ' site-hero__ecran--eventail' : ''
            }`}
          >
            {page.hero.eventail ? (
              // L'étendue du produit (19/12) : le tableau de l'école devant,
              // l'espace de classe et l'assistant derrière lui.
              <div className="eventail">
                {page.hero.eventail.map((nom, i) => (
                  <div className={`eventail__ecran eventail__ecran--${i}`} key={nom}>
                    <VisuelDuSite nom={nom} prioritaire={i === 0} />
                  </div>
                ))}
              </div>
            ) : (
              <VisuelDuSite nom={page.hero.visuel} prioritaire />
            )}
          </div>
        </div>
      </header>

      {/* --- 1 bis. La démo par profil (18/12), sur l'accueil seulement :
          les pages de lecteur savent déjà à qui elles parlent. ---------- */}
      {page.cle === 'ecoles' ? <DemoParProfil /> : null}

      {/* --- 1 ter. Un laboratoire à essayer, sur la page des élèves
          (21/12) : on règle, on voit, avant d'ouvrir un compte. --------- */}
      {page.cle === 'eleves' ? (
        <Section className="site-bande site-bande--feuille">
          <div className="site-tete-gauche site-monte">
            <h2 className="site-titre">Essayez un laboratoire, sans compte.</h2>
            <p>
              Réglez le circuit et regardez la lampe. <Link to="/laboratoires">Voir tous les laboratoires</Link>.
            </p>
          </div>
          <Suspense fallback={null}>
            <LaboTableau mode="visiteur" />
          </Suspense>
        </Section>
      ) : null}

      {/* --- 1 quater. De votre cours à vos fiches (21/12, lot 4) : un
          exemple préparé, marqué comme tel, à manipuler sans compte. ---- */}
      {page.cle === 'eleves' ? (
        <Section className="site-bande site-bande--pale">
          <div className="site-tete-gauche site-monte">
            <h2 className="site-titre">De votre cours à vos fiches.</h2>
            <p>
              Une photo de cahier, un PDF ou un texte devient une carte mentale, des fiches, un QCM et un résumé.
              Voici un exemple, sur la photosynthèse.
            </p>
          </div>
          <Suspense fallback={null}>
            <ExempleDeFiches />
          </Suspense>
        </Section>
      ) : null}

      {/* --- 2. Trois bénéfices, ou trois questions ------------------- */}
      {page.constat ? (
        <Section className="site-bande site-bande--pale" id="espace">
          <h2 className="site-titre site-tete site-monte">{page.constat.titre}</h2>
          <ol className="site-trois">
            {page.constat.scenes.map((scene, index) => (
              <li className="site-scene site-monte" style={rang(index)} key={scene.question}>
                <span className="site-scene__rang" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <h3>{scene.question}</h3>
                  <p>{scene.texte}</p>
                </div>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {/* --- 2 bis. Ce qu'en disent ceux qui l'utilisent (28/12), la
          troisième section de l'accueil. -------------------------------- */}
      {page.temoignages ? (
        <Section className="site-bande site-bande--feuille">
          <h2 className="site-titre site-tete site-monte">{page.temoignages.titre}</h2>
          <ul className="site-temoignages">
            {page.temoignages.liste.map((t, index) => (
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
      ) : null}

      {/* --- 3. Ce que le produit fait, une chose par rangée ------------ */}
      {page.atouts.map((atout, index) => (
        <Rangee key={atout.titre} atout={atout} numero={index} />
      ))}

      {/* --- 5. Ce qui vient en plus, et ce que voit chacun ------------- */}
      {page.aussi ? (
        <Section className="site-bande site-bande--papier">
          <h2 className="site-titre site-tete site-monte">{page.aussi.titre}</h2>
          {page.aussi.atouts.map((atout, index) => (
            <div className="site-aussi site-monte" style={rang(index)} key={atout.titre}>
              {atout.visuel ? (
                <Ecran
                  nom={atout.visuel}
                  className={index % 2 === 0 ? 'site-ecran' : 'site-ecran site-ecran--jaune'}
                />
              ) : null}
              <p className="etiquette">{atout.rubrique}</p>
              <h3>{atout.titre}</h3>
              <p>{atout.texte}</p>
            </div>
          ))}
        </Section>
      ) : null}

      {page.roles ? (
        <Section className="site-bande site-bande--pale">
          <h2 className="site-titre site-tete site-monte">{page.roles.titre}</h2>
          <ul className="site-roles">
            {page.roles.vues.map((vue, index) => (
              <li className="site-role site-monte" style={rang(index)} key={vue.qui}>
                <span className="site-role__icone">
                  <Icon name={vue.icone} size={24} />
                </span>
                <div>
                  <h3>{vue.qui}</h3>
                  <p>{vue.texte}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* --- Les Olympiades EduQuali (20/12) : écoles et élèves --------- */}
      {page.olympiades ? (
        <Section className="site-bande site-bande--pale">
          <div className="site-olympiades__corps site-monte">
            <p className="etiquette">{page.olympiades.rubrique}</p>
            <h2 className="site-titre">{page.olympiades.titre}</h2>
            <p>{page.olympiades.texte}</p>
            {/* Un lien et non un bouton : la page n'a qu'un appel. */}
            <p className="site-lien">
              <Link to="/olympiades">Voir les Olympiades</Link>
            </p>
          </div>
        </Section>
      ) : null}

      {/* --- 6. Les trois étapes -------------------------------------- */}
      <Section className="site-bande site-bande--jaune">
        <h2 className="site-titre site-tete site-monte">{page.etapes.titre}</h2>
        <ol className="site-trois">
          {page.etapes.liste.map((etape, index) => (
            <li className="site-etape site-monte" style={rang(index)} key={etape.titre}>
              <span className="site-etape__rang" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{etape.titre}</h3>
                <p>{etape.texte}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="site-gestes">
          <Appel page={page} />
        </div>
      </Section>

      {/* --- 7. Les données, puis les objections ------------------------ */}
      {page.donnees ? (
        <Section className="site-bande site-bande--feuille">
          <h2 className="site-titre site-tete site-monte">{page.donnees.titre}</h2>
          <ul className="site-trois">
            {page.donnees.points.map((point, index) => (
              <li className="site-point site-monte" style={rang(index)} key={point.titre}>
                <h3>{point.titre}</h3>
                <p>{point.texte}</p>
              </li>
            ))}
          </ul>
          <p className="site-lien">
            <Link to="/mentions-legales">Lire nos mentions légales</Link>
          </p>
        </Section>
      ) : null}

      {/* --- Les tarifs en bref (19/12), avant les objections : « combien
          après l'essai ? » est la première d'entre elles. -------------- */}
      {tarifs ? (
        <Section className="site-bande site-bande--pale">
          <div className="site-tete-gauche site-monte">
            <h2 className="site-titre">Ce que coûte EduQuali</h2>
          </div>
          <div className="site-suite site-monte" style={rang(1)}>
            <p>{tarifs}</p>
            <p className="site-lien">
              <Link to="/tarifs">Voir tous les tarifs</Link>
            </p>
          </div>
        </Section>
      ) : null}

      <Section className="site-bande site-bande--feuille">
        <div className="site-tete-gauche site-tete-gauche--colle">
          <h2 className="site-titre">Vos questions</h2>
          <p>
            Une autre question&nbsp;? Appelez le{' '}
            <a href={lienTelephone(NUMEROS[0])}>{numeroAffiche(NUMEROS[0])}</a>{' '}
            ou écrivez à <a href={LIEN_COURRIEL}>{COURRIEL}</a>.
          </p>
        </div>
        <div className="site-suite">
          {page.questions.map((q) => (
            <details className="site-question" key={q.question}>
              <summary>{q.question}</summary>
              <p>{q.reponse}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* --- 8. L'appel, le même qu'en haut ---------------------------- */}
      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            {page.final.titre.avant}
            <Surlignage>{page.final.titre.surligne}</Surlignage>
            {page.final.titre.apres}
          </h2>
          <p>{page.final.texte}</p>
          <div className="site-gestes">
            <Appel page={page} inverse />
          </div>
          <p className="site-final__contact">
            <span>Vous préférez en parler&nbsp;?</span>
            {NUMEROS.map((numero) => (
              <a key={numero} href={lienTelephone(numero)}>
                {numeroAffiche(numero)}
              </a>
            ))}
          </p>
        </div>
      </Section>
    </div>
  )
}
