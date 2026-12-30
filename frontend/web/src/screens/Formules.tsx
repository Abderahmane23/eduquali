import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { FORMULES_EN_VENTE, lignesDe, type FormuleDuFichier } from '../lib/formules'
import {
  abonnement,
  droits,
  serveurDisponible,
  type AchatDeFormule,
  type SuiviDeFormule,
} from '../api/server'
import { numeroNational } from '../api/numero'
import { PageHead, gnf } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Field,
  Skeleton,
  TextInput,
} from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useAttente } from '../lib/attente'
import { AideAuPaiement } from '../components/AideAuPaiement'

/**
 * Les formules, et de quoi en prendre une.
 *
 * --- Pourquoi cette page existe (14/12) ---------------------------------
 *
 * Le mur de fin d'essai menait à `/profil`, où il n'y avait rien à acheter :
 * `profiles.plan` existait depuis 0034 et rien ne l'écrivait. Les soixante
 * jours d'essai finissaient sur une porte fermée sans poignée.
 *
 * Tout ce qui est écrit ici vient de `shared/formules/formules.json`, le
 * fichier que le serveur et le téléphone lisent aussi : un prix annoncé ici
 * pendant que le serveur en demande un autre serait pire que pas de prix.
 * Aucun chiffre n'est tapé dans cette page.
 *
 * --- Le geste de paiement est celui d'un cours --------------------------
 *
 * Même choix de portefeuille, même numéro payeur modifiable — « on paie
 * souvent avec le portefeuille d'un parent, d'un oncle, d'un voisin » —, même
 * téléphone qui sonne, même attente. Quelqu'un qui a déjà acheté un cours
 * sait déjà faire.
 */

type CodeVendu = 'PRO' | 'MASTER'

// Seuls les abonnements en vente (29/12) : aucun aujourd'hui.
const VENDUES = FORMULES_EN_VENTE.filter(
  (f): f is FormuleDuFichier & { code: CodeVendu } =>
    f.code === 'PRO' || f.code === 'MASTER',
)

export function Formules() {
  const navigate = useNavigate()
  const etat = useAsync(() => droits.lire(), [])

  const [choisie, setChoisie] = useState<CodeVendu>()
  const [payerPhone, setPayerPhone] = useState('')
  const [demande, setDemande] = useState<AchatDeFormule>()
  const [envoi, setEnvoi] = useState<'OM' | 'MOMO'>()
  const [erreur, setErreur] = useState<string>()

  /*
   * L'attente (lib/attente). On s'arrête dès que la formule est POSÉE sur le
   * compte, et non dès que l'achat est « payé » : entre les deux il y a
   * l'activation, et annoncer une formule qui n'est pas encore là enverrait
   * vers un cours qui se refuse.
   */
  const { etat: suivi, epuise } = useAttente<SuiviDeFormule>(
    demande?.payment === 'awaiting_confirmation' ? demande.id : undefined,
    (id) => abonnement.suivre(id),
    (frais) =>
      frais.active || frais.status === 'FAILED' || frais.status === 'CANCELLED',
  )

  const payer = async (method: 'OM' | 'MOMO') => {
    if (!choisie) return
    setEnvoi(method)
    setErreur(undefined)
    try {
      const resultat = await abonnement.acheter({
        plan: choisie,
        method,
        payerPhone:
          payerPhone.trim() === '' ? undefined : numeroNational(payerPhone),
      })
      setDemande(resultat)
      if (resultat.payment === 'redirect' && resultat.redirectUrl) {
        window.location.assign(resultat.redirectUrl)
      }
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas pu être enregistrée.',
      )
    } finally {
      setEnvoi(undefined)
    }
  }

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <PageHead title="Les abonnements" onBack />
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  const enCours = etat.data?.formule
  const essai = etat.data?.essai
  const bandeauTest =
    demande?.sandbox || suivi?.sandbox ? (
      <Banner tone="attente">
        Paiement de test : aucun argent n’est prélevé ni reçu.
      </Banner>
    ) : null

  // --- La formule est posée -------------------------------------------------
  if (suivi?.active) {
    return (
      <div className="screen screen--narrow stack stack--loose">
        <PageHead title="C’est fait" />
        {bandeauTest}
        <Banner tone="violette">
          Votre abonnement est actif
          {suivi.renouvelleLe
            ? ` jusqu’au ${formatDate(suivi.renouvelleLe)}.`
            : '.'}
        </Banner>
        <Button block onClick={() => navigate('/', { replace: true })}>
          Revenir à mes cours
        </Button>
      </div>
    )
  }

  // --- Le téléphone sonne ---------------------------------------------------
  if (demande) {
    const echec =
      suivi?.status === 'FAILED' || suivi?.status === 'CANCELLED'
    return (
      <div className="screen screen--narrow stack stack--loose">
        <PageHead title="Confirmez sur votre téléphone" />
        {bandeauTest}
        {demande.paymentError ? (
          <Banner tone="ko">{demande.paymentError}</Banner>
        ) : echec ? (
          <Banner tone="ko">
            Le paiement n’a pas abouti. Rien n’a été prélevé : vous pouvez
            réessayer.
          </Banner>
        ) : (
          <Banner tone="violette">
            Une demande de {gnf(demande.amount)} vient de partir vers votre
            portefeuille. Tapez votre code pour la valider : votre abonnement s’ouvre
            dès que le paiement est confirmé.
          </Banner>
        )}
        {/*
          Pendant l'attente, pas de « Choisir autrement » (19/12) : il
          laissait lancer un second paiement pendant que le premier sonnait
          encore. Le bouton revient quand le paiement a échoué, ou quand
          l'attente est finie sans réponse.
        */}
        {echec || demande.paymentError || epuise ? (
          <>
            {epuise && !echec ? (
              <p className="faint micro">
                Toujours pas de confirmation. Si vous avez validé, l’abonnement
                s’ouvrira dès qu’elle arrive ; sinon, recommencez.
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

  // --- Le choix ---------------------------------------------------------------
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Les abonnements" onBack />

      {etat.loading ? (
        <Skeleton height={56} count={1} />
      ) : essai?.enCours ? (
        <Banner tone="violette">
          Votre essai court encore {essai.joursRestants}{' '}
          {essai.joursRestants > 1 ? 'jours' : 'jour'}. Une séance en direct
          se règle à sa réservation ; le reste est ouvert.
          {VENDUES.length > 0 ? ' Vous pouvez prendre un abonnement dès maintenant, ou attendre.' : ''}
        </Banner>
      ) : enCours && enCours.code !== 'FREE' ? (
        <Banner tone="violette">Votre abonnement actuel : {enCours.nom}.</Banner>
      ) : null}

      {VENDUES.length === 0 ? (
        <Card>
          <div className="stack stack--tight">
            <strong>Pas d’abonnement à prendre</strong>
            <p className="muted small">
              Les cours et les séances s’achètent un par un, sans limite. Un cours gratuit s’ouvre chaque mois.
            </p>
            <Link className="btn btn--primary" to="/cours">
              Voir les cours
            </Link>
          </div>
        </Card>
      ) : null}

      <div className="stack grid-cards">
        {VENDUES.map((formule) => (
          <Card key={formule.code}>
            <div className="stack stack--tight">
              <div className="row row--between">
                <strong>{formule.nom}</strong>
                <strong>{gnf(formule.prixGnf)}</strong>
              </div>
              <p className="muted small">Pour 30 jours.</p>
              <ul className="formule__lignes">
                {lignesDe(formule).map((ligne) => (
                  <li key={ligne}>{ligne}</li>
                ))}
              </ul>
              <Button
                variant={choisie === formule.code ? 'primary' : 'ghost'}
                block
                onClick={() => setChoisie(formule.code)}
              >
                {choisie === formule.code
                  ? `${formule.nom} choisi`
                  : `Choisir ${formule.nom}`}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {choisie ? (
        <section className="stack stack--tight">
          <Field
            label="Le numéro qui paie"
            hint="Laissez vide pour payer avec le numéro de votre compte."
          >
            <TextInput
              inputMode="numeric"
              value={payerPhone}
              maxLength={12}
              placeholder="620 00 00 00"
              onChange={(e) => setPayerPhone(e.target.value)}
            />
          </Field>

          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

          {/*
            Le montant est dans le bouton. Cacher le paiement derrière un
            verbe vague coûte la confiance au moment exact où on en a besoin.
          */}
          <div className="stack stack--tight">
            <Button
              block
              occupe={envoi === 'OM'}
              disabled={envoi !== undefined}
              libelleOccupe="Envoi de la demande…"
              onClick={() => void payer('OM')}
            >
              {`Payer ${gnf(prixDe(choisie))} par Orange Money`}
            </Button>
            <Button
              variant="ghost"
              block
              occupe={envoi === 'MOMO'}
              disabled={envoi !== undefined}
              libelleOccupe="Envoi de la demande…"
              onClick={() => void payer('MOMO')}
            >
              {`Payer ${gnf(prixDe(choisie))} par MTN MoMo`}
            </Button>
          </div>
          <p className="muted small">
            Sans carte bancaire. Votre téléphone vous demandera votre code pour
            confirmer : rien n’est débité avant.
          </p>
        </section>
      ) : null}
    </div>
  )
}

function prixDe(code: CodeVendu): number {
  return VENDUES.find((f) => f.code === code)?.prixGnf ?? 0
}
