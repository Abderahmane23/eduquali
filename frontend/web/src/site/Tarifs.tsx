import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { SegmentedToggle, gnf } from '../components/kit'
import { Icon } from '../components/ui'
import {
  POURCENT_COMMISSION,
  TARIFS,
  lignesDe,
  prixAnnuelParEleve,
  servicesDeLaFormule,
  FORMULES_ECOLE,
  FORMULES_EN_VENTE,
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
/** La durée d'un abonnement d'élève, celle que le serveur compte. */
const JOURS_D_ABONNEMENT = 30

const jours = TARIFS.joursEssai
const formuleGratuite = TARIFS.formules.find((f) => f.code === 'FREE')
const gratuit = formuleGratuite?.nom
/** « 1 cours gratuit par mois » : ce que le gratuit lit sans payer (29/12). */
const coursDuGratuit = formuleGratuite ? lignesDe(formuleGratuite)[0] : null

/** Le prix du moins cher des abonnements en vente ; aucun depuis le 29/12. */
const premierPrix = FORMULES_EN_VENTE.length > 0 ? Math.min(...FORMULES_EN_VENTE.map((f) => f.prixGnf)) : null

/**
 * Les tarifs en deux phrases, au bas d'une page de lecteur (19/12).
 *
 * Écrites ici et non dans `contenu.ts` : ce sont des montants, et seule cette
 * page a le droit d'en afficher — calculés, jamais tapés. Rien pour les
 * professeurs : leur page dit déjà la commission, dans « Vos revenus ».
 */
export function resumeDesTarifs(cle: PageDuSite['cle']): string | null {
  if (cle === 'ecoles' || cle === 'cabinets') {
    // Trois abonnements depuis le 29/12 : le moins cher dit « dès ».
    return typographie(
      `Après ${jours} jours gratuits : dès ${gnf(FORMULES_ECOLE[0].prixParEleveGnf)} par `
        + `apprenant et par mois, selon l’abonnement (${FORMULES_ECOLE.map((f) => f.nom).join(', ')}). `
        + 'Rien n’est prélevé automatiquement.',
    )
  }
  if (cle === 'eleves' || cle === 'parents') {
    // Deux phrases (19/12) : « un paragraphe ne dépasse pas deux phrases ».
    return typographie(
      premierPrix !== null
        ? `${jours} jours d’essai, puis le compte ${gratuit} ou un abonnement dès `
          + `${gnf(premierPrix)} / ${JOURS_D_ABONNEMENT} jours. Chaque séance en `
          + 'direct se paie à la réservation, au prix fixé par le professeur, sauf si votre école l’inclut.'
        : `${jours} jours d’essai, puis le compte ${gratuit}. Les cours et les séances `
          + 'se paient un par un, au prix fixé par le professeur, sans limite.',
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

type Periode = 'mois' | 'annee'

/**
 * Le tableau des prix (19/12, revu le même jour).
 *
 * Demandes du propriétaire : l'élève d'abord, l'établissement à droite ;
 * « Gratuit » dit en grand pour l'élève et le professeur ; une bascule
 * Mois / Année ; et rien d'autre sur la page. Seul l'établissement paie un
 * prix fixe : la bascule ne change que sa carte.
 *
 * Aucune carte n'est dite « la plus choisie » : ce serait un chiffre inventé.
 */
function cartesDePrix(periode: Periode): CarteDePrix[] {
  return [
    {
      cle: 'eleves',
      nom: 'Élèves',
      pour: 'Élèves et étudiants',
      montant: gratuit ?? 'Gratuit',
      unite: 'pour créer votre compte',
      sous: `${jours} jours d’essai, sans carte bancaire`,
      lignes: [
        ...(coursDuGratuit ? [`Ensuite, ${coursDuGratuit}`] : []),
        // Un abonnement ne s'annonce que s'il est en vente (29/12).
        ...(premierPrix !== null
          ? [`${FORMULES_EN_VENTE.map((f) => f.nom).join(' ou ')} dès ${gnf(premierPrix)} / ${JOURS_D_ABONNEMENT} jours`]
          : ['Les autres cours, au prix fixé par le professeur']),
        'Séances en direct : payées à la réservation, ou incluses par votre école',
      ],
      appel: pageDe('eleves').appel,
      vers: pageDe('eleves').inscription,
    },
    {
      cle: 'professeurs',
      nom: 'Professeurs',
      pour: 'Professeurs et répétiteurs',
      montant: gratuit ?? 'Gratuit',
      unite: 'pour vous inscrire et publier',
      sous: `EduQuali prélève ${POURCENT_COMMISSION} du prix de chaque vente`,
      lignes: [
        'Vous fixez le prix de vos séances et de vos cours',
        'Versement par Orange Money ou MTN MoMo',
        // Le Studio IA, en option (28/12, lot 2) : le prix vient du fichier.
        `Studio IA en option : ${gnf(TARIFS.studio.prixGnf)} / mois`,
      ],
      appel: pageDe('professeurs').appel,
      vers: pageDe('professeurs').inscription,
    },
    {
      cle: 'ecoles',
      nom: 'Établissements et cabinets',
      pour: 'Écoles, centres et cabinets de formation',
      // Trois abonnements depuis le 29/12 (0126) : le moins cher, avec « dès ».
      montant: `dès ${gnf(
        periode === 'mois' ? FORMULES_ECOLE[0].prixParEleveGnf : prixAnnuelParEleve(FORMULES_ECOLE[0].prixParEleveGnf),
      )}`,
      unite: periode === 'mois' ? 'par apprenant / mois' : 'par apprenant / an',
      lignes: [
        `${jours} jours gratuits, sans carte bancaire`,
        `Trois abonnements : ${FORMULES_ECOLE.map((f) => f.nom).join(', ')}`,
        'Classes, présence, séances en direct et assistant IA',
        'Rien n’est prélevé automatiquement',
      ],
      appel: pageDe('ecoles').appel,
      vers: pageDe('ecoles').inscription,
    },
  ]
}

export function Tarifs() {
  const [periode, setPeriode] = useState<Periode>('mois')

  useEffect(() => {
    const avant = document.title
    document.title = 'EduQuali — Tarifs'
    return () => {
      document.title = avant
    }
  }, [])

  const remise = Math.round(TARIFS.ecole.periodes.annee.remise * 100)

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />

      <section className="site-prix">
        <div className="site-grille">
          <header className="site-prix__tete">
            <p className="etiquette">Tarifs</p>
            <h1 className="site-prix__titre">Un compte gratuit pour chacun. Un abonnement pour les établissements.</h1>
            <SegmentedToggle
              label="Période de l’abonnement des établissements"
              labels={['Mois', `Année · −${remise} %`]}
              selected={periode === 'mois' ? 0 : 1}
              onSelect={(i) => setPeriode(i === 0 ? 'mois' : 'annee')}
            />
          </header>
          <ul className="site-prix__cartes">
            {cartesDePrix(periode).map((carte) => (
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
                {/* Un seul aplat (30/12) : les établissements, mis en avant ; les deux autres en contour. */}
                <Link className={`btn ${carte.cle === 'ecoles' ? 'btn--primary' : 'btn--ghost'} site-prix__bouton`} to={carte.vers}>
                  {carte.appel}
                </Link>
              </li>
            ))}
          </ul>

          {/* Les trois abonnements des établissements (29/12, 0126). */}
          <section className="site-prix__ecoles" aria-labelledby="abonnements-ecoles">
            <h2 id="abonnements-ecoles" className="site-prix__soustitre">
              Les abonnements des établissements et cabinets
            </h2>
            <ul className="site-prix__cartes">
              {FORMULES_ECOLE.map((f) => (
                <li className="site-prix__carte" key={f.code}>
                  <div className="site-prix__entete">
                    <h3 className="site-prix__nom">{f.nom}</h3>
                    <p className="site-prix__pour">{`Facturé pour ${f.minimumEleves} apprenants au moins, jusqu’à ${f.maximumEleves}`}</p>
                  </div>
                  <p className="site-prix__montant">
                    <strong>
                      {gnf(periode === 'mois' ? f.prixParEleveGnf : prixAnnuelParEleve(f.prixParEleveGnf))}
                    </strong>
                    <span>{periode === 'mois' ? 'par apprenant / mois' : 'par apprenant / an'}</span>
                  </p>
                  {f.plafondGnf ? (
                    <p className="site-prix__sous">{`Jamais plus de ${gnf(f.plafondGnf)} par mois`}</p>
                  ) : null}
                  <ul className="site-prix__lignes">
                    {[
                      `${f.professeurs} professeurs`,
                      `${f.assistantParJour} questions à l’assistant par apprenant et par jour`,
                      `${f.seancesParMois} séances en direct comprises par apprenant et par mois`,
                      ...(f.studioCreations > 0 ? [`Studio IA commun : ${f.studioCreations} créations par mois`] : []),
                      ...servicesDeLaFormule(f),
                    ].map((ligne) => (
                      <li key={ligne}>
                        <Icon name="check" size={16} />
                        <span>{ligne}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </section>
    </div>
  )
}
