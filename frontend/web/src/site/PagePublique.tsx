import { useEffect, useRef } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { Affiche } from '../components/kit'
import {
  COURRIEL,
  LIEN_COURRIEL,
  NUMEROS,
  lienTelephone,
  numeroAffiche,
} from '../lib/contact'
import { APPEL, PAGES, type PageDuSite } from './contenu'
import { VisuelDuSite } from './Visuels'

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
 *   1. la promesse, l'appel, et le produit montré tout de suite ;
 *   2. ce que le lecteur vit aujourd'hui, en trois questions qu'il se pose ;
 *   3. ce que le produit fait, une chose par rangée, le texte et l'écran
 *      alternés — pas trois cartes identiques ;
 *   4. les trois étapes : la première doit avoir l'air facile ;
 *   5. ses objections, auxquelles on répond sans détour ;
 *   6. l'appel, le même qu'en haut, et un numéro pour qui préfère parler.
 *
 * Pas de témoignages : il n'en existe pas encore, et on n'en invente pas.
 *
 * --- Un seul appel à l'action -------------------------------------------
 *
 * `APPEL`, trois fois, vers la même inscription. Les autres liens de la page
 * sont du texte, jamais un second bouton.
 */

/**
 * Fait paraître une section quand elle entre dans l'écran.
 *
 * Le contenu est visible par défaut : c'est le script qui le masque puis le
 * révèle. Sans script, ou si l'observateur n'existe pas, rien n'est caché —
 * une page qui reste blanche parce qu'une animation n'a pas tourné est pire
 * qu'une page sans animation. Et qui a demandé moins de mouvement ne voit
 * aucun effet.
 */
function useApparition<T extends HTMLElement>() {
  const cible = useRef<T>(null)

  useEffect(() => {
    const noeud = cible.current
    if (!noeud || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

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
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
    )
    observateur.observe(noeud)
    return () => observateur.disconnect()
  }, [])

  return cible
}

function Section({
  className,
  children,
  etiquette,
}: {
  className: string
  children: React.ReactNode
  etiquette?: string
}) {
  const cible = useApparition<HTMLElement>()
  return (
    <section className={className} ref={cible} aria-label={etiquette}>
      {children}
    </section>
  )
}

function Appel({ vers, inverse }: { vers: string; inverse?: boolean }) {
  return (
    <Link
      className={`btn ${inverse ? 'btn--inverse' : 'btn--primary'} btn--grand site-appel`}
      to={vers}
    >
      {APPEL}
    </Link>
  )
}

export function PagePublique({ page }: { page: PageDuSite }) {
  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  return (
    <div className="site">
      {/* À qui parle cette page, et les trois autres. */}
      <nav className="site-lecteurs" aria-label="Vous êtes">
        {PAGES.map((p) => (
          <NavLink
            key={p.cle}
            to={p.chemin}
            end
            className="site-lecteurs__lien"
          >
            {p.onglet}
          </NavLink>
        ))}
      </nav>

      {/* --- 1. La promesse ------------------------------------------- */}
      <header className="site-hero">
        <div className="site-hero__texte">
          <p className="etiquette">{page.hero.surTitre}</p>
          <Affiche
            before={page.hero.titre.avant}
            accented={page.hero.titre.surligne}
            after={page.hero.titre.apres}
          />
          <p className="site-hero__promesse">{page.hero.texte}</p>
          <div className="site-hero__gestes">
            <Appel vers={page.inscription} />
          </div>
          <p className="site-rassure">{page.hero.rassure}</p>
        </div>
        <div className="site-hero__visuel">
          <VisuelDuSite nom={page.hero.visuel} prioritaire />
        </div>
      </header>

      {/* --- 2. Ce que le lecteur vit aujourd'hui ---------------------- */}
      <Section className="site-bande site-bande--feuille">
        <div className="site-colonne">
          <h2 className="site-titre">{page.constat.titre}</h2>
          <ol className="site-scenes">
            {page.constat.scenes.map((scene, index) => (
              <li className="site-scene" key={scene.question}>
                <span className="site-scene__rang" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="site-scene__question">{scene.question}</h3>
                  <p>{scene.texte}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {/* --- 3. Ce que le produit fait, une chose par rangée ------------ */}
      <div className="site-colonne site-atouts">
        {page.atouts.map((atout, index) => (
          <Section
            key={atout.titre}
            className={[
              'site-atout',
              // Sans écran, la rangée devient un énoncé : le titre à gauche,
              // le propos à droite. Avec, une sur deux se retourne.
              atout.visuel ? '' : 'site-atout--texte',
              atout.visuel && index % 2 === 1 ? 'site-atout--inverse' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {atout.visuel ? (
              <>
                <div className="site-atout__texte">
                  <p className="etiquette">{atout.rubrique}</p>
                  <h2 className="site-titre">{atout.titre}</h2>
                  <p>{atout.texte}</p>
                  {atout.fait ? <p className="site-fait">{atout.fait}</p> : null}
                </div>
                <div className="site-atout__visuel">
                  <VisuelDuSite nom={atout.visuel} />
                </div>
              </>
            ) : (
              <>
                <div className="site-atout__texte">
                  <p className="etiquette">{atout.rubrique}</p>
                  <h2 className="site-titre">{atout.titre}</h2>
                </div>
                <div className="site-atout__texte">
                  <p>{atout.texte}</p>
                  {atout.fait ? <p className="site-fait">{atout.fait}</p> : null}
                </div>
              </>
            )}
          </Section>
        ))}
      </div>

      {/* --- 4. Les trois étapes -------------------------------------- */}
      <Section className="site-bande site-bande--pale">
        <div className="site-colonne">
          <h2 className="site-titre">{page.etapes.titre}</h2>
          <ol className="site-etapes">
            {page.etapes.liste.map((etape, index) => (
              <li className="site-etape" key={etape.titre}>
                <span className="site-etape__rang" aria-hidden="true">
                  {index + 1}
                </span>
                <h3>{etape.titre}</h3>
                <p>{etape.texte}</p>
              </li>
            ))}
          </ol>
          <div className="site-hero__gestes">
            <Appel vers={page.inscription} />
          </div>
        </div>
      </Section>

      {/* --- 5. Les objections ---------------------------------------- */}
      <Section className="site-bande">
        <div className="site-colonne site-questions">
          <div className="site-questions__tete">
            <h2 className="site-titre">Vos questions</h2>
            <p>
              Une autre question&nbsp;? Appelez le{' '}
              <a href={lienTelephone(NUMEROS[0])}>{numeroAffiche(NUMEROS[0])}</a>{' '}
              ou écrivez à <a href={LIEN_COURRIEL}>{COURRIEL}</a>.
            </p>
          </div>
          <div className="site-questions__liste">
            {page.questions.map((q) => (
              <details className="site-question" key={q.question}>
                <summary>{q.question}</summary>
                <p>{q.reponse}</p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      {/* --- 6. L'appel, le même qu'en haut ---------------------------- */}
      <Section className="site-final">
        <div className="site-colonne site-final__corps">
          <h2>{page.final.titre}</h2>
          <p>{page.final.texte}</p>
          <div className="site-hero__gestes">
            <Appel vers={page.inscription} inverse />
          </div>
          <p className="site-final__contact">
            Vous préférez en parler&nbsp;?{' '}
            {NUMEROS.map((numero, index) => (
              <span key={numero}>
                <a href={lienTelephone(numero)}>{numeroAffiche(numero)}</a>
                {index < NUMEROS.length - 1 ? ' · ' : ''}
              </span>
            ))}
          </p>
        </div>
      </Section>

      <PiedDuSite />
    </div>
  )
}

/**
 * Le pied : les pages qu'on doit pouvoir atteindre sans qu'elles disputent
 * rien à l'appel du haut.
 *
 * Les listes publiques (professeurs, cours, directs, établissements) sont
 * indexables, et c'est par elles qu'on trouve le produit. Les retirer de la
 * navigation sans les remettre ici les rendrait introuvables.
 */
function PiedDuSite() {
  return (
    <footer className="site-pied">
      <div className="site-colonne site-pied__colonnes">
        <nav aria-label="EduQuali pour">
          <strong>EduQuali pour</strong>
          {/*
            Écrits en toutes lettres, et non tirés de `PAGES` : l'épreuve de
            navigation cherche une porte vers chaque route déclarée, et elle
            lit des adresses, pas des variables.
          */}
          <Link to="/">Les établissements</Link>
          <Link to="/eleves">Les élèves</Link>
          <Link to="/parents">Les parents</Link>
          <Link to="/enseigner">Les professeurs</Link>
        </nav>
        <nav aria-label="Parcourir">
          <strong>Parcourir</strong>
          <Link to="/recherche">Chercher un professeur</Link>
          <Link to="/professeurs">L’annuaire des professeurs</Link>
          <Link to="/direct">Les cours en direct</Link>
          <Link to="/cours">Les cours enregistrés</Link>
          <Link to="/etablissements">L’annuaire des établissements</Link>
        </nav>
        <nav aria-label="EduQuali">
          <strong>EduQuali</strong>
          <Link to="/contact">Nous joindre</Link>
          <Link to="/mentions-legales">Mentions légales</Link>
          <Link to="/connexion">Se connecter</Link>
        </nav>
      </div>
      <p className="site-colonne site-pied__signature">
        EduQuali — Conakry, République de Guinée
      </p>
    </footer>
  )
}
