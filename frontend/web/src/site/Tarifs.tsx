import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { gnf } from '../components/kit'
import { Icon } from '../components/ui'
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
        + 'l’année, séances en direct de vos professeurs comprises. Rien '
        + 'n’est prélevé automatiquement.',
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

/** Une carte du tableau des prix : un lecteur, son prix, ce qu'il a. */
interface CarteDePrix {
  cle: string
  nom: string
  pour: string
  montant: string
  unite: string
  /** Une précision sous le prix. */
  sous?: string
  lignes: string[]
  appel: string
  vers: string
}

/**
 * Le tableau des prix (19/12) : trois cartes, une par lecteur, côte à côte.
 *
 * Demande du propriétaire : un tableau comme ceux des sites connus, centré,
 * qui tient dans l'écran sans défiler. Une carte par lecteur — l'école, la
 * famille, le professeur — parce que ce sont trois façons de payer, et non
 * trois niveaux d'un même produit. Le détail des abonnements des familles et
 * les exemples des écoles viennent dessous, pour qui veut aller plus loin.
 *
 * Aucune carte n'est dite « la plus choisie » : ce serait un chiffre inventé.
 */
function cartesDePrix(): CarteDePrix[] {
  const parMois = TARIFS.ecole.prixParEleveGnf
  const remise = Math.round(TARIFS.ecole.periodes.annee.remise * 100)
  const prixDesFamilles = TARIFS.formules.map((f) => f.prixGnf)
  return [
    {
      cle: 'ecoles',
      nom: 'Établissements',
      pour: 'Écoles, centres et universités',
      montant: gnf(parMois),
      unite: 'par élève et par mois',
      sous: typographie(
        `ou ${gnf(prixAnnuelParEleve())} par élève à l’année, ${remise} % de moins`,
      ),
      lignes: [
        `${jours} jours gratuits, sans carte bancaire`,
        // Décision du 19/12 : l'abonnement comprend les séances de l'école.
        'Les séances en direct de vos professeurs comprises',
        'Classes, présence, recrutement, annonces et assistant IA',
        'Rien n’est prélevé automatiquement',
      ],
      appel: pageDe('ecoles').appel,
      vers: pageDe('ecoles').inscription,
    },
    {
      cle: 'familles',
      nom: 'Élèves et familles',
      pour: 'Élèves, étudiants et parents',
      montant: `Dès ${gnf(Math.min(...prixDesFamilles))}`,
      unite: `par ${JOURS_D_ABONNEMENT} jours`,
      sous: `${jours} jours d’essai, sans carte bancaire`,
      lignes: [
        // La durée est dite sous le prix : chaque ligne garde le nom et le
        // montant, et tient sur une ligne.
        ...TARIFS.formules.map((formule) => `${formule.nom} — ${gnf(formule.prixGnf)}`),
        'Hors école, chaque séance en direct se paie à la réservation',
      ],
      appel: pageDe('eleves').appel,
      vers: pageDe('eleves').inscription,
    },
    {
      cle: 'professeurs',
      nom: 'Professeurs',
      pour: 'Professeurs et répétiteurs',
      montant: gnf(0),
      unite: 'pour vous inscrire et publier vos cours',
      sous: `EduQuali prélève ${POURCENT_COMMISSION} du prix de chaque vente`,
      lignes: [
        `Votre part, ${POURCENT_PROFESSEUR}, affichée avant la mise en vente`,
        'Vous fixez le prix de vos séances et de vos cours',
        'Versement par Orange Money ou MTN MoMo',
      ],
      appel: pageDe('professeurs').appel,
      vers: pageDe('professeurs').inscription,
    },
  ]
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

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />

      {/* --- Le tableau : tout ce qu'il faut savoir, dans un écran -------- */}
      <section className="site-prix">
        <div className="site-grille site-grille--large">
          <header className="site-prix__tete">
            <p className="etiquette">Tarifs</p>
            <h1 className="site-prix__titre">Ce que coûte EduQuali, pour chacun.</h1>
            {/* Pas d'introduction (19/12) : chaque carte dit l'essai, la
                carte bancaire et les séances payées à la réservation, et le
                tableau doit tenir dans l'écran. */}
          </header>
          <ul className="site-prix__cartes">
            {cartesDePrix().map((carte) => (
              <li className="site-prix__carte" key={carte.cle}>
                <div className="site-prix__entete">
                  <h2 className="site-prix__nom">{carte.nom}</h2>
                  <p className="site-prix__pour">{carte.pour}</p>
                </div>
                <p className="site-prix__montant">
                  <strong>{carte.montant}</strong>
                  <span>{carte.unite}</span>
                </p>
                {carte.sous ? <p className="site-prix__sous">{carte.sous}</p> : null}
                <ul className="site-prix__lignes">
                  {carte.lignes.map((ligne) => (
                    <li key={ligne}>
                      <Icon name="check" size={16} />
                      <span>{ligne}</span>
                    </li>
                  ))}
                </ul>
                <Link className="btn btn--primary site-prix__bouton" to={carte.vers}>
                  {carte.appel}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* --- Le détail, pour qui veut aller plus loin --------------------- */}
      <section className="site-bande site-bande--pale">
        <div className="site-grille">
          <div className="site-tete">
            <h2 className="site-titre">Ce que chaque abonnement ouvre</h2>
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
        </div>
      </section>

      <section className="site-bande site-bande--feuille">
        <div className="site-grille">
          <div className="site-tete">
            <h2 className="site-titre">Établissements&nbsp;: quelques exemples</h2>
            <p>
              Un élève ajouté en cours de mois ne paie que les jours qui
              restent. Rien n’est prélevé automatiquement&nbsp;: vous renouvelez
              depuis votre espace. Sans abonnement, vos classes et vos élèves
              sont conservés, et vous les retrouvez dès que vous renouvelez.
            </p>
          </div>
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
        </div>
      </section>
    </div>
  )
}
