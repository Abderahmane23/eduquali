import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import formules from '../../../../shared/formules/formules.json'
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

interface FormuleDuFichier {
  code: string
  nom: string
  prixGnf: number
  quotas: Record<string, { max: number | null; periode: string }>
  questionsEnDirect: boolean
  exercicesCorriges: boolean
}

const VENDUES = (formules as { formules: FormuleDuFichier[] }).formules.filter(
  (f): f is FormuleDuFichier & { code: CodeVendu } =>
    f.code === 'PRO' || f.code === 'MASTER',
)

const PERIODE: Record<string, string> = {
  jour: 'par jour',
  quinzaine: 'par quinzaine',
  mois: 'par mois',
}

/** Ce qu'une formule ouvre, lu dans le fichier et mis en mots. */
function lignesDe(formule: FormuleDuFichier): string[] {
  const dire = (
    quota: { max: number | null; periode: string },
    un: string,
    plusieurs: string,
    sansLimite: string,
  ) =>
    quota.max === null
      ? sansLimite
      : `${quota.max} ${quota.max > 1 ? plusieurs : un} ${PERIODE[quota.periode] ?? ''}`.trim()

  const lignes = [
    dire(
      formule.quotas.cours!,
      'cours enregistré',
      'cours enregistrés',
      'Cours enregistrés sans limite',
    ),
    dire(
      formule.quotas.direct!,
      'cours en direct',
      'cours en direct',
      'Cours en direct sans limite',
    ),
    dire(
      formule.quotas.assistant!,
      'question à l’assistant',
      'questions à l’assistant',
      'Assistant sans limite',
    ),
  ]
  if (formule.questionsEnDirect) lignes.push('Questions pendant les directs')
  if (formule.exercicesCorriges) lignes.push('Exercices corrigés par le professeur')
  return lignes
}

export function Formules() {
  const navigate = useNavigate()
  const etat = useAsync(() => droits.lire(), [])

  const [choisie, setChoisie] = useState<CodeVendu>()
  const [payerPhone, setPayerPhone] = useState('')
  const [demande, setDemande] = useState<AchatDeFormule>()
  const [suivi, setSuivi] = useState<SuiviDeFormule>()
  const [envoi, setEnvoi] = useState<'OM' | 'MOMO'>()
  const [erreur, setErreur] = useState<string>()

  /*
   * L'attente : une question toutes les cinq secondes, trente fois.
   *
   * Le même rythme que l'achat d'un cours. On s'arrête dès que la formule
   * est POSÉE sur le compte, et non dès que l'achat est « payé » : entre les
   * deux il y a l'activation, et annoncer une formule qui n'est pas encore
   * là enverrait vers un cours qui se refuse.
   */
  useEffect(() => {
    if (!demande || demande.payment !== 'awaiting_confirmation') return
    let tours = 0
    let vivant = true

    const minuterie = window.setInterval(async () => {
      tours += 1
      if (!vivant || tours > 30) {
        window.clearInterval(minuterie)
        return
      }
      try {
        const frais = await abonnement.suivre(demande.id)
        if (!vivant) return
        setSuivi(frais)
        if (frais.active || frais.status === 'FAILED' || frais.status === 'CANCELLED') {
          window.clearInterval(minuterie)
        }
      } catch {
        // Une question qui se perd n'arrête pas l'attente : la suivante part
        // dans cinq secondes.
      }
    }, 5000)

    return () => {
      vivant = false
      window.clearInterval(minuterie)
    }
  }, [demande])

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
        <Button
          variant="ghost"
          block
          onClick={() => {
            setDemande(undefined)
            setSuivi(undefined)
          }}
        >
          {echec || demande.paymentError ? 'Réessayer' : 'Choisir autrement'}
        </Button>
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
          se règle à sa réservation ; le reste est ouvert. Vous pouvez prendre
          un abonnement dès maintenant, ou attendre.
        </Banner>
      ) : enCours && enCours.code !== 'FREE' ? (
        <Banner tone="violette">Votre abonnement actuel : {enCours.nom}.</Banner>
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
          <div className="row">
            <Button
              occupe={envoi === 'OM'}
              disabled={envoi !== undefined}
              libelleOccupe="Envoi…"
              onClick={() => void payer('OM')}
            >
              {`Payer ${gnf(prixDe(choisie))} par Orange Money`}
            </Button>
            <Button
              variant="ghost"
              occupe={envoi === 'MOMO'}
              disabled={envoi !== undefined}
              libelleOccupe="Envoi…"
              onClick={() => void payer('MOMO')}
            >
              {`Payer ${gnf(prixDe(choisie))} par MTN MoMo`}
            </Button>
          </div>
          <p className="muted small">
            Sans carte bancaire. Votre téléphone vous demandera votre code pour
            confirmer.
          </p>
        </section>
      ) : null}
    </div>
  )
}

function prixDe(code: CodeVendu): number {
  return VENDUES.find((f) => f.code === code)?.prixGnf ?? 0
}
