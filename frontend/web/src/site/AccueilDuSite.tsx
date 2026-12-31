import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'

import { adresseDeLaVignette, serveurDisponible, vitrineDesCours } from '../api/server'
import { Affiche, Surlignage } from '../components/kit'
import { Icon } from '../components/ui'
import { COURRIEL, LIEN_COURRIEL, NUMEROS, lienTelephone, numeroAffiche } from '../lib/contact'
import { useAsync } from '../lib/useAsync'
import { ACCUEIL, TEMOIGNAGES, type Titre } from './contenu'
import { Section } from './PagePublique'
import { CarrouselDuHero } from './CarrouselDuHero'
import { dureeCourte, rangeeDeCours, teinteDeLaVignette, type CarteAffichee } from './vitrine'

/**
 * La page d'accueil du site : les cabinets de formation et les écoles (31/12).
 *
 * Décision du propriétaire : le site les sert d'abord. Les élèves et les
 * professeurs gardent leur page, sous « Professeurs et élèves » dans le menu.
 *
 * L'ordre répond aux trois questions d'un directeur, dans l'ordre où il se
 * les pose : à quoi ressemble un catalogue en ligne (les cours), qu'est-ce
 * que j'y gagne (trois bénéfices), qu'est-ce que j'y trouve (les fonctions),
 * puis comment commencer et ce que ça coûte. Le texte vit dans `contenu.ts`
 * (`ACCUEIL`) ; l'ancienne page, dans le scratchpad du 31/12.
 */
const rang = (n: number) => ({ '--rang': n }) as CSSProperties

function TitreEnDeuxTemps({ titre }: { titre: Titre }) {
  return (
    <h2 className="site-titre">
      {titre.avant}
      <Surlignage>{titre.surligne}</Surlignage>
      {titre.apres}
    </h2>
  )
}

/** Le bouton de la page : l'essai d'un établissement, le même en haut et en bas. */
function Appel({ inverse }: { inverse?: boolean }) {
  return (
    <Link
      className={`btn ${inverse ? 'btn--inverse' : 'btn--primary'} btn--grand site-appel`}
      to={ACCUEIL.inscription}
    >
      {ACCUEIL.appel}
    </Link>
  )
}

/**
 * La vignette d'un cours : la couverture du vrai cours quand elle existe,
 * sinon la couleur de sa matière et le signe de lecture. Rien de lourd :
 * l'image ne se charge qu'à l'approche (`loading="lazy"`), et une vignette
 * dessinée ne pèse rien sur un forfait guinéen.
 */
function Vignette({ carte, numero }: { carte: CarteAffichee; numero: number }) {
  const [sansImage, setSansImage] = useState(false)
  const couverture = carte.id && !sansImage ? adresseDeLaVignette(carte.id) : null
  const duree = dureeCourte(carte.minutes)
  return (
    <div className="vitrine__vignette" style={{ '--teinte': teinteDeLaVignette(carte.matiere, numero) } as CSSProperties}>
      {couverture ? (
        <img src={couverture} alt="" loading="lazy" decoding="async" onError={() => setSansImage(true)} />
      ) : (
        <span className="vitrine__lecture" aria-hidden="true">
          <Icon name="play" size={28} />
        </span>
      )}
      {carte.matiere ? <span className="vitrine__matiere">{carte.matiere}</span> : null}
      {duree ? <span className="vitrine__duree">{duree}</span> : null}
    </div>
  )
}

function CarteDeCours({ carte, numero }: { carte: CarteAffichee; numero: number }) {
  const corps = (
    <>
      <Vignette carte={carte} numero={numero} />
      <h3 className="vitrine__titre">{carte.titre}</h3>
      {carte.etablissement ? <p className="vitrine__ecole">{carte.etablissement}</p> : null}
      <p className="vitrine__formateur">{carte.formateur}</p>
    </>
  )
  return (
    <li className="vitrine__carte site-monte" style={rang(numero)}>
      {/* Un vrai cours ouvre sa fiche ; un exemple ne mène nulle part. */}
      {carte.id ? (
        <Link to={`/cours/${encodeURIComponent(carte.id)}`} className="vitrine__lien">
          {corps}
        </Link>
      ) : (
        corps
      )}
    </li>
  )
}

function RangeeDeCours({ titre, cartes, id }: { titre: string; cartes: CarteAffichee[]; id: string }) {
  return (
    <div className="vitrine__rangee" aria-labelledby={id}>
      <h2 className="site-titre vitrine__tete" id={id}>
        {titre}
      </h2>
      <ul className="vitrine__cartes">
        {cartes.map((carte, numero) => (
          <CarteDeCours key={carte.id ?? carte.titre} carte={carte} numero={numero} />
        ))}
      </ul>
    </div>
  )
}

export function AccueilDuSite() {
  const page = ACCUEIL
  const vitrine = useAsync(
    () => (serveurDisponible ? vitrineDesCours.lire() : Promise.resolve({ tous: [], professionnels: [] })),
    [],
  )

  useEffect(() => {
    const avant = document.title
    document.title = page.titreDeLaPage
    return () => {
      document.title = avant
    }
  }, [page.titreDeLaPage])

  const tous = rangeeDeCours(vitrine.data?.tous ?? [], page.cours.exemples.tous)
  const professionnels = rangeeDeCours(vitrine.data?.professionnels ?? [], page.cours.exemples.professionnels)

  return (
    <div className="site">
      {/* --- 1. La promesse ---------------------------------------------- */}
      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">{page.hero.surTitre}</p>
            <Affiche before={page.hero.titre.avant} accented={page.hero.titre.surligne} after={page.hero.titre.apres} />
            <p className="site-hero__promesse">{page.hero.texte}</p>
            <div className="site-gestes">
              <Appel />
              <p className="site-rassure">{page.hero.rassure}</p>
            </div>
          </div>
          {/* Cinq écrans, un toutes les trois secondes (31/12). */}
          <div className="site-hero__ecran site-ecran site-ecran--violette">
            <CarrouselDuHero ecrans={page.hero.carrousel} />
          </div>
        </div>
      </header>

      {/* --- 2. Les cours : tous, puis les formations professionnelles ---- */}
      <Section className="site-bande site-bande--feuille">
        {/* Les vrais cours, quand la vitrine en a ; des exemples sinon. Pas
            d'attente visible : les exemples tiennent la place. */}
        <RangeeDeCours titre={page.cours.tous} cartes={tous} id="vitrine-tous" />
        <RangeeDeCours titre={page.cours.professionnels} cartes={professionnels} id="vitrine-pro" />
        <p className="site-lien">
          <Link to={page.cours.lien.vers}>{page.cours.lien.texte}</Link>
        </p>
      </Section>

      {/* --- 3. Trois bénéfices ------------------------------------------ */}
      <Section className="site-bande site-bande--pale">
        <div className="site-tete site-monte">
          <TitreEnDeuxTemps titre={page.benefices.titre} />
        </div>
        <ul className="site-trois">
          {page.benefices.liste.map((b, index) => (
            <li key={b.titre} className="site-point site-monte" style={rang(index)}>
              <h3>{b.titre}</h3>
              <p>{b.texte}</p>
              {b.exemples ? (
                <ul className="accueil__exemples">
                  {b.exemples.map((exemple) => (
                    <li key={exemple}>{exemple}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </Section>

      {/* --- 4. Les fonctions, une carte chacune ------------------------- */}
      <Section className="site-bande site-bande--feuille" id="fonctions">
        <div className="site-tete site-monte">
          <TitreEnDeuxTemps titre={page.fonctions.titre} />
        </div>
        <ul className="accueil__fonctions-cartes">
          {page.fonctions.cartes.map((carte, index) => (
            <li key={carte.titre} className="accueil__fonction site-monte" style={rang(index % 3)}>
              <span className="tile" aria-hidden="true">
                <Icon name={carte.icone} size={22} />
              </span>
              <h3>{carte.titre}</h3>
              <p>{carte.texte}</p>
            </li>
          ))}
        </ul>
        <p className="site-lien">
          <Link to="/fonctionnalites">Voir toutes les fonctionnalités</Link>
        </p>
      </Section>

      {/* --- 5. Ce qu'en disent les apprenants --------------------------- */}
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

      {/* --- 6. Les trois étapes ----------------------------------------- */}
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
          <Appel />
        </div>
      </Section>

      {/* --- 7. Vos questions -------------------------------------------- */}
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
          <p className="site-lien">
            <Link to="/tarifs">Voir tous les tarifs</Link>
          </p>
        </div>
      </Section>

      {/* --- 8. L'appel, le même qu'en haut ------------------------------ */}
      <Section className="site-bande site-final">
        <div className="site-final__corps site-monte">
          <h2>
            {page.final.titre.avant}
            <Surlignage>{page.final.titre.surligne}</Surlignage>
          </h2>
          <p>{page.final.texte}</p>
          <div className="site-gestes">
            <Appel inverse />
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
