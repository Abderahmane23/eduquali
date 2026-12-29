import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { annoncesPubliques } from '../api/server'
import { Affiche, Surlignage } from '../components/kit'
import { TuileIcone } from '../components/Kpi'
import { lienCourriel, lienWhatsApp } from '../lib/contact'
import { useAsync } from '../lib/useAsync'
import { ENTREPRISES } from './contenu'
import { Section } from './PagePublique'

/** Sous trois vraies offres, les deux exemples complètent la page. */
const OFFRES_SANS_EXEMPLE = 3

/**
 * « Entreprises et services » (29/12, lot 5) : nos services sur mesure, puis
 * les annonces « toute la communauté » des établissements, lues sans compte.
 */
export function EntreprisesEtServices() {
  const page = ENTREPRISES
  const lecture = useAsync(() => annoncesPubliques().catch(() => ({ annonces: [] })), [])
  const annonces = lecture.data?.annonces ?? []
  const exemples = lecture.data && annonces.length < OFFRES_SANS_EXEMPLE ? page.offres.exemples : []

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  return (
    <div className="site">
      <header className="site-hero site-hero--seul">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">{page.hero.surTitre}</p>
            <Affiche before={page.hero.titre.avant} accented={page.hero.titre.surligne} after={page.hero.titre.apres} />
            <p className="site-hero__promesse">{page.hero.texte}</p>
          </div>
        </div>
      </header>

      <Section className="site-bande site-bande--feuille">
        <h2 className="site-titre site-tete">
          {page.surMesure.titre.avant}
          <Surlignage>{page.surMesure.titre.surligne}</Surlignage>
        </h2>
        <div className="services">
          {page.surMesure.services.map((s) => (
            <article key={s.cle} className="service service--carte site-monte">
              <TuileIcone icone={s.icone} ton={s.icone === 'flask' ? 'jaune' : 'violette'} />
              <h3>{s.titre}</h3>
              <p>{s.texte}</p>
              <a className="btn btn--primary" href={lienWhatsApp(s.message)} target="_blank" rel="noreferrer">
                Contactez-nous
              </a>
              <a className="muted small" href={lienCourriel(s.titre)}>
                ou par courriel
              </a>
            </article>
          ))}
        </div>
      </Section>

      <Section className="site-bande">
        <div className="site-tete stack stack--tight">
          <h2 className="site-titre">
            {page.offres.titre.avant}
            <Surlignage>{page.offres.titre.surligne}</Surlignage>
          </h2>
          <p>{page.offres.texte}</p>
        </div>
        <div className="offres-publiques">
          {annonces.map((a) => (
            <article key={a.id} className="offre-publique site-monte">
              {a.media?.type === 'image' ? (
                <img className="offre-publique__media" src={a.media.url} alt="" loading="lazy" />
              ) : a.media?.type === 'video' ? (
                <video className="offre-publique__media" src={a.media.url} muted playsInline controls preload="metadata" />
              ) : null}
              <h3>{a.titre}</h3>
              {a.message ? <p className="offre-publique__message">{a.message}</p> : null}
              <span className="muted small">
                {[a.etablissement.nom, a.etablissement.ville].filter(Boolean).join(' · ')}
              </span>
              {a.etablissement.id ? (
                <Link to={`/etablissements/${a.etablissement.id}`}>Voir l’établissement</Link>
              ) : null}
            </article>
          ))}
          {exemples.map((e) => (
            <article key={e.titre} className="offre-publique offre-publique--exemple site-monte">
              <h3>{e.titre}</h3>
              <p className="offre-publique__message">{e.texte}</p>
            </article>
          ))}
        </div>
      </Section>

      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            {page.final.titre.avant}
            <Surlignage>{page.final.titre.surligne}</Surlignage>
          </h2>
          <p>{page.final.texte}</p>
          <div className="site-gestes">
            <Link className="btn btn--inverse btn--grand site-appel" to={page.final.vers}>
              {page.final.appel}
            </Link>
          </div>
        </div>
      </Section>
    </div>
  )
}
