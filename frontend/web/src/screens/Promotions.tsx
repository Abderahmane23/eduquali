import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { annonces, type FactureDAnnonce as LigneDeFacture, type ReclamationDAnnonce } from '../api/server'
import { TuileIcone } from '../components/Kpi'
import type { MaPromotion } from '../api/types'
import { useSession } from '../app/session'
import { PageHead, gnf } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Chip,
  Dialogue,
  EmptyState,
  Field,
  Icon,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { formatDate } from '../lib/format'
import { celebrer } from '../components/Reussite'
import { MotDeChouette } from '../components/Chouette'
import { useGainDepuis } from '../lib/gainDepuis'
import { reduireImage } from '../lib/reduireImage'
import { PaiementDeFacture } from '../components/PaiementDeFacture'
import { FactureDAnnonce, designation, etatDeLaFacture } from '../components/FactureDAnnonce'

/**
 * Les mises en avant d'un établissement.
 *
 * --- Ce que cet écran remplace ------------------------------------------
 *
 * Rien, sur le site. La table existe depuis la migration 0006, l'application
 * Android a son onglet, et le web n'avait aucun écran : une école qui
 * s'inscrivait depuis un navigateur ne pouvait ni publier une annonce ni
 * savoir combien de fois elle avait été vue.
 *
 * --- Pourquoi les affichages sont le cœur de l'écran --------------------
 *
 * C'est ce que l'école achète. Sans le compteur, elle paie pour une
 * visibilité qu'elle ne peut pas vérifier — et une dépense invérifiable ne
 * se renouvelle pas. Le serveur ne compte qu'un affichage par personne et
 * par jour.
 *
 * --- Le prix (28/12, 0120 et 0121) ---------------------------------------
 *
 * « Mon réseau » est gratuit et part tout de suite. « Toute la communauté »
 * se paie au jour (300 000 GNF) ou par l'abonnement du mois (500 000 GNF,
 * dix annonces), par Orange Money ou MTN MoMo. L'équipe la regarde avant de
 * la montrer : elle paraît validée et payée.
 */
export function Promotions() {
  const { session } = useSession()
  const etat = useAsync(
    () => (session ? api.mesPromotions() : Promise.resolve([])),
    [session?.userId],
  )
  const compta = useAsync(
    () => (session?.role === 'INSTITUTION' ? annonces.factures().catch(() => null) : Promise.resolve(null)),
    [session?.userId],
  )
  // La chouette (21/12) : une annonce qui vient de partir pour mon réseau,
  // sinon les vues gagnées depuis la dernière lecture sur cet appareil.
  const [publiee, setPubliee] = useState(false)
  // Un seul formulaire pour la page (28/12).
  const [formulaire, setFormulaire] = useState(false)
  const vuesEnPlus = useGainDepuis(
    `annonces-vues:${session?.userId ?? ''}`,
    session && etat.data
      ? etat.data.reduce((total, p) => total + p.views, 0)
      : undefined,
  )

  if (session && session.role !== 'INSTITUTION') {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Annonces</h1>
        <Banner tone="attente">
          Cet écran est réservé aux établissements.
        </Banner>
      </div>
    )
  }

  // Au premier chargement seulement : un rechargement démontait la fenêtre de
  // publication, qui perdait l'étape du paiement (vu au banc le 28/12).
  if (etat.loading && !etat.data) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  const liste = etat.data ?? []
  const factures = compta.data?.factures ?? []
  const maintenant = Date.now()
  const finie = (p: MaPromotion) => p.endsAt !== undefined && Date.parse(p.endsAt) <= maintenant
  const enLigne = liste.filter((p) => p.status === 'ACTIVE' && !finie(p))
  const enAttente = liste.filter((p) => p.status === 'DRAFT' && !p.motifRefus)
  const terminees = liste.filter((p) => !enLigne.includes(p) && !enAttente.includes(p))
  const vues = liste.reduce((total, p) => total + p.views, 0)
  const factureDe = (p: MaPromotion) =>
    factures.find((f) => f.promotionId === p.id && (f.statut === 'A_PAYER' || f.statut === 'PAYEE'))
  const toutRecharger = () => {
    etat.reload()
    compta.reload()
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Annonces"
        stats={[
          { value: enLigne.length, label: 'en ligne' },
          { value: vues, label: 'familles atteintes' },
        ]}
      />

      {etat.error ? <Banner tone="ko">{etat.error}</Banner> : null}

      {publiee && enLigne.length > 0 ? (
        <MotDeChouette pose="bravo">
          Votre annonce est en ligne. Son compteur monte à chaque vue.
        </MotDeChouette>
      ) : vuesEnPlus > 0 ? (
        <MotDeChouette pose="bravo">
          Vos annonces ont été vues {vuesEnPlus} fois de plus.
          {vues > vuesEnPlus ? ` Cela fait ${vues} vues au total.` : ''}
        </MotDeChouette>
      ) : null}

      <div className="gestes">
        <Button onClick={() => setFormulaire(true)}>Publier une annonce</Button>
      </div>
      <Publier ouvert={formulaire}
        onFermer={() => {
          setFormulaire(false)
          toutRecharger()
        }}
        onPubliee={(pourMonReseau) => {
          if (pourMonReseau) setPubliee(true)
          toutRecharger()
        }}
      />

      {liste.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title="Aucune annonce"
          action={<Button onClick={() => setFormulaire(true)}>Publier une annonce</Button>}
        />
      ) : null}

      {enAttente.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">En attente</h2>
          {enAttente.map((promo) => (
            <Carte key={promo.id} promo={promo} facture={factureDe(promo)} onChange={toutRecharger} />
          ))}
        </section>
      ) : null}

      {enLigne.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">En ligne</h2>
          {enLigne.map((promo) => (
            <Carte
              key={promo.id}
              promo={promo}
              enLigne
              // Une annonce retirée n'est plus « en ligne » : la chouette se tait.
              onChange={() => {
                setPubliee(false)
                toutRecharger()
              }}
            />
          ))}
        </section>
      ) : null}

      {terminees.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">Terminées</h2>
          {terminees.map((promo) => (
            <Carte key={promo.id} promo={promo} />
          ))}
        </section>
      ) : null}

      {compta.data && (factures.length > 0 || compta.data.reclamations.length > 0) ? (
        <Paiements factures={factures} reclamations={compta.data.reclamations} onChange={toutRecharger} />
      ) : null}
    </div>
  )
}

/**
 * Publier une annonce (28/12).
 *
 *   1. « Où publier ? » — mon réseau (ses élèves, leurs parents, ses
 *      professeurs ; gratuit) ou toute la communauté EduQuali ;
 *   2. le titre, le message, une image ou une vidéo, la durée ;
 *   3. pour la communauté, le simulateur — le nombre de jours fois
 *      300 000 GNF, ou l'abonnement du mois — puis le paiement par Orange
 *      Money ou MTN MoMo (0121). L'équipe la valide avant de la montrer.
 */
function Publier({
  ouvert,
  onFermer,
  onPubliee,
}: {
  ouvert: boolean
  onFermer: () => void
  onPubliee: (pourMonReseau: boolean) => void
}) {
  const tarifs = useAsync(() => (ouvert ? annonces.tarifs().catch(() => null) : Promise.resolve(null)), [ouvert])
  const [ou, setOu] = useState<'PRIVATE' | 'PUBLIC' | null>(null)
  const [titre, setTitre] = useState('')
  const [message, setMessage] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const [jours, setJours] = useState(7)
  const [envoi, setEnvoi] = useState(false)
  const [abonnement, setAbonnement] = useState(false)
  const [erreur, setErreur] = useState<string>()
  // Après l'envoi pour toute la communauté : la facture à payer, ou rien (l'abonnement la couvre).
  const [envoyee, setEnvoyee] = useState<{ facture: { id: string; montantGnf: number } | null } | null>(null)
  // L'abonnement pris, à payer tout de suite.
  const [aboAPayer, setAboAPayer] = useState<{ id: string; montantGnf: number } | null>(null)

  if (!ouvert) return null

  const t = tarifs.data
  const prixParJour = t?.prixParJour ?? 300_000
  // Comprise : l'abonnement annonces payé, Ultime, ou l'annonce du mois de Pro (lot 5).
  const comprise = ou === 'PUBLIC' && (t?.abonnement.restantes ?? 0) > 0
  const total = ou === 'PUBLIC' && !comprise ? jours * prixParJour : 0
  const video = fichier?.type === 'video/mp4'
  const fichierFaux =
    fichier !== null &&
    (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4'].includes(fichier.type) ||
      fichier.size > (video ? 50 : 5) * 1024 * 1024)

  const fermer = () => {
    setOu(null)
    setTitre('')
    setMessage('')
    setFichier(null)
    setJours(7)
    setErreur(undefined)
    setEnvoyee(null)
    setAboAPayer(null)
    onFermer()
  }

  const prendreLAbonnement = async () => {
    setAbonnement(true)
    setErreur(undefined)
    try {
      const pris = await annonces.prendreLAbonnement()
      if (pris.statut === 'PAYEE') tarifs.reload()
      else setAboAPayer({ id: pris.id, montantGnf: pris.prixGnf })
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'L’abonnement n’a pas pu être pris.')
    } finally {
      setAbonnement(false)
    }
  }

  const publier = async () => {
    if (!fichier || !ou) return
    setEnvoi(true)
    setErreur(undefined)
    try {
      // Le média part d'abord, directement vers le dépôt, par une adresse signée.
      const media = await reduireImage(fichier, { maxOctets: 800_000 })
      const depot = await annonces.depot(media.type, media.size)
      const envoye = await fetch(depot.uploadUrl, { method: 'PUT', body: media, headers: { 'Content-Type': media.type } })
      if (!envoye.ok) throw new Error('Le fichier n’a pas pu être envoyé. Réessayez dans un instant.')
      const resultat = await annonces.publier({
        title: titre.trim(),
        message: message.trim() || undefined,
        mediaKeys: [depot.key],
        durationDays: jours,
        visibility: ou,
      })
      void celebrer({ leger: true })
      onPubliee(ou === 'PRIVATE')
      if (resultat.enAttenteDeValidation) setEnvoyee({ facture: resultat.facture })
      else fermer()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La publication n’a pas abouti.')
    } finally {
      setEnvoi(false)
    }
  }

  if (envoyee) {
    return (
      <Dialogue titre={envoyee.facture ? 'Il reste le paiement' : 'Annonce envoyée'} onFermer={fermer}>
        <div className="stack">
          <p>
            L’équipe EduQuali regarde chaque annonce avant de la montrer à toute la communauté.
            {envoyee.facture ? ' Elle paraît validée et payée.' : ' Elle paraît dès qu’elle est validée.'}
          </p>
          {envoyee.facture ? (
            <>
              <PaiementDeFacture factureId={envoyee.facture.id} montantGnf={envoyee.facture.montantGnf} />
              <Button variant="quiet" block onClick={fermer}>
                Payer plus tard
              </Button>
            </>
          ) : (
            <Button block onClick={fermer}>
              Terminer
            </Button>
          )}
        </div>
      </Dialogue>
    )
  }

  return (
    <Dialogue titre={ou === null ? 'Où publier cette annonce ?' : 'Nouvelle annonce'} onFermer={fermer}>
      {ou === null ? (
        <div className="choix-annonce">
          <button type="button" className="choix-annonce__carte" onClick={() => setOu('PRIVATE')}>
            <TuileIcone icone="users" />
            <strong>Mon réseau</strong>
            <span className="muted small">Vos élèves, leurs parents et vos professeurs.</span>
            <span className="choix-annonce__prix">Gratuit</span>
          </button>
          <button type="button" className="choix-annonce__carte" onClick={() => setOu('PUBLIC')}>
            <TuileIcone icone="sparkle" ton="jaune" />
            <strong>Toute la communauté EduQuali</strong>
            <span className="muted small">Toutes les familles de la plateforme.</span>
            <span className="choix-annonce__prix">
              {t && t.abonnement.restantes > 0
                ? `Comprise : ${t.abonnement.restantes} annonce${t.abonnement.restantes > 1 ? 's' : ''} restante${t.abonnement.restantes > 1 ? 's' : ''}`
                : `${gnf(prixParJour)} par jour`}
            </span>
          </button>
        </div>
      ) : (
        <div className="stack">
          <button type="button" className="lien-bouton" onClick={() => setOu(null)}>
            {ou === 'PRIVATE' ? 'Mon réseau · changer' : 'Toute la communauté · changer'}
          </button>
          <Field label="Le titre" hint="Ce qu’une famille lit en premier. Huit mots au plus.">
            <TextInput
              value={titre}
              maxLength={120}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Inscriptions ouvertes pour la rentrée"
            />
          </Field>
          <Field label="Le message" hint="Les classes ouvertes, les dates, où se présenter.">
            <TextInput value={message} maxLength={400} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <Field label="Une image ou une vidéo" hint="Image JPEG, PNG ou WebP (5 Mo), ou vidéo MP4 courte (50 Mo)">
            <label className="btn btn--ghost choix-media">
              <Icon name="upload" size={18} />
              {fichier ? fichier.name : 'Choisir un fichier'}
              <input
                type="file"
                className="sr-only"
                accept="image/jpeg,image/png,image/webp,video/mp4"
                onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
              />
            </label>
          </Field>
          {fichierFaux ? (
            <p className="field__error">Ce fichier ne convient pas : une image de 5 Mo au plus, ou une vidéo MP4 de 50 Mo.</p>
          ) : null}
          <Field label="Durée" hint="De 1 à 90 jours">
            <TextInput
              type="number"
              inputMode="numeric"
              min={1}
              max={90}
              value={String(jours)}
              onChange={(e) => setJours(Math.max(1, Math.min(90, Number(e.target.value) || 1)))}
            />
          </Field>

          {ou === 'PUBLIC' ? (
            <section className="simulateur" aria-labelledby="simulateur">
              <h3 id="simulateur" className="lien-classe__titre">
                Prix
              </h3>
              {comprise ? (
                <p className="simulateur__total">
                  Comprise dans votre abonnement{' '}
                  {t?.abonnement.actif && !t.abonnement.parLaFormule ? 'annonces' : (t?.abonnement.formule ?? '')} ·{' '}
                  {t?.abonnement.restantes} annonce
                  {(t?.abonnement.restantes ?? 0) > 1 ? 's' : ''} restante{(t?.abonnement.restantes ?? 0) > 1 ? 's' : ''} ce mois
                </p>
              ) : (
                <p className="simulateur__total">
                  {jours} jour{jours > 1 ? 's' : ''} × {gnf(prixParJour)} = <strong>{gnf(total)}</strong>
                </p>
              )}
              {t && !t.abonnement.actif ? (
                aboAPayer || t.abonnement.enAttente ? (
                  <div className="stack stack--tight simulateur__option">
                    <strong>Abonnement annonces · {gnf(t.abonnement.prixGnf)} ce mois</strong>
                    <PaiementDeFacture
                      factureId={aboAPayer?.id ?? t.abonnement.enAttente!}
                      montantGnf={aboAPayer?.montantGnf ?? t.abonnement.prixGnf}
                      onPayee={() => {
                        setAboAPayer(null)
                        tarifs.reload()
                      }}
                    />
                  </div>
                ) : (
                  <div className="simulateur__option">
                    <span>
                      <strong>Abonnement annonces</strong>
                      <span className="muted small">
                        {gnf(t.abonnement.prixGnf)} par mois, {t.abonnement.annonces} annonces pour toute la communauté
                      </span>
                    </span>
                    <Button variant="ghost" occupe={abonnement} libelleOccupe="…" onClick={() => void prendreLAbonnement()}>
                      Prendre l’abonnement
                    </Button>
                  </div>
                )
              ) : null}
              <p className="muted small">L’équipe EduQuali regarde chaque annonce avant de la montrer à toute la communauté.</p>
            </section>
          ) : null}

          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <Button
            block
            disabled={envoi || titre.trim() === '' || !fichier || fichierFaux}
            onClick={() => void publier()}
            occupe={envoi}
            libelleOccupe="Publication…"
          >
            {ou === 'PRIVATE'
              ? 'Publier pour mon réseau'
              : comprise
                ? 'Publier pour toute la communauté'
                : `Publier et payer ${gnf(total)}`}
          </Button>
        </div>
      )}
    </Dialogue>
  )
}

/**
 * Les paiements des annonces : ce qui reste à payer, les factures, et les
 * messages à l'équipe (0121). Une seule carte : la page reste celle des
 * annonces.
 */
function Paiements({
  factures,
  reclamations,
  onChange,
}: {
  factures: LigneDeFacture[]
  reclamations: ReclamationDAnnonce[]
  onChange: () => void
}) {
  const [aPayer, setAPayer] = useState<LigneDeFacture | null>(null)
  const [signaler, setSignaler] = useState(false)
  const dues = factures.filter((f) => f.statut === 'A_PAYER')
  const totalDu = dues.reduce((n, f) => n + f.montantGnf, 0)
  return (
    <section className="card tb-carte" aria-labelledby="paiements">
      <div className="tb-carte__tete">
        <h2 id="paiements" className="tb-carte__titre">
          Paiements
        </h2>
        {totalDu > 0 ? <strong>{gnf(totalDu)} à payer</strong> : null}
      </div>
      <ul className="tb-lignes">
        {factures.map((f) => (
          <li key={f.id} className="ligne-a-payer">
            <span className="ligne-a-payer__quoi">
              <span>{designation(f)}</span>
              <span className="muted small">
                {f.numero ? `${f.numero} · ` : ''}
                {etatDeLaFacture(f)}
              </span>
            </span>
            <span className="ligne-a-payer__geste">
              <strong>{gnf(f.montantGnf)}</strong>
              {f.statut === 'A_PAYER' ? (
                <Button variant="ghost" onClick={() => setAPayer(f)}>
                  Payer
                </Button>
              ) : f.statut !== 'ANNULEE' ? (
                <Link className="lien-bouton" to={`/mises-en-avant/factures/${f.id}`}>
                  Voir la facture
                </Link>
              ) : null}
            </span>
          </li>
        ))}
      </ul>

      {reclamations.length > 0 ? (
        <div className="stack stack--tight">
          <h3 className="lien-classe__titre">Vos messages à l’équipe</h3>
          {reclamations.map((r) => (
            <div key={r.id} className="reclamation">
              <div className="row row--between">
                <span className="muted small">{formatDate(r.creeLe)}</span>
                <Chip tone={r.statut === 'RESOLUE' ? 'ok' : 'attente'}>{r.statut === 'RESOLUE' ? 'Répondu' : 'En cours'}</Chip>
              </div>
              <p>{r.message}</p>
              {r.reponse ? <p className="reclamation__reponse">EduQuali : {r.reponse}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div>
        <Button variant="quiet" onClick={() => setSignaler(true)}>
          Signaler un problème
        </Button>
      </div>

      {aPayer ? (
        <Dialogue titre={`Payer ${gnf(aPayer.montantGnf)}`} onFermer={() => setAPayer(null)}>
          <div className="stack">
            <p className="muted">{designation(aPayer)}</p>
            <PaiementDeFacture factureId={aPayer.id} montantGnf={aPayer.montantGnf} onPayee={onChange} />
          </div>
        </Dialogue>
      ) : null}
      {signaler ? (
        <Signaler
          factures={factures}
          onFermer={() => setSignaler(false)}
          onEnvoye={() => {
            setSignaler(false)
            onChange()
          }}
        />
      ) : null}
    </section>
  )
}

/** Un message à l'équipe sur une facture ou une annonce ; la réponse revient sur cette page. */
function Signaler({
  factures,
  onFermer,
  onEnvoye,
}: {
  factures: LigneDeFacture[]
  onFermer: () => void
  onEnvoye: () => void
}) {
  const [factureId, setFactureId] = useState('')
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const envoyer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await annonces.reclamer({ factureId: factureId || undefined, message: message.trim() })
      onEnvoye()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Votre message n’a pas pu être envoyé.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre="Signaler un problème" onFermer={onFermer}>
      <div className="stack">
        {factures.length > 0 ? (
          <Field label="Le paiement concerné" hint="Facultatif">
            <Select value={factureId} onChange={(e) => setFactureId(e.target.value)}>
              <option value="">Aucun en particulier</option>
              {factures.map((f) => (
                <option key={f.id} value={f.id}>
                  {designation(f)} · {gnf(f.montantGnf)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Ce qui ne va pas" hint="L’équipe EduQuali vous répond sur cette page.">
          <textarea
            className="field__input"
            rows={4}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <Button block disabled={message.trim().length < 10} occupe={envoi} libelleOccupe="Envoi…" onClick={() => void envoyer()}>
          Envoyer à l’équipe
        </Button>
      </div>
    </Dialogue>
  )
}

function Carte({
  promo,
  facture,
  enLigne = false,
  onChange,
}: {
  promo: MaPromotion
  facture?: LigneDeFacture
  enLigne?: boolean
  onChange?: () => void
}) {
  const [envoi, setEnvoi] = useState(false)
  const [confirme, setConfirme] = useState(false)
  const [payer, setPayer] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const retirer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await api.terminerPromotion(promo.id)
      onChange?.()
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'Le retrait n’a pas abouti.',
      )
      setEnvoi(false)
    }
  }

  const aPayer = facture?.statut === 'A_PAYER'
  const etat = enLigne
    ? { mot: 'En ligne', ton: 'ok' as const }
    : promo.motifRefus
      ? { mot: 'Refusée', ton: 'ko' as const }
      : promo.status === 'DRAFT'
        ? { mot: aPayer ? 'À payer' : 'À valider', ton: 'attente' as const }
        : { mot: 'Terminée', ton: 'neutre' as const }

  return (
    <Card>
      {/* Le titre, son état, un chiffre (14/12) : ce qu'on vient y lire. */}
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{promo.title}</strong>
          <Chip tone={etat.ton}>{etat.mot}</Chip>
        </div>
        {promo.motifRefus ? (
          <p className="small">L’équipe : {promo.motifRefus}</p>
        ) : promo.status === 'DRAFT' ? (
          <p className="muted small">
            Pour toute la communauté.{' '}
            {aPayer ? 'Elle paraît validée et payée.' : 'Elle paraît dès que l’équipe l’a validée.'}
          </p>
        ) : (
          <p className="row row--baseline">
            <span className="chiffre chiffre--petit">{promo.views}</span>
            <span className="muted">
              {promo.views > 1 ? 'familles atteintes' : 'famille atteinte'}
            </span>
          </p>
        )}
        <p className="muted small">
          Publiée le {formatDate(promo.createdAt)}
          {enLigne && promo.endsAt ? ` · jusqu’au ${formatDate(promo.endsAt)}` : ''}
        </p>
        {aPayer && facture ? (
          <div>
            <Button onClick={() => setPayer(true)}>{`Payer ${gnf(facture.montantGnf)}`}</Button>
          </div>
        ) : enLigne && onChange ? (
          <div>
            <Button variant="quiet" onClick={() => setConfirme(true)}>
              Retirer
            </Button>
          </div>
        ) : null}
      </div>

      {payer && facture ? (
        <Dialogue titre={`Payer ${gnf(facture.montantGnf)}`} onFermer={() => setPayer(false)}>
          <PaiementDeFacture factureId={facture.id} montantGnf={facture.montantGnf} onPayee={onChange} />
        </Dialogue>
      ) : null}

      {confirme ? (
        <Dialogue
          titre="Retirer cette annonce ?"
          onFermer={() => setConfirme(false)}
        >
          <p>
            Elle ne sera plus montrée aux familles. Vous pourrez en publier
            une autre quand vous voudrez.
          </p>
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <div className="gestes">
            <Button occupe={envoi} libelleOccupe="Retrait…" onClick={retirer}>
              Retirer
            </Button>
            <Button variant="ghost" onClick={() => setConfirme(false)}>
              Garder en ligne
            </Button>
          </div>
        </Dialogue>
      ) : null}
    </Card>
  )
}

/** La facture imprimable d'une annonce, pour l'école (0121). */
export function FactureDeLEcole() {
  const { id = '' } = useParams()
  const facture = useAsync(() => annonces.facture(id), [id])
  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title="Facture" onBack />
      {facture.loading ? <Skeleton height={320} count={1} /> : null}
      {facture.error ? <Banner tone="ko">{facture.error}</Banner> : null}
      {facture.data ? (
        <>
          <FactureDAnnonce facture={facture.data} />
          <div className="gestes facture__gestes">
            <Button onClick={() => window.print()}>Imprimer la facture</Button>
          </div>
        </>
      ) : null}
    </div>
  )
}
