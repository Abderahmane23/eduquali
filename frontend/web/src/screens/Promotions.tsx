import { useState } from 'react'
import { api } from '../api'
import type { MaPromotion } from '../api/types'
import { useSession } from '../app/session'
import { PageHead } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Chip,
  Dialogue,
  EmptyState,
  Field,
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

      <Publier onPubliee={annoncePubliee} />

      {liste.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title="Aucune annonce"
          description="Vos annonces s’afficheront ici, avec le temps qui leur reste."
          action={<Publier onPubliee={annoncePubliee} />}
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

/** Le formulaire : un titre, un message, et c'est en ligne. */
function Publier({ onPubliee }: { onPubliee: () => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [titre, setTitre] = useState('')
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const publier = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await api.creerPromotion({
        title: titre.trim(),
        message: message.trim() === '' ? undefined : message.trim(),
      })
      void celebrer({ leger: true })
      setTitre('')
      setMessage('')
      setOuvert(false)
      onPubliee()
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La publication n’a pas abouti.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  /*
   * Le bouton reste sur la page ; le formulaire s'ouvre par-dessus (14/12).
   * Il s'ouvrait à la place du bouton, et poussait la liste vers le bas.
   */
  return (
    <>
      {/* À sa largeur, comme les autres boutons de page (19/12). */}
      <div className="gestes">
        <Button onClick={() => setOuvert(true)}>Publier une annonce</Button>
      </div>

      {ouvert ? (
        <Dialogue
          titre="Nouvelle annonce"
          onFermer={() => setOuvert(false)}
        >
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <Field
            label="Le titre"
            hint="Ce qu’une famille lit en premier. Huit mots au plus."
          >
            <TextInput
              value={titre}
              maxLength={120}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Inscriptions ouvertes pour la rentrée"
            />
          </Field>
          <Field
            label="Le message"
            hint="Les classes ouvertes, les dates, où se présenter."
          >
            <TextInput
              value={message}
              maxLength={400}
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          <Button
            block
            disabled={envoi || titre.trim() === ''}
            onClick={publier}
            occupe={envoi}
            libelleOccupe="Publication…"
          >
            Mettre en ligne
          </Button>
        </Dialogue>
      ) : null}
    </>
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
