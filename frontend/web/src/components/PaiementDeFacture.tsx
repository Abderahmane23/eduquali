import { useState } from 'react'
import { Link } from 'react-router-dom'

import { annonces, type FactureImprimable, type LancementDePaiement } from '../api/server'
import { numeroNational } from '../api/numero'
import { useAttente } from '../lib/attente'
import { AideAuPaiement } from './AideAuPaiement'
import { gnf } from './kit'
import { Banner, Button, Field, TextInput } from './ui'

/**
 * Payer une facture d'annonce par Orange Money ou MTN MoMo (28/12, 0121).
 *
 * Le même geste que pour une formule : le montant dans le bouton, le
 * téléphone qui sonne, une question toutes les cinq secondes jusqu'à la
 * réponse. Le serveur relance la même demande si elle attend déjà : appuyer
 * deux fois ne fait pas deux paiements.
 */
export function PaiementDeFacture({
  factureId,
  montantGnf,
  onPayee,
}: {
  factureId: string
  montantGnf: number
  /** Après le paiement reçu : recharger la page qui l'a ouvert. */
  onPayee?: () => void
}) {
  const [payerPhone, setPayerPhone] = useState('')
  const [demande, setDemande] = useState<LancementDePaiement>()
  const [tentative, setTentative] = useState(0)
  const [envoi, setEnvoi] = useState<'OM' | 'MOMO'>()
  const [erreur, setErreur] = useState<string>()

  // La clé change à chaque tentative : une attente finie ne bloque pas la suivante.
  const { etat: suivi, epuise } = useAttente<FactureImprimable>(
    demande?.payment === 'awaiting_confirmation' ? `${factureId}|${tentative}` : undefined,
    (cle) => annonces.facture(cle.split('|')[0]!),
    (f) => {
      const fini = f.statut !== 'A_PAYER' || f.paiementEtat === 'ECHEC'
      if (f.statut === 'PAYEE') onPayee?.()
      return fini
    },
  )

  const payer = async (method: 'OM' | 'MOMO') => {
    setEnvoi(method)
    setErreur(undefined)
    try {
      const resultat = await annonces.payer(factureId, {
        method,
        payerPhone: payerPhone.trim() === '' ? undefined : numeroNational(payerPhone),
      })
      setTentative((n) => n + 1)
      setDemande(resultat)
      if (resultat.payment === 'redirect' && resultat.redirectUrl) {
        window.location.assign(resultat.redirectUrl)
      }
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le paiement n’a pas pu être lancé.')
    } finally {
      setEnvoi(undefined)
    }
  }

  const bandeauTest =
    demande?.sandbox || suivi?.sandbox ? (
      <Banner tone="attente">Paiement de test : aucun argent n’est prélevé ni reçu.</Banner>
    ) : null

  if (suivi?.statut === 'PAYEE') {
    return (
      <div className="stack">
        {bandeauTest}
        <Banner tone="violette">
          Paiement reçu. {suivi.numero ? `Votre facture ${suivi.numero} est prête.` : ''}
        </Banner>
        <Link className="btn btn--ghost" to={`/mises-en-avant/factures/${factureId}`}>
          Voir la facture
        </Link>
      </div>
    )
  }

  if (demande && demande.payment !== 'none') {
    const echec = suivi?.paiementEtat === 'ECHEC'
    return (
      <div className="stack">
        {bandeauTest}
        {echec ? (
          <Banner tone="ko">Le paiement n’a pas abouti. Rien n’a été prélevé : vous pouvez réessayer.</Banner>
        ) : (
          <Banner tone="violette">
            Une demande de {gnf(montantGnf)} vient de partir vers votre portefeuille. Tapez votre code pour la
            valider.
          </Banner>
        )}
        {echec || epuise ? (
          <>
            {epuise && !echec ? (
              <p className="faint micro">
                Toujours pas de confirmation. Si vous avez validé, la facture se met à jour dès qu’elle arrive ;
                sinon, recommencez.
              </p>
            ) : null}
            <Button variant="ghost" block onClick={() => setDemande(undefined)}>
              Réessayer
            </Button>
          </>
        ) : null}
        <AideAuPaiement />
      </div>
    )
  }

  return (
    <div className="stack stack--tight">
      <Field label="Le numéro qui paie" hint="Laissez vide pour payer avec le numéro de votre compte.">
        <TextInput
          inputMode="numeric"
          value={payerPhone}
          maxLength={12}
          placeholder="620 00 00 00"
          onChange={(e) => setPayerPhone(e.target.value)}
        />
      </Field>
      {erreur || demande?.paymentError ? <Banner tone="ko">{erreur ?? demande?.paymentError}</Banner> : null}
      {/* Pleine largeur, l'un sous l'autre (30/12) : pendant l'envoi, le
          bouton ne rétrécit plus et son voisin ne saute plus. */}
      <div className="stack stack--tight">
        <Button
          block
          occupe={envoi === 'OM'}
          disabled={envoi !== undefined}
          libelleOccupe="Envoi de la demande…"
          onClick={() => void payer('OM')}
        >
          {`Payer ${gnf(montantGnf)} par Orange Money`}
        </Button>
        <Button
          variant="ghost"
          block
          occupe={envoi === 'MOMO'}
          disabled={envoi !== undefined}
          libelleOccupe="Envoi de la demande…"
          onClick={() => void payer('MOMO')}
        >
          {`Payer ${gnf(montantGnf)} par MTN MoMo`}
        </Button>
      </div>
      <p className="muted small">
        Sans carte bancaire. Votre téléphone vous demandera votre code pour confirmer : rien n’est débité avant.
      </p>
    </div>
  )
}
