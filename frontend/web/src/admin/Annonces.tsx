import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { panneau, type AnnonceAValider, type PageDesAnnonces } from '../api/server'
import { FactureDAnnonce, designation, etatDeLaFacture } from '../components/FactureDAnnonce'
import { PageHead, RowItem, SegmentedToggle, Statut, gnf } from '../components/kit'
import { Banner, Button, Card, Chip, Dialogue, Field, Select, Skeleton } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Les annonces, côté équipe (28/12, 0121).
 *
 * Demande du propriétaire : « une page dédiée dans le panneau pour gérer
 * cela : valider, encaisser, générer la facture, les réclamations ».
 *
 *   * À valider — les annonces pour toute la communauté, avec leur image ou
 *     leur vidéo. Validée et payée, une annonce paraît ; refusée, l'école lit
 *     le motif, et sa facture à payer est annulée.
 *   * Paiements — chaque facture ; sa fiche l'imprime, l'encaisse à la main
 *     (espèces, virement, Orange Money reçu hors du site), l'annule ou la
 *     rembourse.
 *   * Réclamations — le message de l'école, et la réponse qu'elle lira.
 */
const STATUTS: Record<string, { mot: string; ton: 'ok' | 'ko' | 'attente' }> = {
  A_PAYER: { mot: 'À payer', ton: 'attente' },
  PAYEE: { mot: 'Payée', ton: 'ok' },
  ANNULEE: { mot: 'Annulée', ton: 'ko' },
  REMBOURSEE: { mot: 'Remboursée', ton: 'ko' },
}

export function Annonces() {
  const page = useAsync(() => panneau.annonces(), [])
  const [onglet, setOnglet] = useState(0)
  const [message, setMessage] = useState<string>()
  const compte = page.data?.compte
  const labels = [
    `À valider${compte?.aValider ? ` (${compte.aValider})` : ''}`,
    `Paiements${compte?.aPayer ? ` (${compte.aPayer} à payer)` : ''}`,
    `Réclamations${compte?.reclamations ? ` (${compte.reclamations})` : ''}`,
  ]
  const apres = (phrase: string) => {
    setMessage(phrase)
    page.reload()
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Annonces" />
      <SegmentedToggle label="Quelle file" labels={labels} selected={onglet} onSelect={setOnglet} />
      {message ? <Banner tone="violette">{message}</Banner> : null}
      {page.error ? <Banner tone="ko">{page.error}</Banner> : null}
      {page.loading && !page.data ? <Skeleton height={96} count={3} /> : null}
      {page.data ? (
        onglet === 0 ? (
          <AValider annonces={page.data.aValider} apres={apres} />
        ) : onglet === 1 ? (
          <Paiements factures={page.data.factures} />
        ) : (
          <Reclamations reclamations={page.data.reclamations} apres={apres} />
        )
      ) : null}
    </div>
  )
}

function AValider({ annonces, apres }: { annonces: AnnonceAValider[]; apres: (phrase: string) => void }) {
  if (annonces.length === 0) return <p className="muted">Aucune annonce n’attend de validation.</p>
  return (
    <div className="stack">
      {annonces.map((a) => (
        <CarteAValider key={a.id} annonce={a} apres={apres} />
      ))}
    </div>
  )
}

function CarteAValider({ annonce, apres }: { annonce: AnnonceAValider; apres: (phrase: string) => void }) {
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState<'VALIDER' | 'REFUSER'>()
  const [erreur, setErreur] = useState<string>()

  const decider = async (decision: 'VALIDER' | 'REFUSER') => {
    setOccupe(decision)
    setErreur(undefined)
    try {
      const r = await panneau.deciderAnnonce(annonce.id, { decision, motif: decision === 'REFUSER' ? motif.trim() : undefined })
      setRefus(false)
      apres(
        r.etat === 'EN_LIGNE'
          ? `« ${annonce.titre} » est en ligne.`
          : r.etat === 'VALIDEE'
            ? `« ${annonce.titre} » est validée : elle paraît dès que sa facture est payée.`
            : r.aRembourser
              ? `« ${annonce.titre} » est refusée. Sa facture était payée : remboursez-la depuis « Paiements ».`
              : `« ${annonce.titre} » est refusée ; l’école lit votre motif.`,
      )
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La décision n’a pas abouti.')
    } finally {
      setOccupe(undefined)
    }
  }

  const f = annonce.facture
  return (
    <Card>
      <div className="stack stack--tight">
        {annonce.media ? (
          annonce.media.type === 'video' ? (
            <video className="annonce-media" src={annonce.media.url} controls preload="metadata" />
          ) : (
            <img className="annonce-media" src={annonce.media.url} alt="" />
          )
        ) : null}
        <div className="row row--between">
          <strong>{annonce.titre}</strong>
          {f === null ? (
            <Chip tone="violette">Abonnement</Chip>
          ) : (
            <Chip tone={f.statut === 'PAYEE' ? 'ok' : 'attente'}>
              {f.statut === 'PAYEE' ? 'Payée' : 'À payer'} · {gnf(f.montantGnf)}
            </Chip>
          )}
        </div>
        {annonce.message ? <p>{annonce.message}</p> : null}
        <p className="muted small">
          {annonce.ecole}
          {annonce.ville ? ` · ${annonce.ville}` : ''}
          {annonce.jours ? ` · ${annonce.jours} jour${annonce.jours > 1 ? 's' : ''}` : ''} · demandée le{' '}
          {formatDate(annonce.demandeeLe)}
        </p>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <div className="gestes">
          <Button occupe={occupe === 'VALIDER'} disabled={occupe !== undefined} libelleOccupe="…" onClick={() => void decider('VALIDER')}>
            Valider
          </Button>
          <Button variant="ghost" disabled={occupe !== undefined} onClick={() => setRefus(true)}>
            Refuser
          </Button>
        </div>
      </div>
      {refus ? (
        <Dialogue titre="Refuser cette annonce ?" onFermer={() => setRefus(false)}>
          <div className="stack">
            <Field label="Pourquoi" hint="L’école le lira. Dix caractères au moins.">
              <textarea className="field__input" rows={4} maxLength={600} value={motif} onChange={(e) => setMotif(e.target.value)} />
            </Field>
            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
            <Button
              block
              disabled={motif.trim().length < 10}
              occupe={occupe === 'REFUSER'}
              libelleOccupe="…"
              onClick={() => void decider('REFUSER')}
            >
              Refuser l’annonce
            </Button>
          </div>
        </Dialogue>
      ) : null}
    </Card>
  )
}

function Paiements({ factures }: { factures: PageDesAnnonces['factures'] }) {
  const navigate = useNavigate()
  const [toutes, setToutes] = useState(0)
  const liste = toutes === 1 ? factures : factures.filter((f) => f.statut === 'A_PAYER')
  return (
    <div className="stack">
      <SegmentedToggle label="Quelles factures" labels={['À payer', 'Toutes']} selected={toutes} onSelect={setToutes} />
      {liste.length === 0 ? (
        <p className="muted">{toutes === 1 ? 'Aucune facture pour l’instant.' : 'Rien n’est à payer.'}</p>
      ) : (
        liste.map((f) => (
          <RowItem
            key={f.id}
            icon="wallet"
            title={`${designation(f)} · ${gnf(f.montantGnf)}`}
            sub={`${f.ecole}${f.numero ? ` · ${f.numero}` : ''} · ${etatDeLaFacture(f)}`}
            end={<Statut ton={STATUTS[f.statut]?.ton ?? 'attente'}>{STATUTS[f.statut]?.mot ?? f.statut}</Statut>}
            onClick={() => navigate(`/annonces/factures/${f.id}`)}
          />
        ))
      )}
    </div>
  )
}

function Reclamations({
  reclamations,
  apres,
}: {
  reclamations: PageDesAnnonces['reclamations']
  apres: (phrase: string) => void
}) {
  if (reclamations.length === 0) return <p className="muted">Aucune réclamation.</p>
  return (
    <div className="stack">
      {reclamations.map((r) => (
        <Reclamation key={r.id} reclamation={r} apres={apres} />
      ))}
    </div>
  )
}

function Reclamation({
  reclamation: r,
  apres,
}: {
  reclamation: PageDesAnnonces['reclamations'][number]
  apres: (phrase: string) => void
}) {
  const [reponse, setReponse] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const repondre = async () => {
    setOccupe(true)
    setErreur(undefined)
    try {
      await panneau.repondreReclamation(r.id, reponse.trim())
      apres(`Réponse envoyée à ${r.ecole}.`)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La réponse n’a pas pu être envoyée.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{r.ecole}</strong>
          <Statut ton={r.statut === 'RESOLUE' ? 'ok' : 'attente'}>{r.statut === 'RESOLUE' ? 'Répondu' : 'À traiter'}</Statut>
        </div>
        <p className="muted small">{formatDate(r.creeLe)}</p>
        <p>{r.message}</p>
        {r.factureId ? (
          <Link className="lien-bouton" to={`/annonces/factures/${r.factureId}`}>
            Voir la facture concernée
          </Link>
        ) : null}
        {r.reponse ? (
          <p className="reclamation__reponse">Votre réponse : {r.reponse}</p>
        ) : (
          <>
            <Field label="Votre réponse" hint="L’école la lit sur sa page des annonces.">
              <textarea className="field__input" rows={3} maxLength={1000} value={reponse} onChange={(e) => setReponse(e.target.value)} />
            </Field>
            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
            <div>
              <Button disabled={reponse.trim().length < 3} occupe={occupe} libelleOccupe="Envoi…" onClick={() => void repondre()}>
                Envoyer la réponse
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}

const MODES = [
  { valeur: 'OM', mot: 'Orange Money' },
  { valeur: 'MOMO', mot: 'MTN MoMo' },
  { valeur: 'ESPECES', mot: 'Espèces' },
  { valeur: 'VIREMENT', mot: 'Virement' },
] as const

/** La fiche d'une facture : l'imprimer, l'encaisser, l'annuler ou la rembourser. */
export function FicheFactureDAnnonce() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const fiche = useAsync(() => panneau.factureDAnnonce(id), [id])
  const [geste, setGeste] = useState<'PAYEE' | 'ANNULEE' | 'REMBOURSEE'>()
  const [mode, setMode] = useState<(typeof MODES)[number]['valeur']>('OM')
  const [note, setNote] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const faire = async () => {
    if (!geste) return
    setOccupe(true)
    setErreur(undefined)
    try {
      await panneau.gesteSurFacture(id, {
        statut: geste,
        mode: geste === 'PAYEE' ? mode : undefined,
        note: note.trim() || undefined,
      })
      setMessage(geste === 'PAYEE' ? 'Paiement enregistré : la facture est numérotée.' : geste === 'ANNULEE' ? 'Facture annulée.' : 'Remboursement enregistré.')
      setGeste(undefined)
      setNote('')
      fiche.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le geste n’a pas abouti.')
    } finally {
      setOccupe(false)
    }
  }

  const f = fiche.data
  return (
    <div className="screen stack stack--loose">
      <PageHead title={f?.numero ?? 'Facture'} sur="Annonces" onBack={() => navigate('/annonces')} />
      {message ? <Banner tone="violette">{message}</Banner> : null}
      {fiche.error ? <Banner tone="ko">{fiche.error}</Banner> : null}
      {fiche.loading && !f ? <Skeleton height={320} count={1} /> : null}
      {f ? (
        <>
          <FactureDAnnonce facture={f} />
          {f.note ? <p className="muted small">Note de l’équipe : {f.note}</p> : null}
          <div className="gestes facture__gestes">
            {f.statut === 'A_PAYER' ? (
              <>
                <Button onClick={() => setGeste('PAYEE')}>Encaisser</Button>
                <Button variant="ghost" onClick={() => setGeste('ANNULEE')}>
                  Annuler la facture
                </Button>
              </>
            ) : f.statut === 'PAYEE' ? (
              <Button variant="ghost" onClick={() => setGeste('REMBOURSEE')}>
                Rembourser
              </Button>
            ) : null}
            <Button variant="quiet" onClick={() => window.print()}>
              Imprimer
            </Button>
          </div>
        </>
      ) : null}

      {geste ? (
        <Dialogue
          titre={geste === 'PAYEE' ? `Encaisser ${gnf(f?.montantGnf ?? 0)}` : geste === 'ANNULEE' ? 'Annuler cette facture ?' : 'Rembourser cette facture ?'}
          onFermer={() => setGeste(undefined)}
        >
          <div className="stack">
            {geste === 'PAYEE' ? (
              <Field label="Reçu par">
                <Select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                  {MODES.map((m) => (
                    <option key={m.valeur} value={m.valeur}>
                      {m.mot}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p>
                {geste === 'ANNULEE'
                  ? 'Rien ne sera dû. Une annonce validée paraît alors sans paiement.'
                  : 'Le remboursement se fait hors du site (Orange Money ou espèces). Une annonce en ligne s’arrête.'}
              </p>
            )}
            <Field label="Note" hint="Facultatif · gardée avec la facture, l’école ne la voit pas.">
              <textarea className="field__input" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
            <Button block occupe={occupe} libelleOccupe="…" onClick={() => void faire()}>
              {geste === 'PAYEE' ? 'Enregistrer le paiement' : geste === 'ANNULEE' ? 'Annuler la facture' : 'Enregistrer le remboursement'}
            </Button>
          </div>
        </Dialogue>
      ) : null}
    </div>
  )
}
