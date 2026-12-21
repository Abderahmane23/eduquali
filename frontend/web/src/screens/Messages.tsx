import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  discussion,
  serveurDisponible,
  type Groupe,
  type MessageGroupe,
} from '../api/server'
import { useSession } from '../app/session'
import { Tile } from '../components/kit'
import { AssistantFlottant } from '../components/AssistantFlottant'
import {
  Banner,
  Chip,
  Button,
  EmptyState,
  Icon,
  Skeleton,
  TextInput,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { relative } from '../lib/format'
import {
  iconeDe,
  nomComplet,
  rangerGroupes,
  sousTitre,
  type LigneDeGroupe,
} from '../lib/groupes'
import { RemplirSelonLeRole } from '../components/ActionVide'
import { RejoindreUnGroupe } from '../components/RejoindreUnGroupe'
import { Chouette } from '../components/Chouette'
import { Assistant } from './Assistant'

/**
 * La messagerie.
 *
 * --- Pourquoi c'est la page la plus importante des cinq -----------------
 *
 * Le téléphone et le courriel sont volontairement cachés par RLS jusqu'à la
 * mise en relation (§30). Un professeur qui n'a que le site était donc
 * **injoignable** : un parent intéressé n'avait aucun moyen de le contacter,
 * et réciproquement. Le marché ne se nouait pas.
 *
 * --- Il n'y a ni invitation ni code de groupe --------------------------
 *
 * Un groupe n'existe qu'autour de quelque chose qui existe déjà — un cours en
 * direct, un contrat — et ses membres sont ceux que cette chose lie. Il n'y a
 * donc pas de bouton « créer un groupe », et c'est voulu : pour un produit
 * qui traite des mineurs, c'est la propriété qui décide. Une personne perd
 * l'accès au moment où elle perd la relation, sans que personne y pense.
 *
 * On ne peut donc pas créer un groupe « entre amis ». Le prix est assumé — ce
 * serait une tout autre responsabilité, et la modération n'existe pas encore.
 */
export function Messages() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useSession()
  const groupes = useAsync(() => discussion.groupes(), [])
  // La liste des classes à rejoindre, ouverte à la demande (20/12).
  const [rejoindreOuvert, setRejoindreOuvert] = useState(false)
  const eleve = session?.role === 'STUDENT'
  const aUnAssistant = session?.role === 'TEACHER' || eleve

  /*
   * L'assistant IA vit ici depuis le 19/12, en bouton flottant : l'onglet
   * « Assistant » a quitté le menu du professeur et de l'élève. Une école
   * n'en a pas l'usage.
   */
  const assistant =
    session?.role === 'TEACHER' || session?.role === 'STUDENT'
      ? (haut: boolean) => <AssistantFlottant haut={haut} />
      : () => null

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Messages</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  if (groupes.loading) {
    return (
      <div className="screen">
        <Skeleton height={72} count={4} />
      </div>
    )
  }

  if (groupes.error) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Messages</h1>
        <Banner tone="ko">{groupes.error}</Banner>
      </div>
    )
  }

  const liste = groupes.data?.groups ?? []

  /*
   * Sans groupe (20/12, demande du propriétaire) : la page garde sa forme
   * de messagerie. À gauche, « Aucun groupe » et, pour un élève, la liste
   * des classes qu'il peut demander à rejoindre ; à droite, sur un
   * ordinateur, l'assistant prêt à écrire. Sur un téléphone, l'assistant
   * reste le bouton flottant.
   */
  if (liste.length === 0) {
    return (
      <div className="screen chat chat--vide">
        <div className="chat__list">
          <h1 className="page-title">Messages</h1>
          {eleve ? (
            rejoindreOuvert ? (
              <RejoindreUnGroupe onFermer={() => setRejoindreOuvert(false)} />
            ) : (
              <div className="sans-groupe">
                <Chouette pose="dort" taille={72} />
                <p className="carte-titre">Aucun groupe pour l’instant</p>
                <p className="muted small">
                  Demandez à rejoindre la classe d’un professeur ou d’une école.
                </p>
                <Button onClick={() => setRejoindreOuvert(true)}>Rejoindre un groupe</Button>
              </div>
            )
          ) : (
            <EmptyState
              icon="chat"
              chouette="dort"
              title="Aucun groupe pour l’instant"
              description="Un groupe s’ouvre autour d’une séance, d’une classe ou d’un contrat : il apparaît ici dès que vous en faites partie."
              action={<RemplirSelonLeRole />}
            />
          )}
        </div>
        {aUnAssistant ? (
          <section className="chat__room chat__room--assistant" aria-label="Assistant">
            <Assistant panneau />
          </section>
        ) : null}
        {assistant(false)}
      </div>
    )
  }

  // Sur un téléphone, ouvrir un fil remplace la liste ; sur un ordinateur les
  // deux tiennent côte à côte, et c'est le CSS qui en décide. Le JSX porte
  // donc toujours les deux — un rendu conditionnel sur la largeur de la
  // fenêtre se trompe au premier redimensionnement.
  const choisi = id ?? liste[0]?.id

  return (
    /*
      `data-ouvert` dit au CSS laquelle des deux colonnes se voit sous
      1 024 px. Le JSX rend toujours les deux — un rendu conditionnel sur la
      largeur de la fenetre se trompe au premier redimensionnement — et c'est
      la requete media qui decide.
    */
    <div className="screen chat" data-ouvert={id ? 'true' : undefined}>
      <div className="chat__list">
        {rejoindreOuvert ? (
          <RejoindreUnGroupe onFermer={() => setRejoindreOuvert(false)} />
        ) : (
          <>
            {/* En arbre, comme sur le téléphone : la classe, puis ses matières
                (17/12). Dix « Mathématiques » à plat ne se distinguaient pas. */}
            {rangerGroupes(liste).map((ligne) => (
              <GroupeLigne
                key={ligne.groupe.id}
                ligne={ligne}
                actif={ligne.groupe.id === choisi}
                onOpen={() => navigate(`/messages/${ligne.groupe.id}`)}
              />
            ))}
            {eleve ? (
              <Button variant="ghost" onClick={() => setRejoindreOuvert(true)}>
                Rejoindre un autre groupe
              </Button>
            ) : null}
          </>
        )}
      </div>

      {choisi ? (
        <Fil
          key={choisi}
          groupe={liste.find((g) => g.id === choisi) ?? liste[0]}
          nom={nomComplet(liste.find((g) => g.id === choisi) ?? liste[0], liste)}
          onBack={() => navigate('/messages')}
          onLu={groupes.reload}
        />
      ) : null}
      {/* Au-dessus du champ d'envoi quand un fil est ouvert. */}
      {assistant(Boolean(choisi))}
    </div>
  )
}

function GroupeLigne({
  ligne,
  actif,
  onOpen,
}: {
  ligne: LigneDeGroupe
  actif: boolean
  onOpen: () => void
}) {
  const { groupe } = ligne
  return (
    <button
      type="button"
      className="rowitem"
      onClick={onOpen}
      aria-current={actif ? 'true' : undefined}
      style={{
        ...(ligne.profondeur === 1 ? { marginInlineStart: 'var(--espace-6)' } : {}),
        ...(actif
          ? { borderColor: 'var(--violette)', background: 'var(--violette-pale)' }
          : {}),
      }}
    >
      <Tile
        icon={iconeDe(groupe.kind)}
        tone={groupe.kind === 'COURSE' ? 'violette' : 'neutre'}
      />
      <span className="rowitem__body">
        <span className="rowitem__title">
          {ligne.nom}
          {ligne.nonLus > 0 ? (
            <>
              {' '}
              <Chip tone="violette">
                {ligne.nonLus > 9 ? '9+' : ligne.nonLus}
                <span className="sr-only"> non lus</span>
              </Chip>
            </>
          ) : null}
        </span>
        <span className="rowitem__sub">
          {groupe.lastBody ?? 'Aucun message pour l’instant'}
        </span>
      </span>
      {groupe.lastAt ? (
        <span className="rowitem__end micro">{relative(groupe.lastAt)}</span>
      ) : null}
    </button>
  )
}

/**
 * Un fil de discussion.
 *
 * Les messages arrivent par le haut (`before`) : une discussion se lit par le
 * bas, et l'on remonte. Cinquante à la fois — assez pour remplir un écran
 * deux fois, pas assez pour faire attendre sur un réseau lent.
 */
function Fil({
  groupe,
  nom,
  onBack,
  onLu,
}: {
  groupe: Groupe
  nom: string
  onBack: () => void
  onLu: () => void
}) {
  const { session } = useSession()
  const [messages, setMessages] = useState<MessageGroupe[]>()
  const [erreur, setErreur] = useState<string>()
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const bas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let vivant = true
    discussion
      .messages(groupe.id)
      .then((corps) => {
        if (!vivant) return
        setMessages(corps.messages)
        // Lu jusqu'au dernier message affiché (17/12) : la pastille de
        // non-lus s'éteint, ici et sur le téléphone.
        const dernier = Math.max(0, ...corps.messages.map((m) => m.seq ?? 0))
        if (dernier > 0 && groupe.unread > 0) {
          discussion.lu(groupe.id, dernier).then(onLu).catch(() => undefined)
        }
      })
      .catch((cause: unknown) => {
        if (vivant) {
          setErreur(
            cause instanceof Error ? cause.message : 'Les messages n’ont pas pu être lus. Réessayez.',
          )
        }
      })
    return () => {
      vivant = false
    }
  }, [groupe.id])

  // Au bas du fil à l'ouverture et après chaque envoi : une discussion
  // ouverte en haut demande de faire défiler avant de lire la dernière ligne,
  // qui est la seule qu'on venait lire.
  useEffect(() => {
    bas.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length])

  const envoyer = async (event: React.FormEvent) => {
    event.preventDefault()
    const corps = texte.trim()
    if (!corps || envoi) return

    setEnvoi(true)
    setErreur(undefined)
    try {
      const ecrit = await discussion.envoyer(groupe.id, corps)
      /*
       * La bulle est composée ici et non relue du serveur.
       *
       * La route ne rend que l'identifiant et l'heure — elle n'a pas à
       * renvoyer un message qu'on vient d'écrire. Sur une connexion lente,
       * attendre une relecture complète ferait disparaître le texte du champ
       * pendant deux secondes sans que rien apparaisse, et l'on réécrit.
       */
      setMessages((avant) => [
        ...(avant ?? []),
        {
          id: ecrit.id,
          groupId: groupe.id,
          authorId: session?.userId ?? '',
          authorName: session?.displayName ?? 'Moi',
          authorRole: session?.role ?? 'TEACHER',
          body: corps,
          sentAt: ecrit.sentAt,
        },
      ])
      setTexte('')
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Message non envoyé. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="chat__room">
      <header className="chat__head">
        {/* La fleche n'existe que sur un telephone, ou le fil a remplace la
            liste. Sur un ordinateur les deux sont visibles et elle ne menerait
            nulle part : c'est le CSS qui la retire. */}
        <button
          type="button"
          className="iconbtn chat__back"
          onClick={onBack}
          aria-label="Revenir aux discussions"
        >
          <Icon name="back" size={20} />
        </button>
        <Tile icon={iconeDe(groupe.kind)} size={18} />
        <div className="stack stack--tight" style={{ gap: 0 }}>
          <strong>{nom}</strong>
          <span className="faint micro">{sousTitre(groupe.kind)}</span>
        </div>
      </header>

      <div className="chat__thread">
        {messages === undefined ? (
          <Skeleton height={48} count={3} />
        ) : messages.length === 0 ? (
          <p className="faint small centered">
            Personne n’a encore écrit. Un premier message suffit souvent à
            lancer les questions.
          </p>
        ) : (
          messages.map((message) => {
            const mien = message.authorId === session?.userId
            return (
              <div
                key={message.id}
                className={`bubble${mien ? ' bubble--mine' : ''}`}
              >
                {/* Le nom de l'auteur seulement sur les messages des autres :
                    sur les siens, il est redondant avec la position. */}
                {mien ? null : (
                  <span className="bubble__author">{message.authorName}</span>
                )}
                {message.body}
                <span className="bubble__time">{relative(message.sentAt)}</span>
              </div>
            )
          })
        )}
        <div ref={bas} />
      </div>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <form className="chat__compose" onSubmit={envoyer}>
        <TextInput
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Écrire au groupe…"
          maxLength={2000}
          aria-label="Votre message"
        />
        {/*
          * L'attente se lit sur ce bouton-la aussi.
          *
          * C'est une icone avec son libelle cache : pendant l'envoi, seule
          * l'opacite changeait — ni mot a l'ecran, ni annonce. `occupe`
          * remplace l'icone par le mot et pose `aria-busy`.
          */}
        <Button
          type="submit"
          disabled={texte.trim() === ''}
          occupe={envoi}
          libelleOccupe="Envoi…"
        >
          <Icon name="send" size={18} />
          <span className="sr-only">Envoyer</span>
        </Button>
      </form>
    </section>
  )
}
