import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Affiche, Surlignage } from '../components/kit'
import { AnimationDuHero } from './AnimationDuHero'
import { ACCUEIL, TEMOIGNAGES, type Titre } from './contenu'
import { Section } from './PagePublique'
import { VisuelDuSite } from './Visuels'

const LaboTableau = lazy(() => import('../labo/LaboTableau').then((m) => ({ default: m.LaboTableau })))

/**
 * Monte son contenu quand la section approche de l'écran (revue de
 * performance, 29/12) : le labo et ses animations pèsent plus que le reste
 * de la page, et la plupart des visiteurs lisent le haut sans descendre.
 */
function AlApproche({ children }: { children: ReactNode }) {
  const repere = useRef<HTMLDivElement>(null)
  const [proche, setProche] = useState(false)
  useEffect(() => {
    const el = repere.current
    if (!el || proche) return
    if (typeof IntersectionObserver === 'undefined') {
      setProche(true)
      return
    }
    const veilleur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting)) setProche(true)
      },
      { rootMargin: '600px 0px' },
    )
    veilleur.observe(el)
    return () => veilleur.disconnect()
  }, [proche])
  return <div ref={repere}>{proche ? children : null}</div>
}

/**
 * La page d'accueil du site (28/12, soir).
 *
 * Un message pour tous, trois portes, puis une section par public — élèves
 * et apprenants, professeurs ou formateurs, écoles et cabinets — chacune
 * avec un vrai écran. Le texte vit dans `contenu.ts` (`ACCUEIL`), où les
 * épreuves le relisent. L'ancienne version : le scratchpad du 28/12.
 */
const rang = (n: number) => ({ '--rang': n }) as CSSProperties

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

/** Le titre d'une section : son public au-dessus, deux temps dessous. */
function TeteDeSection({ etiquette, titre }: { etiquette: string; titre: Titre }) {
  return (
    <div className="accueil__tete site-monte">
      <p className="etiquette">{etiquette}</p>
      <h2 className="site-titre">
        {titre.avant}
        <Surlignage>{titre.surligne}</Surlignage>
      </h2>
    </div>
  )
}

export function AccueilDuSite() {
  const page = ACCUEIL

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  return (
    <div className="site">
      {/* --- 1. La mission, pour tous, et trois portes ---------------------- */}
      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette accueil__mission">
              <DrapeauGuineen />
              {page.hero.surTitre}
            </p>
            <Affiche before={page.hero.titre.avant} accented={page.hero.titre.surligne} after={page.hero.titre.apres} />
            <p className="site-hero__promesse">{page.hero.texte}</p>
            <div className="site-gestes">
              <Link className="btn btn--primary btn--grand site-appel" to="/inscription">
                {page.appel}
              </Link>
              <p className="site-rassure">{page.hero.rassure}</p>
            </div>
            <nav className="accueil__portes" aria-label="Pour qui">
              {page.hero.portes.map((porte) => (
                <a key={porte.vers} className="accueil__porte" href={porte.vers}>
                  {porte.texte}
                </a>
              ))}
            </nav>
          </div>
          <div className="site-hero__ecran site-ecran site-ecran--violette accueil__animation">
            <AnimationDuHero />
          </div>
        </div>
      </header>

      {/* --- 2. Élèves et apprenants ---------------------------------------- */}
      <Section className="site-bande site-bande--feuille accueil__bande" id="apprendre">
        <div className="accueil__public">
          <div className="accueil__public-texte">
            <TeteDeSection etiquette={page.apprendre.etiquette} titre={page.apprendre.titre} />
            <div className="accueil__colonnes">
              {page.apprendre.colonnes.map((c, index) => (
                <div key={c.titre} className="accueil__colonne site-monte" style={rang(index)}>
                  <strong>{c.titre}</strong>
                  <p>{c.texte}</p>
                </div>
              ))}
            </div>
            <ul className="accueil__fonctions" aria-label="Ce que vous y trouvez">
              {page.apprendre.fonctions.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <Link to={page.apprendre.lien.vers}>{page.apprendre.lien.texte}</Link>
          </div>
          <div className="site-ecran site-ecran--violette accueil__ecrans">
            <div className="eventail">
              {(['classement', 'lecon', 'quiz'] as const).map((nom, i) => (
                <div className={`eventail__ecran eventail__ecran--${i}`} key={nom}>
                  <VisuelDuSite nom={nom} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {/* --- 3. Ce qu'en disent ceux qui l'utilisent ---------------------- */}
      <Section className="site-bande site-bande--pale accueil__bande">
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

      {/* --- 4. Un labo à essayer, ici ------------------------------------ */}
      <Section className="site-bande site-bande--feuille accueil__bande accueil__labo" id="labo">
        <div className="site-tete-gauche site-monte">
          <h2 className="site-titre">
            {page.labo.titre.avant}
            <Surlignage>{page.labo.titre.surligne}</Surlignage>
          </h2>
          <p>
            {page.labo.texte} <Link to={page.labo.lien.vers}>{page.labo.lien.texte}</Link>.
          </p>
        </div>
        <AlApproche>
          <Suspense fallback={null}>
            <LaboTableau mode="visiteur" />
          </Suspense>
        </AlApproche>
      </Section>

      {/* --- 5. Professeurs ou formateurs --------------------------------- */}
      <Section className="site-bande site-bande--pale accueil__bande" id="enseigner">
        <TeteDeSection etiquette={page.enseigner.etiquette} titre={page.enseigner.titre} />
        <ul className="accueil__blocs">
          {page.enseigner.blocs.map((b, index) => (
            <li key={b.titre} className="accueil__bloc site-monte" style={rang(index)}>
              <div className="accueil__bloc-texte">
                <h3>{b.titre}</h3>
                <p>{b.texte}</p>
              </div>
              <div className="site-ecran site-ecran--violette accueil__bloc-ecran">
                <VisuelDuSite nom={b.visuel} />
              </div>
            </li>
          ))}
        </ul>
        <p className="accueil__suite">
          <Link to={page.enseigner.lien.vers}>{page.enseigner.lien.texte}</Link>
        </p>
      </Section>

      {/* --- 6. Écoles et cabinets de formation --------------------------- */}
      <Section className="site-bande site-bande--feuille accueil__bande" id="etablissements">
        <div className="accueil__public">
          <div className="accueil__public-texte">
            <TeteDeSection etiquette={page.etablissements.etiquette} titre={page.etablissements.titre} />
            <div className="accueil__colonnes">
              {page.etablissements.colonnes.map((c, index) => (
                <div key={c.titre} className="accueil__colonne site-monte" style={rang(index)}>
                  <strong>{c.titre}</strong>
                  <p>{c.texte}</p>
                </div>
              ))}
            </div>
            <Link to={page.etablissements.lien.vers}>{page.etablissements.lien.texte}</Link>
          </div>
          <div className="site-ecran site-ecran--violette accueil__ecran-seul">
            <VisuelDuSite nom={page.etablissements.visuel} />
          </div>
        </div>
      </Section>

      {/* --- 7. L'appel ---------------------------------------------------- */}
      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            {page.final.titre.avant}
            <Surlignage>{page.final.titre.surligne}</Surlignage>
          </h2>
          <p>{page.final.texte}</p>
          <div className="site-gestes">
            <Link className="btn btn--inverse btn--grand site-appel" to="/inscription">
              {page.appel}
            </Link>
          </div>
        </div>
      </Section>
    </div>
  )
}
