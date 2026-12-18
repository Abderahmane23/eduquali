import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import { gnf } from '../components/kit'
import { TARIFS, lignesDe, prixAnnuelParEleve } from '../lib/formules'
import { pageDe } from './contenu'
import { LiensDuSite } from './LiensDuSite'

/**
 * Les tarifs, pour chacun (18/12).
 *
 * Demande des revues : « 60 jours d'essai gratuit » se lisait comme des cours
 * gratuits, et rien ne disait combien coûte la suite. Chaque montant vient de
 * `shared/formules/formules.json`, que le serveur facture : aucun chiffre
 * n'est tapé ici. Les frais des opérateurs ne sont pas annoncés, faute de les
 * connaître.
 */
const EXEMPLES = [50, 150, 400]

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
  const part = Math.round(TARIFS.commissionVente * 100)
  const jours = TARIFS.joursEssai

  return (
    <div className="site">
      <LiensDuSite className="site-lecteurs" lienClassName="site-lecteurs__lien" />

      <header className="site-hero">
        <div className="site-grille">
          <div className="site-hero__texte">
            <p className="etiquette">Tarifs</p>
            <h1 className="affiche">Ce que coûte EduQuali, pour chacun.</h1>
            <p className="site-hero__promesse">
              {jours} jours d’essai, sans carte bancaire. Les séances en direct
              se paient toujours à la réservation, par Orange Money ou MTN MoMo.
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
              <Link to="/inscription/etablissement">{pageDe('ecoles').appel}</Link>
            </p>
          </div>
        </div>
      </section>

      <section className="site-bande site-bande--pale">
        <div className="site-grille">
          <div className="site-tete">
            <h2 className="site-titre">Élèves et familles</h2>
            <p>
              Pendant l’essai, tout est ouvert. Ensuite, trois abonnements pour 30
              jours. Une séance en direct se paie en plus, au prix fixé par le
              professeur et affiché avant de payer.
            </p>
          </div>
          <ul className="site-roles">
            {TARIFS.formules.map((formule) => (
              <li className="site-role site-abonnement" key={formule.code}>
                <div>
                  <h3>
                    {formule.nom} · {formule.prixGnf === 0 ? 'gratuit' : gnf(formule.prixGnf)}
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
          <p className="site-lien">
            <Link to="/inscription/eleve">{pageDe('eleves').appel}</Link>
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
              EduQuali garde {part}&nbsp;% du prix de chaque place et de chaque
              cours vendu. Votre part s’affiche pendant que vous saisissez le
              prix, avant la mise en vente.
            </p>
            <p>
              Vous demandez le versement de vos revenus par Orange Money ou MTN
              MoMo, depuis votre tableau de bord.
            </p>
            <p>
              <Link to="/inscription/enseignant">{pageDe('professeurs').appel}</Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
