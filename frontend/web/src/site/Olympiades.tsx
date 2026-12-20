import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

import { olympiades as olympiadesApi, type Olympiades } from '../api/server'
import { TableauDesMedailles, TourDeGuinee } from '../components/Olympiades'
import { Affiche, Surlignage } from '../components/kit'
import { useAsync } from '../lib/useAsync'
import { OLYMPIADES, pageDe } from './contenu'
import { LiensDuSite } from './LiensDuSite'
import { Section } from './PagePublique'

/**
 * La page publique des Olympiades EduQuali (20/12).
 *
 * Demande du propriétaire : « promouvoir comme un atout important » ce que
 * font les « JO éducatifs » de Conakry — préparer le BEPC et le BAC par la
 * compétition. Ici : classe contre classe, l'entraide par le relais, et le
 * tour de Guinée comme récit.
 *
 * Un seul moment animé, avec GSAP : les vingt villes du tour arrivent l'une
 * après l'autre quand on les voit. GSAP n'est chargé qu'à ce moment-là, et
 * rien ne bouge quand le système demande moins d'animations.
 */

/** Les villes de la saison, telles que le serveur les compte. */
const TOUR_PAR_DEFAUT = [
  'Conakry', 'Dubréka', 'Coyah', 'Kindia', 'Mamou',
  'Dalaba', 'Pita', 'Labé', 'Tougué', 'Dinguiraye',
  'Dabola', 'Faranah', 'Kouroussa', 'Siguiri', 'Kankan',
  'Kérouané', 'Kissidougou', 'Guéckédou', 'Macenta', 'Nzérékoré',
]

function TourAnime({ villes }: { villes: string[] }) {
  const cible = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const noeud = cible.current
    if (!noeud || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let fini = false
    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (!entree?.isIntersecting) return
        observateur.disconnect()
        void import('gsap').then(({ gsap }) => {
          if (fini) return
          gsap.from(noeud.querySelectorAll('.tour-guinee__ville'), {
            opacity: 0,
            y: 12,
            duration: 0.35,
            ease: 'power2.out',
            stagger: 0.05,
            clearProps: 'all',
          })
        })
      },
      { threshold: 0.3 },
    )
    observateur.observe(noeud)
    return () => {
      fini = true
      observateur.disconnect()
    }
  }, [])

  return (
    <div className="site-tour" ref={cible}>
      <TourDeGuinee villes={villes} />
    </div>
  )
}

export function PageOlympiades() {
  const saison = useAsync<Olympiades>(() => olympiadesApi.saison(), [])
  const page = OLYMPIADES
  const ecoles = pageDe('ecoles')
  const eleves = pageDe('eleves')

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  const villes = saison.data?.tour?.length ? saison.data.tour : TOUR_PAR_DEFAUT

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />

      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">{page.hero.surTitre}</p>
            <Affiche
              before={page.hero.titre.avant}
              accented={page.hero.titre.surligne}
              after={page.hero.titre.apres}
            />
            <p className="site-hero__promesse">{page.hero.texte}</p>
            <div className="site-gestes">
              <Link className="btn btn--primary" to={ecoles.inscription}>
                Inscrire mes classes
              </Link>
              <p className="site-lien">
                <Link to={eleves.inscription}>Je suis élève : créer mon compte</Link>
              </p>
              <p className="site-rassure">{page.hero.rassure}</p>
            </div>
          </div>
          <div className="site-hero__ecran site-olympiades__tour">
            <TourAnime villes={villes} />
          </div>
        </div>
      </header>

      <Section className="site-bande site-bande--jaune">
        <h2 className="site-titre site-tete site-monte">{page.regles.titre}</h2>
        <ol className="site-trois">
          {page.regles.liste.map((regle, index) => (
            <li className="site-etape site-monte" key={regle.titre}>
              <span className="site-etape__rang" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{regle.titre}</h3>
                <p>{regle.texte}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section className="site-bande site-bande--feuille">
        <div className="site-tete-gauche site-monte">
          <h2 className="site-titre">{page.recit.titre}</h2>
          <p>{page.recit.texte}</p>
        </div>
        <div className="site-olympiades__tableaux">
          <TableauDesMedailles
            titre="Le tableau des écoles"
            lignes={saison.data?.ecoles ?? []}
            vide="Les premières médailles tombent à la fin de la première semaine de la saison."
          />
          <TableauDesMedailles
            titre="Le tableau des équipes"
            lignes={saison.data?.tableau ?? []}
            vide="Classes et équipes de ville s’y affichent dès la première épreuve terminée."
          />
        </div>
      </Section>

      <Section className="site-bande site-bande--feuille">
        <div className="site-tete-gauche site-tete-gauche--colle">
          <h2 className="site-titre">Vos questions</h2>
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

      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            {page.final.titre.avant}
            <Surlignage>{page.final.titre.surligne}</Surlignage>
            {page.final.titre.apres}
          </h2>
          <p>{page.final.texte}</p>
          <div className="site-gestes">
            <Link className="btn btn--inverse" to={ecoles.inscription}>
              Inscrire mes classes
            </Link>
          </div>
        </div>
      </Section>
    </div>
  )
}
