import { useState } from 'react'
import { api } from '../api'
import { annonces } from '../api/server'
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
  Skeleton,
  TextInput,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { formatDate } from '../lib/format'
import { celebrer } from '../components/Reussite'
import { MotDeChouette } from '../components/Chouette'
import { useGainDepuis } from '../lib/gainDepuis'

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
 * C'est la seule chose que l'école achète. Sans le compteur, elle paie pour
 * une visibilité qu'elle ne peut pas vérifier — et une dépense invérifiable
 * ne se renouvelle pas. Le serveur ne compte qu'un affichage par personne et
 * par jour : le chiffre dit combien de familles ont vu l'annonce, pas
 * combien de fois une page a été rechargée.
 *
 * --- Ce que l'écran ne fait pas -----------------------------------------
 *
 * Il ne vend rien. La colonne `credit_cost` existe et vaut zéro : aucun
 * barème n'a été arrêté, et en inventer un ici le rendrait vrai. Quand il le
 * sera, il se posera entre le formulaire et la publication.
 */
export function Promotions() {
  const { session } = useSession()
  const etat = useAsync(
    () => (session ? api.mesPromotions() : Promise.resolve([])),
    [session?.userId],
  )
  // La chouette (21/12) : une annonce qui vient de partir, sinon les vues
  // gagnées depuis la dernière lecture sur cet appareil. Une seule à la fois.
  // Des vues et non des familles : le serveur compte une vue par personne,
  // par annonce et par jour.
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

  if (etat.loading) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  const liste = etat.data ?? []
  const enLigne = liste.filter((p) => p.status === 'ACTIVE')
  const terminees = liste.filter((p) => p.status !== 'ACTIVE')
  const vues = liste.reduce((total, p) => total + p.views, 0)
  const annoncePubliee = () => {
    setPubliee(true)
    etat.reload()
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
      <Publier ouvert={formulaire} onFermer={() => setFormulaire(false)} onPubliee={annoncePubliee} />
      <APayer />

      {liste.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title="Aucune annonce"
          action={<Button onClick={() => setFormulaire(true)}>Publier une annonce</Button>}
        />
      ) : null}

      {enLigne.length > 0 ? (
        <section className="stack stack--tight">
          <h2 className="section-title">En ligne</h2>
          {enLigne.map((promo) => (
            <Carte
              key={promo.id}
              promo={promo}
              // Une annonce retirée n'est plus « en ligne » : la chouette se tait.
              onRetiree={() => {
                setPubliee(false)
                etat.reload()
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
    </div>
  )
}

/**
 * Publier une annonce (28/12).
 *
 * Le lancement échouait toujours depuis le site : le serveur exige au moins
 * une image, et le formulaire n'en envoyait pas. Le parcours devient :
 *
 *   1. « Où publier ? » — mon réseau (ses élèves, leurs parents, ses
 *      professeurs ; gratuit) ou toute la communauté EduQuali ;
 *   2. le titre, le message, une image ou une vidéo, la durée ;
 *   3. pour la communauté, le simulateur : le nombre de jours fois 300 000
 *      GNF, ou l'abonnement annonces (500 000 GNF par mois, dix annonces).
 *
 * Un seul formulaire pour la page : le bouton du haut et celui de la liste
 * vide l'ouvrent tous les deux (il y en avait deux, un sous chaque bouton).
 */
function Publier({
  ouvert,
  onFermer,
  onPubliee,
}: {
  ouvert: boolean
  onFermer: () => void
  onPubliee: () => void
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
  const [aPayer, setAPayer] = useState<number | null>(null)

  if (!ouvert) return null

  const t = tarifs.data
  const prixParJour = t?.prixParJour ?? 300_000
  const comprise = ou === 'PUBLIC' && t?.abonnement.actif === true && t.abonnement.restantes > 0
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
    setAPayer(null)
    onFermer()
  }

  const prendreLAbonnement = async () => {
    setAbonnement(true)
    setErreur(undefined)
    try {
      await annonces.prendreLAbonnement()
      tarifs.reload()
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
      const depot = await annonces.depot(fichier.type, fichier.size)
      const envoye = await fetch(depot.uploadUrl, { method: 'PUT', body: fichier, headers: { 'Content-Type': fichier.type } })
      if (!envoye.ok) throw new Error('Le fichier n’a pas pu être envoyé. Réessayez dans un instant.')
      const resultat = await annonces.publier({
        title: titre.trim(),
        message: message.trim() || undefined,
        mediaKeys: [depot.key],
        durationDays: jours,
        visibility: ou,
      })
      void celebrer({ leger: true })
      onPubliee()
      if (resultat.facture) setAPayer(resultat.facture.montantGnf)
      else fermer()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La publication n’a pas abouti.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre={ou === null ? 'Où publier cette annonce ?' : 'Nouvelle annonce'} onFermer={fermer}>
      {aPayer !== null ? (
        <div className="stack">
          <Banner>Votre annonce est en ligne. {gnf(aPayer)} sont à régler.</Banner>
          <p className="muted small">
            Le montant s’ajoute à « À payer », sur la page des annonces. L’équipe EduQuali vous contacte pour le
            paiement par Orange Money.
          </p>
          <Button block onClick={fermer}>
            Terminer
          </Button>
        </div>
      ) : ou === null ? (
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
              {t?.abonnement.actif && t.abonnement.restantes > 0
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
                  Comprise dans votre abonnement · {t?.abonnement.restantes} annonce
                  {(t?.abonnement.restantes ?? 0) > 1 ? 's' : ''} restante{(t?.abonnement.restantes ?? 0) > 1 ? 's' : ''} ce mois
                </p>
              ) : (
                <p className="simulateur__total">
                  {jours} jour{jours > 1 ? 's' : ''} × {gnf(prixParJour)} = <strong>{gnf(total)}</strong>
                </p>
              )}
              {t && !t.abonnement.actif ? (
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
              ) : null}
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
                : `Publier · ${gnf(total)}`}
          </Button>
        </div>
      )}
    </Dialogue>
  )
}

/** Ce qui reste à régler pour les annonces payantes (28/12). */
function APayer() {
  const tarifs = useAsync(() => annonces.tarifs().catch(() => null), [])
  const lignes = tarifs.data?.aPayer.lignes ?? []
  if (lignes.length === 0) return null
  return (
    <section className="card tb-carte" aria-labelledby="a-payer">
      <div className="tb-carte__tete">
        <h2 id="a-payer" className="tb-carte__titre">
          À payer
        </h2>
        <strong>{gnf(tarifs.data?.aPayer.totalGnf ?? 0)}</strong>
      </div>
      <ul className="tb-lignes">
        {lignes.map((l) => (
          <li key={l.id} className="ligne-a-payer">
            <span>
              {l.kind === 'ABONNEMENT' ? `Abonnement annonces · ${l.periode}` : `${l.titre ?? 'Annonce'} · ${l.jours} jour${(l.jours ?? 0) > 1 ? 's' : ''}`}
            </span>
            <strong>{gnf(l.montantGnf)}</strong>
          </li>
        ))}
      </ul>
      <p className="muted small">L’équipe EduQuali vous contacte pour le paiement par Orange Money.</p>
    </section>
  )
}

function Carte({
  promo,
  onRetiree,
}: {
  promo: MaPromotion
  onRetiree?: () => void
}) {
  const [envoi, setEnvoi] = useState(false)
  const [confirme, setConfirme] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const retirer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await api.terminerPromotion(promo.id)
      onRetiree?.()
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'Le retrait n’a pas abouti.',
      )
      setEnvoi(false)
    }
  }

  return (
    <Card>
      {/*
        Le titre, son état, un chiffre (14/12).

        La carte portait aussi le message — que l'école a écrit et connaît —,
        la définition du compteur et une confirmation dépliée. Elle garde ce
        qu'on vient y lire : combien de familles l'ont vue.
      */}
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{promo.title}</strong>
          <Chip tone={promo.status === 'ACTIVE' ? 'ok' : 'neutre'}>
            {promo.status === 'ACTIVE' ? 'En ligne' : 'Terminée'}
          </Chip>
        </div>
        <p className="row row--baseline">
          <span className="chiffre chiffre--petit">{promo.views}</span>
          <span className="muted">
            {promo.views > 1 ? 'familles atteintes' : 'famille atteinte'}
          </span>
        </p>
        <p className="muted small">
          Publiée le {formatDate(promo.createdAt)}
          {promo.endsAt ? ` · jusqu’au ${formatDate(promo.endsAt)}` : ''}
        </p>
        {promo.status === 'ACTIVE' && onRetiree ? (
          <div>
            <Button variant="quiet" onClick={() => setConfirme(true)}>
              Retirer
            </Button>
          </div>
        ) : null}
      </div>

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
