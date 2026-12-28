import type { FactureImprimable } from '../api/server'
import { formatDate } from '../lib/format'
import { gnf } from './kit'

/**
 * Une facture d'annonce, telle qu'on l'imprime (28/12, 0121).
 *
 * L'école la garde pour sa comptabilité, l'équipe l'ouvre pour répondre à une
 * réclamation : c'est la même page. Le numéro (EQ-A-2026-00001) est posé par
 * la base au paiement ; avant, la page dit qu'elle est à régler.
 *
 * Aucune mention légale inventée : l'en-tête porte le nom et l'adresse du
 * site, rien d'autre tant que l'entreprise ne les a pas donnés.
 */
const MODES: Record<string, string> = {
  OM: 'Orange Money',
  MOMO: 'MTN MoMo',
  ESPECES: 'espèces',
  VIREMENT: 'virement',
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** « 2026-12 » → « décembre 2026 ». */
export function moisEnMots(periode: string): string {
  const [annee, mois] = periode.split('-')
  const nom = MOIS[Number(mois) - 1]
  return nom ? `${nom} ${annee}` : periode
}

/** Ce que la ligne de la facture désigne. */
export function designation(f: Pick<FactureImprimable, 'kind' | 'periode' | 'titre' | 'jours'>): string {
  return f.kind === 'ABONNEMENT'
    ? `Abonnement annonces · ${moisEnMots(f.periode)}`
    : `${f.titre ?? 'Annonce'} · ${f.jours ?? 1} jour${(f.jours ?? 1) > 1 ? 's' : ''}`
}

/** L'état de la facture, en une phrase. */
export function etatDeLaFacture(f: Pick<FactureImprimable, 'statut' | 'payeLe' | 'modePaiement'>): string {
  const mode = f.modePaiement ? MODES[f.modePaiement] ?? f.modePaiement : null
  const paye = `Payée${f.payeLe ? ` le ${formatDate(f.payeLe)}` : ''}${mode ? ` par ${mode}` : ''}`
  switch (f.statut) {
    case 'PAYEE':
      return `${paye}.`
    case 'REMBOURSEE':
      return `${paye}, puis remboursée.`
    case 'ANNULEE':
      return 'Annulée : rien n’est dû.'
    default:
      return 'À payer.'
  }
}

export function FactureDAnnonce({ facture }: { facture: FactureImprimable }) {
  const quantite = facture.kind === 'ABONNEMENT' ? 1 : Math.max(1, facture.jours ?? 1)
  const unitaire = Math.round(facture.montantGnf / quantite)
  const numerotee = facture.statut === 'PAYEE' || facture.statut === 'REMBOURSEE'
  return (
    <article className="facture" aria-labelledby="facture-titre">
      <header className="facture__tete">
        <div className="facture__emetteur">
          <img src="/favicon.svg" alt="" width={32} height={32} />
          <span>
            <strong>EduQuali</strong>
            <span className="muted small">eduquali.com</span>
          </span>
        </div>
        <div className="facture__numero">
          <h1 id="facture-titre" className="facture__titre">
            {numerotee ? 'Facture' : 'Facture à régler'}
          </h1>
          <p>{facture.numero ?? 'Le numéro est attribué au paiement'}</p>
          <p className="muted small">Émise le {formatDate(facture.creeLe)}</p>
        </div>
      </header>

      <section className="facture__client">
        <span className="muted small">Facturée à</span>
        <strong>{facture.ecole.nom}</strong>
        {facture.ecole.adresse ? <span>{facture.ecole.adresse}</span> : null}
        {facture.ecole.ville ? <span>{facture.ecole.ville}</span> : null}
        {facture.ecole.telephone ? <span>{facture.ecole.telephone}</span> : null}
      </section>

      <div className="tableau">
        <table>
          <thead>
            <tr>
              <th scope="col">Désignation</th>
              <th scope="col">Montant</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {/* Deux colonnes : quatre ne tenaient pas sur un téléphone (banc, 28/12). */}
              <td>
                {designation(facture)}
                <span className="facture__calcul">
                  {facture.kind === 'ABONNEMENT'
                    ? `1 mois × ${gnf(unitaire)}`
                    : `${quantite} jour${quantite > 1 ? 's' : ''} × ${gnf(unitaire)}`}
                </span>
              </td>
              <td>{gnf(facture.montantGnf)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">
                Total
              </th>
              <td>
                <strong>{gnf(facture.montantGnf)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="facture__etat">{etatDeLaFacture(facture)}</p>
    </article>
  )
}
