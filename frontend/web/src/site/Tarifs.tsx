import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { gnf } from '../components/kit'
import {
  POURCENT_COMMISSION,
  POURCENT_PROFESSEUR,
  TARIFS,
  lignesDe,
  prixAnnuelParEleve,
} from '../lib/formules'
import { pageDe, typographie, type PageDuSite } from './contenu'
import { LiensDuSite } from './LiensDuSite'

/**
 * Les tarifs, pour chacun (18/12, revus le 19/12).
 *
 * Demande des revues : « 60 jours d'essai gratuit » se lisait comme des cours
 * gratuits, et rien ne disait combien coûte la suite. Chaque montant vient de
 * `shared/formules/formules.json`, que le serveur facture : aucun chiffre
 * n'est tapé ici. Les frais des opérateurs ne sont pas annoncés, faute de les
 * connaître — d'où l'absence de « avant tout autre frais ».
 *
 * Revue du 19/12 : une carte par abonnement, toutes au même format ; ce que
 * l'abonnement ouvre séparé du prix d'une séance ; et ce qui se passe à la
 * fin — rien n'est prélevé tout seul, et rien n'est effacé.
 */
const EXEMPLES = [50, 150, 400]

/** La durée d'un abonnement d'élève, celle que le serveur compte. */
const JOURS_D_ABONNEMENT = 30

const jours = TARIFS.joursEssai
const formuleGratuite = TARIFS.formules.find((f) => f.code === 'FREE')
const gratuit = formuleGratuite?.nom
/** « 1 cours enregistré par mois » : ce que le gratuit lit (19/12). */
const coursDuGratuit = formuleGratuite ? lignesDe(formuleGratuite)[0] : null

/** Les trois abonnements en une ligne : le nom, puis le prix s'il y en a un. */
function abonnementsEnUneLigne(): string {
  const noms = TARIFS.formules.map((f) =>
    f.prixGnf === 0 ? f.nom : `${f.nom} à ${gnf(f.prixGnf)}`,
  )
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
}

/**
 * Les tarifs en deux phrases, au bas d'une page de lecteur (19/12).
 *
 * Écrites ici et non dans `contenu.ts` : ce sont des montants, et seule cette
 * page a le droit d'en afficher — calculés, jamais tapés. Rien pour les
 * professeurs : leur page dit déjà la commission, dans « Vos revenus ».
 */
export function resumeDesTarifs(cle: PageDuSite['cle']): string | null {
  if (cle === 'ecoles') {
    return typographie(
      `Après ${jours} jours gratuits : ${gnf(TARIFS.ecole.prixParEleveGnf)} par `
        + `élève et par mois, ou ${gnf(prixAnnuelParEleve())} par élève à `
        + 'l’année. Rien n’est prélevé automatiquement, et les séances en '
        + 'direct se paient à la réservation, par l’élève ou sa famille.',
    )
  }
  if (cle === 'eleves' || cle === 'parents') {
    return typographie(
      `${jours} jours d’essai, sans carte bancaire. Ensuite, trois abonnements `
        + `de ${JOURS_D_ABONNEMENT} jours : ${abonnementsEnUneLigne()}. Chaque `
        + 'séance en direct se paie en plus, au prix fixé par le professeur et '
        + 'affiché avant la réservation.',
    )
  }
  return null
}

export function Tarifs() {
  useEffect(() => {
    const avant = document.title
    document.title = 'EduQuali — Tarifs'
    return () => {
      document.title = avant
    }
  }, [])

  const parMois = TARIFS.ecole.prixParEleveGnf
  const parAn = prixAnnuelParEleve()
  const remise = Math.round(TARIFS.ecole.periodes.annee.remise * 100)

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />

      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">Tarifs</p>
            <h1 className="affiche">Ce que coûte EduQuali, pour chacun.</h1>
            <p className="site-hero__promesse">
              Les établissements et les familles bénéficient de {jours} jours
              d’essai sans carte bancaire. Les séances en direct sont payées
              séparément à la réservation.
            </p>
          </div>
        </div>
      </header>

      <section className="site-bande site-bande--feuille">
        <div className="site-grille">
          <div className="site-tete-gauche">
            <h2 className="site-titre">Établissements</h2>
            <p>
              {gnf(parMois)} par élève de vos classes et par mois, après {jours}{' '}
              jours gratuits. À l’année, {gnf(parAn)} par élève&nbsp;: {remise}&nbsp;%
              de moins.
            </p>
          </div>
          <div className="site-suite">
            <table className="site-tarifs">
              <caption>Exemples</caption>
              <thead>
                <tr>
                  <th scope="col">Élèves</th>
                  <th scope="col">Par mois</th>
                  <th scope="col">Par an</th>
                </tr>
              </thead>
              <tbody>
                {EXEMPLES.map((n) => (
                  <tr key={n}>
                    <th scope="row">{n}</th>
                    <td>{gnf(n * parMois)}</td>
                    <td>{gnf(n * parAn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Un élève ajouté en cours de mois ne paie que les jours qui
              restent. Les séances en direct ne sont pas dans l’abonnement&nbsp;:
              chaque place se paie à la réservation, par l’élève ou sa famille.
            </p>
            <p>
              Rien n’est prélevé automatiquement&nbsp;: vous renouvelez depuis
              votre espace. Sans abonnement, vos classes et vos élèves sont
              conservés, et vous les retrouvez dès que vous renouvelez.
            </p>
            <p>
              <Link to={pageDe('ecoles').inscription}>{pageDe('ecoles').appel}</Link>
            </p>
          </div>
        </div>
      </section>

      <section className="site-bande site-bande--pale">
        <div className="site-grille">
          <div className="site-tete">
            <h2 className="site-titre">Élèves et familles</h2>
            <p>
              Chaque abonnement donne accès à un nombre défini de contenus et de
              réservations pendant {JOURS_D_ABONNEMENT} jours. Le prix de chaque
              séance en direct est fixé par le professeur, affiché avant la
              réservation et payé séparément.
            </p>
          </div>
          <ul className="site-roles">
            {TARIFS.formules.map((formule) => (
              <li className="site-role site-abonnement" key={formule.code}>
                <div>
                  {/* Un format pour les trois (19/12) : « Gratuit · gratuit »
                      disait deux fois la même chose. */}
                  <h3>
                    {formule.nom} — {gnf(formule.prixGnf)} / {JOURS_D_ABONNEMENT} jours
                  </h3>
                  <ul className="site-abonnement__lignes">
                    {lignesDe(formule).map((ligne) => (
                      <li key={ligne}>{ligne}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
          <div className="site-tete">
            <p>
              Rien n’est prélevé automatiquement&nbsp;: à la fin des{' '}
              {JOURS_D_ABONNEMENT} jours, vous renouvelez si vous le souhaitez,
              et pour arrêter, il suffit de ne pas renouveler. Votre compte
              repasse alors à l’abonnement {gratuit}, qui ouvre{' '}
              {coursDuGratuit}&nbsp;; vos cours achetés restent à vous, et les
              autres se rouvrent avec un abonnement.
            </p>
          </div>
          <p className="site-lien">
            <Link to={pageDe('eleves').inscription}>{pageDe('eleves').appel}</Link>
          </p>
        </div>
      </section>

      <section className="site-bande site-bande--feuille">
        <div className="site-grille">
          <div className="site-tete-gauche">
            <h2 className="site-titre">Professeurs</h2>
            <p>S’inscrire et publier ses cours ne coûte rien.</p>
          </div>
          <div className="site-suite">
            <p>
              EduQuali prélève {POURCENT_COMMISSION} du prix de chaque vente.
              Votre part — {POURCENT_PROFESSEUR} du prix — est affichée avant la
              mise en vente.
            </p>
            <p>
              Vous demandez le versement de vos revenus par Orange Money ou MTN
              MoMo, depuis votre tableau de bord.
            </p>
            <p>
              <Link to={pageDe('professeurs').inscription}>
                {pageDe('professeurs').appel}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
