import { useState } from 'react'
import { revenus, serveurDisponible, type Retrait } from '../api/server'
import {
  Money,
  PageHead,
  StatStrip,
  Tile,
  gnf,
  gnfCourt,
} from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { COMMISSION_VENTE, formatDate } from '../lib/format'
import { AllerA } from '../components/ActionVide'
import { MotDeChouette } from '../components/Chouette'
import { BasculeMontant } from '../components/Kpi'
import { BandeauDossier } from '../components/BandeauDossier'
import { MONTANT_MASQUE, useMontantVisible } from '../lib/montant'

/** Un versement reste « la nouvelle du jour » trois jours. */
const TROIS_JOURS = 3 * 24 * 60 * 60_000

/**
 * Les revenus, et comment se faire payer.
 *
 * --- Ce que cette page remplace -----------------------------------------
 *
 * Rien, sur aucun des deux clients. Il n'existait ni route ni écran : un
 * professeur travaillait et ne pouvait pas savoir ce qu'il avait gagné, ni
 * demander à être payé. C'est la page qui décide s'il revient.
 *
 * --- Pourquoi un calcul et non un solde --------------------------------
 *
 * Trois sources alimentent ce qu'il gagne, et aucune n'a la même forme : les
 * places vendues sur ses séances, les achats de ses cours vidéo, les
 * échéances réglées de ses contrats. Un solde stocké devrait être mis à jour
 * par chacun des trois chemins, et le jour où l'un oublie, c'est le solde
 * qu'on croit plutôt que les mouvements.
 *
 * --- Pourquoi une demande et non un virement ---------------------------
 *
 * Le paiement sortant est manuel au lancement : un opérateur regarde, vérifie
 * puis envoie par Orange Money. Automatiser la sortie avant d'avoir vu passer
 * dix virements reviendrait à confier à du code non éprouvé la seule
 * opération qu'on ne peut pas annuler. L'écran le dit — « sous deux jours
 * ouvrés » plutôt qu'un silence.
 */
export function Revenue() {
  const etat = useAsync(() => revenus.lire(), [])
  const [montant, setMontant] = useState('')
  const [canal, setCanal] = useState<'ORANGE' | 'MTN' | 'CASH'>('ORANGE')
  const [last4, setLast4] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [demande, setDemande] = useState<Retrait>()
  const [montantVisible, basculerMontant] = useMontantVisible()

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Mes revenus</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  if (etat.loading) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  if (etat.error || !etat.data) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Mes revenus</h1>
        <Banner tone="ko">
          {etat.error ?? 'Vos revenus n’ont pas pu être lus. Réessayez dans un instant.'}
        </Banner>
      </div>
    )
  }

  const argent = etat.data
  const enAttente = argent.payouts.find(
    (r) => r.status === 'REQUESTED' || r.status === 'APPROVED',
  )
  // Juste après l'envoi, la relecture peut ne pas encore porter la demande.
  const enCours =
    enAttente
    ?? (demande && !argent.payouts.some((r) => r.id === demande.id)
      ? demande
      : undefined)

  /*
   * Une seule chouette sur la page (21/12), dans cet ordre : l'argent versé
   * ces trois derniers jours, puis la demande en cours, puis l'écart avant
   * le seuil. Quand le versement parle, la section « Demander un retrait »
   * garde son texte sans chouette.
   */
  const verse = argent.payouts
    .flatMap((r) =>
      r.status === 'PAID' && r.settledAt
        ? [{ amount: r.amount, method: r.method, le: r.settledAt }]
        : [],
    )
    // Pas de borne basse : un versement réglé est un fait passé, même sur un
    // appareil dont l'horloge retarde.
    .filter((r) => Date.now() - Date.parse(r.le) < TROIS_JOURS)
    .sort((a, b) => Date.parse(b.le) - Date.parse(a.le))[0]

  const demander = async (event: React.FormEvent) => {
    event.preventDefault()
    const somme = Number(montant.replace(/\s/g, ''))
    if (!Number.isFinite(somme) || somme <= 0) {
      setErreur('Indiquez un montant.')
      return
    }

    setEnvoi(true)
    setErreur(undefined)
    try {
      const creee = await revenus.demander({
        amount: Math.round(somme),
        method: canal,
        last4: last4.length === 4 ? last4 : undefined,
      })
      setDemande(creee)
      setMontant('')
      // Le solde disponible a changé : on relit plutôt que de le recalculer
      // ici. Deux façons de calculer la même somme finissent par diverger.
      etat.reload()
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas abouti. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <>
      {/*
        Une flèche de retour, depuis le 28/10.

        Tant que « Revenus » était un onglet, on en sortait par un autre
        onglet. La page s'atteint maintenant depuis le profil et depuis le
        tableau de bord : sans retour, on y entre et on cherche comment
        revenir à l'écran d'où l'on vient.
      */}
    <div className="screen stack stack--loose">
      <PageHead
        onBack
        title="Mes revenus"
        stats={[
          { value: argent.seats, label: 'places vendues' },
          { value: argent.purchases, label: 'cours achetés' },
          { value: gnfCourt(argent.paidOut), label: 'déjà versé' },
        ]}
      />

      {/* L'identité avant le premier retrait (28/12) : dit avant le clic. */}
      <BandeauDossier pour="retrait" />

      {verse ? (
        <MotDeChouette pose="bravo">
          {gnf(verse.amount)} versés{' '}
          {verse.method === 'CASH' ? 'en espèces' : `par ${CANAUX[verse.method]}`}{' '}
          le {formatDate(verse.le)}.
        </MotDeChouette>
      ) : null}

      {/*
        --- Ce que la colonne de droite change ---------------------------

        Le montant disponible et le formulaire de retrait restent visibles
        pendant qu'on parcourt l'historique. C'est la raison d'etre d'une
        colonne qui suit le defilement : sans elle, il faut remonter en haut
        pour agir sur ce qu'on vient de lire.

        Sur un telephone, l'ordre du DOM s'applique — le montant d'abord,
        parce que c'est la seule chose qu'on vient verifier.
      */}
      <div className="pagegrid">
        <aside className="pagegrid__aside">
      <Card>
        <div className="stack stack--tight">
          <span className="section-title" style={{ marginBottom: 0 }}>
            Disponible au retrait
          </span>
          {montantVisible ? (
            <Money amount={argent.available} />
          ) : (
            <span className="money">
              {MONTANT_MASQUE}
              <span className="money__unit">GNF</span>
            </span>
          )}
          <BasculeMontant visible={montantVisible} onBasculer={basculerMontant} />
          {argent.pending > 0 ? (
            <span className="muted small">
              {gnf(argent.pending)} sont déjà engagés dans une demande en
              cours : ils ne sont plus disponibles, et c’est voulu — sans cela,
              la même somme se demanderait deux fois.
            </span>
          ) : argent.available < argent.minimum ? (
            <span className="muted small">
              Le retrait minimum est de {gnf(argent.minimum)}. En dessous, les
              frais de transfert dépasseraient le montant.
            </span>
          ) : (
            <span className="muted small">
              Versé par Orange Money ou MTN sous deux jours ouvrés, après
              vérification.
            </span>
          )}
        </div>
      </Card>

        </aside>

        <div className="pagegrid__main">
      <section className="stack">
        <h2 className="section-title">D’où vient cet argent</h2>
        <StatStrip
          plain
          stats={[
            { value: gnfCourt(argent.earned.live), label: 'cours en direct' },
            { value: gnfCourt(argent.earned.videos), label: 'cours vidéo' },
            { value: gnfCourt(argent.earned.contracts), label: 'contrats' },
          ]}
        />
        <p className="faint micro">
          Votre part : {Math.round((1 - COMMISSION_VENTE) * 100)} % du prix, figée à l’achat.
        </p>
      </section>

      {/* La demande. Masquée quand il y en a déjà une : la base refuse la
          seconde, et montrer un formulaire qui va échouer vaut moins que
          d'expliquer pourquoi il n'y en a pas. */}
      <section className="stack">
        <h2 className="section-title">Demander un retrait</h2>

        {enCours ? (
          verse ? (
            <Banner>
              Une demande de {gnf(enCours.amount)} est en cours depuis le{' '}
              {formatDate(enCours.requestedAt)}. Elle doit être réglée avant la
              suivante.
            </Banner>
          ) : (
            // La phrase du bandeau, sans promesse de message : le serveur
            // n'en envoie aucun quand un retrait est réglé.
            <MotDeChouette pose="chrono">
              Votre demande de {gnf(enCours.amount)} est en cours depuis le{' '}
              {formatDate(enCours.requestedAt)}. Elle doit être réglée avant la
              suivante.
            </MotDeChouette>
          )
        ) : argent.available < argent.minimum ? (
          verse ? (
            <EmptyState
              icon="wallet"
              title="Pas encore assez"
              description="Vos revenus montent à chaque place vendue et à chaque cours acheté."
              action={<AllerA vers="/direct/nouveau">Programmer une séance</AllerA>}
            />
          ) : (
            <MotDeChouette
              pose="lit"
              action={<AllerA vers="/direct/nouveau">Programmer une séance</AllerA>}
            >
              Plus que {gnf(argent.minimum - argent.available)} pour pouvoir
              demander un retrait. Chaque place vendue vous en rapproche.
            </MotDeChouette>
          )
        ) : (
          <form className="card stack form-col" onSubmit={demander}>
            <Field
              label="Montant"
              hint={`Entre ${gnf(argent.minimum)} et ${gnf(argent.available)}`}
            >
              <TextInput
                inputMode="numeric"
                value={montant}
                onChange={(e) =>
                  setMontant(e.target.value.replace(/[^0-9\s]/g, ''))
                }
                placeholder={String(argent.available)}
              />
            </Field>

            <Field label="Par quel canal">
              <Select
                value={canal}
                onChange={(e) =>
                  setCanal(e.target.value as 'ORANGE' | 'MTN' | 'CASH')
                }
              >
                <option value="ORANGE">Orange Money</option>
                <option value="MTN">MTN MoMo</option>
                <option value="CASH">En espèces, au bureau</option>
              </Select>
            </Field>

            {canal !== 'CASH' ? (
              <Field
                label="Les 4 derniers chiffres de votre numéro"
                hint="Pour que vous reconnaissiez le vôtre. Nous n’enregistrons jamais le numéro complet."
              >
                <TextInput
                  inputMode="numeric"
                  maxLength={4}
                  value={last4}
                  onChange={(e) =>
                    setLast4(e.target.value.replace(/[^0-9]/g, ''))
                  }
                  placeholder="0101"
                />
              </Field>
            ) : null}

            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

            <Button type="submit" block occupe={envoi}
        libelleOccupe="Envoi…">
              Demander le retrait
            </Button>
          </form>
        )}
      </section>

      {argent.payouts.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Mes demandes</h2>
          {argent.payouts.map((retrait) => (
            <LigneRetrait key={retrait.id} retrait={retrait} />
          ))}
        </section>
      ) : null}
        </div>
      </div>
    </div>
    </>
  )
}

const ETATS: Record<
  Retrait['status'],
  { texte: string; ton?: 'ok' | 'attente' | 'ko' }
> = {
  REQUESTED: { texte: 'en attente' },
  APPROVED: { texte: 'validée, virement en route' },
  PAID: { texte: 'versée', ton: 'ok' },
  REJECTED: { texte: 'refusée', ton: 'ko' },
}

const CANAUX: Record<Retrait['method'], string> = {
  ORANGE: 'Orange Money',
  MTN: 'MTN MoMo',
  CASH: 'Espèces',
}

function LigneRetrait({ retrait }: { retrait: Retrait }) {
  const etat = ETATS[retrait.status]
  return (
    <div className="rowitem">
      <Tile
        icon="wallet"
        tone={
          retrait.status === 'PAID'
            ? 'ok'
            : retrait.status === 'REJECTED'
              ? 'ko'
              : 'neutre'
        }
      />
      <span className="rowitem__body">
        <span className="rowitem__title">{gnf(retrait.amount)}</span>
        <span className="rowitem__sub">
          {CANAUX[retrait.method]} · demandé le{' '}
          {formatDate(retrait.requestedAt)}
          {/* Un refus sans motif se relit comme une panne. */}
          {retrait.note ? ` — ${retrait.note}` : ''}
        </span>
      </span>
      <span className="rowitem__end">
        <Chip tone={etat.ton}>{etat.texte}</Chip>
      </span>
    </div>
  )
}
