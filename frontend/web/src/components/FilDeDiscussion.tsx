import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Camera } from '@phosphor-icons/react/dist/csr/Camera'
import { FileText } from '@phosphor-icons/react/dist/csr/FileText'
import { Microphone } from '@phosphor-icons/react/dist/csr/Microphone'
import { PaperPlaneRight } from '@phosphor-icons/react/dist/csr/PaperPlaneRight'
import { Paperclip } from '@phosphor-icons/react/dist/csr/Paperclip'
import { Smiley } from '@phosphor-icons/react/dist/csr/Smiley'
import { Trash } from '@phosphor-icons/react/dist/csr/Trash'

import { discussion, type Groupe, type MessageGroupe, type PieceDeMessage, type TypeDePiece } from '../api/server'
import { useSession } from '../app/session'
import { Tile } from './kit'
import { Banner, Icon, Skeleton } from './ui'
import { iconeDe, sousTitre } from '../lib/groupes'

/**
 * Un fil de discussion (refait le 25/12).
 *
 * Demandes du propriétaire :
 *
 *   * « toujours préciser qui a envoyé, à quelle heure et quel type » : chaque
 *     bulle porte son auteur (« Vous » pour les siennes), l'heure exacte, et
 *     la nature d'une pièce (Photo, Message vocal, Fichier). Les jours sont
 *     séparés : « Aujourd'hui », « Hier », « lundi 23 décembre » ;
 *   * « comme sur WhatsApp » : l'emoji à gauche, puis le champ, l'épingle pour
 *     un fichier, l'appareil photo, et le micro tout à droite — remplacé par
 *     « Envoyer » dès qu'on écrit ;
 *   * un message se voit tout de suite (lot 1) : la bulle paraît au toucher,
 *     « Envoi… », puis l'heure ; en cas d'échec, « Non envoyé · Réessayer ».
 */
type Etat = 'envoi' | 'echec'

interface Bulle extends MessageGroupe {
  etat?: Etat
  /** Pour réessayer : ce qui était parti, gardé tel quel. */
  aRenvoyer?: { corps: string; fichier?: Blob; type?: TypeDePiece; nom?: string }
}

const ROLES: Record<string, string> = {
  TEACHER: 'Professeur',
  STUDENT: 'Élève',
  INSTITUTION: 'École',
  PARENT: 'Parent',
  ADMIN: 'Équipe EduQuali',
}

const TYPES: Record<TypeDePiece, string> = { IMAGE: 'Photo', AUDIO: 'Message vocal', FICHIER: 'Fichier' }

const EMOJIS = ['😀', '😂', '😊', '😍', '🙂', '😉', '🤔', '😅', '😮', '😢', '🙏', '👍', '👏', '🙌', '💪', '👋', '🤝', '🎉', '✅', '❌', '❤️', '🔥', '⭐', '💡', '📚', '📖', '✏️', '📝', '🧮', '🧪', '🎓', '🏫', '⏰', '📅', '🌍', '⚽']

export const heure = (iso: string) => {
  const d = new Date(iso)
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`
}

/** « Aujourd'hui », « Hier », « lundi 23 décembre ». */
export function jourDe(iso: string, maintenant = new Date()): string {
  const d = new Date(iso)
  const minuit = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const ecart = Math.round((minuit(maintenant) - minuit(d)) / 86_400_000)
  if (ecart === 0) return 'Aujourd’hui'
  if (ecart === 1) return 'Hier'
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== maintenant.getFullYear() ? { year: 'numeric' } : {}) })
}

/** Le texte d'une pièce sans mots : le téléphone, qui ne lit pas encore les pièces, l'affiche. */
export function texteDeLaPiece(type: TypeDePiece, nom?: string): string {
  return type === 'FICHIER' && nom ? `Fichier : ${nom}`.slice(0, 2000) : TYPES[type]
}

const taille = (octets: number | null) =>
  octets === null ? '' : octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} ko` : `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`

/** Une photo de téléphone, réduite avant l'envoi : 1 600 px au plus, en JPEG. */
async function reduire(fichier: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(fichier)
    const echelle = Math.min(1, 1600 / Math.max(image.width, image.height))
    if (echelle === 1 && fichier.size < 900_000) return fichier
    const toile = document.createElement('canvas')
    toile.width = Math.round(image.width * echelle)
    toile.height = Math.round(image.height * echelle)
    toile.getContext('2d')?.drawImage(image, 0, 0, toile.width, toile.height)
    const blob = await new Promise<Blob | null>((r) => toile.toBlob(r, 'image/jpeg', 0.82))
    return blob ?? fichier
  } catch {
    return fichier
  }
}

export function FilDeDiscussion({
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
  const [messages, setMessages] = useState<Bulle[]>()
  const [erreur, setErreur] = useState<string>()
  const bas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let vivant = true
    discussion
      .messages(groupe.id)
      .then((corps) => {
        if (!vivant) return
        setMessages(corps.messages)
        const dernier = Math.max(0, ...corps.messages.map((m) => m.seq ?? 0))
        if (dernier > 0 && groupe.unread > 0) discussion.lu(groupe.id, dernier).then(onLu).catch(() => undefined)
      })
      .catch((cause: unknown) => {
        if (vivant) setErreur(cause instanceof Error ? cause.message : 'Les messages n’ont pas pu être lus. Réessayez.')
      })
    return () => {
      vivant = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupe.id])

  useEffect(() => {
    bas.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length])

  /*
   * L'envoi, optimiste (lot 1) : la bulle d'abord, le serveur ensuite. Un
   * identifiant client accompagne le message : un nouvel essai après un délai
   * dépassé ne le doublera pas (0049).
   */
  const partir = async (local: Bulle) => {
    const { corps, fichier, type, nom: nomDuFichier } = local.aRenvoyer!
    const marquer = (suite: Partial<Bulle>) =>
      setMessages((liste) => (liste ?? []).map((m) => (m.id === local.id ? { ...m, ...suite } : m)))
    marquer({ etat: 'envoi' })
    try {
      const piece = fichier && type ? await discussion.deposer(groupe.id, fichier, type, nomDuFichier) : undefined
      const ecrit = await discussion.envoyer(groupe.id, corps, { piece, clientId: local.id })
      marquer({ id: ecrit.id, sentAt: ecrit.sentAt, etat: undefined, aRenvoyer: undefined })
    } catch {
      marquer({ etat: 'echec' })
    }
  }

  const envoyer = (corps: string, piece?: { fichier: Blob; type: TypeDePiece; nom?: string }) => {
    const id = crypto.randomUUID()
    const apercu: PieceDeMessage | null = piece
      ? { type: piece.type, nom: piece.nom ?? null, taille: piece.fichier.size, mime: piece.fichier.type, url: URL.createObjectURL(piece.fichier) }
      : null
    const local: Bulle = {
      id,
      groupId: groupe.id,
      authorId: session?.userId ?? '',
      authorName: session?.displayName ?? 'Vous',
      authorRole: session?.role ?? 'STUDENT',
      body: corps,
      sentAt: new Date().toISOString(),
      piece: apercu,
      etat: 'envoi',
      aRenvoyer: { corps, fichier: piece?.fichier, type: piece?.type, nom: piece?.nom },
    }
    setMessages((liste) => [...(liste ?? []), local])
    void partir(local)
  }

  // Les jours, pour les séparateurs.
  let jourPrecedent = ''

  return (
    <section className="chat__room">
      <header className="chat__head">
        <button type="button" className="iconbtn chat__back" onClick={onBack} aria-label="Revenir aux discussions">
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
          erreur ? null : <Skeleton height={48} count={3} />
        ) : messages.length === 0 ? (
          <p className="faint small centered">Personne n’a encore écrit. Un premier message suffit souvent à lancer les questions.</p>
        ) : (
          messages.map((message) => {
            const jour = jourDe(message.sentAt)
            const separateur = jour !== jourPrecedent ? <p className="chat__jour">{jour}</p> : null
            jourPrecedent = jour
            const mien = message.authorId === session?.userId
            return (
              <FragmentDeBulle key={message.id} separateur={separateur}>
                <div className={`bubble${mien ? ' bubble--mine' : ''}${message.etat === 'echec' ? ' bubble--echec' : ''}`}>
                  {/* Qui, toujours : le nom et le rôle pour les autres ; « Vous » pour
                      les siens, dit au lecteur d'écran mais caché à l'œil (27/12) — la
                      bulle violette à droite le dit déjà, comme sur WhatsApp. */}
                  <span className={mien ? 'bubble__author sr-only' : 'bubble__author'}>
                    {mien ? 'Vous' : message.authorName}
                    {mien ? null : <span className="bubble__role"> · {ROLES[message.authorRole] ?? ''}</span>}
                  </span>
                  {message.piece ? <Piece piece={message.piece} /> : null}
                  {message.piece && message.body === texteDeLaPiece(message.piece.type, message.piece.nom ?? undefined) ? null : (
                    <span className="bubble__texte">{message.body}</span>
                  )}
                  {/* Quand, et quoi : l'heure exacte, et la nature d'une pièce. */}
                  <span className="bubble__time">
                    {message.piece ? `${TYPES[message.piece.type]} · ` : ''}
                    {message.etat === 'envoi' ? 'Envoi…' : message.etat === 'echec' ? 'Non envoyé' : heure(message.sentAt)}
                  </span>
                  {message.etat === 'echec' ? (
                    <button type="button" className="bubble__reessayer" onClick={() => void partir(message)}>
                      Réessayer
                    </button>
                  ) : null}
                </div>
              </FragmentDeBulle>
            )
          })
        )}
        <div ref={bas} />
      </div>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Composer onEnvoyer={envoyer} />
    </section>
  )
}

function FragmentDeBulle({ separateur, children }: { separateur: ReactNode; children: ReactNode }) {
  return (
    <>
      {separateur}
      {children}
    </>
  )
}

function Piece({ piece }: { piece: PieceDeMessage }) {
  if (piece.type === 'IMAGE') {
    return (
      <a className="bubble__photo" href={piece.url} target="_blank" rel="noreferrer">
        <img src={piece.url} alt={piece.nom ?? 'Photo envoyée'} loading="lazy" />
      </a>
    )
  }
  if (piece.type === 'AUDIO') {
    return <audio className="bubble__audio" controls preload="none" src={piece.url} aria-label="Message vocal" />
  }
  return (
    <a className="bubble__fichier" href={piece.url} target="_blank" rel="noreferrer" download={piece.nom ?? undefined}>
      <FileText size={28} aria-hidden="true" />
      <span>
        <strong>{piece.nom ?? 'Fichier'}</strong>
        <span className="micro">{taille(piece.taille)}</span>
      </span>
    </a>
  )
}

/**
 * Le champ d'envoi, comme sur WhatsApp : l'emoji, le texte, l'épingle,
 * l'appareil photo, et le micro — remplacé par « Envoyer » dès qu'on écrit.
 */
function Composer({ onEnvoyer }: { onEnvoyer: (corps: string, piece?: { fichier: Blob; type: TypeDePiece; nom?: string }) => void }) {
  const [texte, setTexte] = useState('')
  const [emojis, setEmojis] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const champ = useRef<HTMLTextAreaElement>(null)
  const fichier = useRef<HTMLInputElement>(null)
  const photo = useRef<HTMLInputElement>(null)
  const ecrit = texte.trim() !== ''

  const soumettre = (ev?: FormEvent) => {
    ev?.preventDefault()
    if (!ecrit) return
    onEnvoyer(texte.trim())
    setTexte('')
    setEmojis(false)
  }

  const poserEmoji = (e: string) => {
    const zone = champ.current
    const debut = zone?.selectionStart ?? texte.length
    const fin = zone?.selectionEnd ?? texte.length
    setTexte(texte.slice(0, debut) + e + texte.slice(fin))
    requestAnimationFrame(() => {
      zone?.focus()
      zone?.setSelectionRange(debut + e.length, debut + e.length)
    })
  }

  const joindre = async (liste: FileList | null, type: TypeDePiece) => {
    const f = liste?.[0]
    if (!f) return
    setErreur(undefined)
    const max = type === 'FICHIER' ? 10 : 5
    const blob = type === 'IMAGE' ? await reduire(f) : f
    if (blob.size > max * 1024 * 1024) {
      setErreur(`Le fichier doit peser moins de ${max} Mo.`)
      return
    }
    // Le texte tapé part avec la pièce, comme légende.
    onEnvoyer(texte.trim() || texteDeLaPiece(type, f.name), { fichier: blob, type, nom: f.name })
    setTexte('')
  }

  return (
    <div className="chat__compose-zone">
      {emojis ? (
        <div className="chat__emojis" role="group" aria-label="Emojis">
          {EMOJIS.map((e) => (
            <button key={e} type="button" className="chat__emoji" onClick={() => poserEmoji(e)} aria-label={`Ajouter ${e}`}>
              {e}
            </button>
          ))}
        </div>
      ) : null}
      {erreur ? <p className="field__error chat__compose-erreur" role="alert">{erreur}</p> : null}
      <Enregistreur
        onEnvoyer={(blob) => onEnvoyer(texteDeLaPiece('AUDIO'), { fichier: blob, type: 'AUDIO', nom: 'Message vocal' })}
        onErreur={setErreur}
      >
        {(micro) => (
          <form className="chat__compose" onSubmit={soumettre}>
            <button type="button" className="chat__outil" aria-pressed={emojis} aria-label={emojis ? 'Fermer les emojis' : 'Ajouter un emoji'} onClick={() => setEmojis(!emojis)}>
              <Smiley size={24} aria-hidden="true" />
            </button>
            <textarea
              ref={champ}
              className="field__input chat__champ"
              rows={1}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              onKeyDown={(e) => {
                // Entrée envoie ; Maj + Entrée passe à la ligne.
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  soumettre()
                }
              }}
              placeholder="Écrire un message…"
              maxLength={2000}
              aria-label="Votre message"
            />
            <button type="button" className="chat__outil" aria-label="Joindre un fichier" onClick={() => fichier.current?.click()}>
              <Paperclip size={24} aria-hidden="true" />
            </button>
            <button type="button" className="chat__outil" aria-label="Envoyer une photo" onClick={() => photo.current?.click()}>
              <Camera size={24} aria-hidden="true" />
            </button>
            {ecrit ? (
              <button type="submit" className="chat__principal" aria-label="Envoyer">
                <PaperPlaneRight size={22} weight="fill" aria-hidden="true" />
              </button>
            ) : (
              micro
            )}
            <input
              ref={fichier}
              type="file"
              hidden
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,application/pdf"
              onChange={(e) => {
                void joindre(e.target.files, 'FICHIER')
                e.target.value = ''
              }}
            />
            <input
              ref={photo}
              type="file"
              hidden
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                void joindre(e.target.files, 'IMAGE')
                e.target.value = ''
              }}
            />
          </form>
        )}
      </Enregistreur>
    </div>
  )
}

/** Le type d'enregistrement que ce navigateur sait faire, et que le serveur accepte. */
function typeDAudio(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t))
}

const DUREE_MAX = 300

/**
 * Le message vocal : toucher le micro enregistre, « Envoyer » l'envoie,
 * la corbeille l'abandonne. Cinq minutes au plus.
 */
function Enregistreur({
  onEnvoyer,
  onErreur,
  children,
}: {
  onEnvoyer: (blob: Blob) => void
  onErreur: (message: string) => void
  children: (micro: ReactNode) => ReactNode
}) {
  const [duree, setDuree] = useState<number | null>(null)
  const enregistreur = useRef<MediaRecorder | null>(null)
  const morceaux = useRef<Blob[]>([])
  const garder = useRef(false)

  useEffect(() => {
    if (duree === null) return
    if (duree >= DUREE_MAX) {
      arreter(true)
      return
    }
    const t = window.setTimeout(() => setDuree((d) => (d === null ? null : d + 1)), 1000)
    return () => window.clearTimeout(t)
  }, [duree])

  // On quitte la page en enregistrant : le micro se coupe.
  useEffect(() => () => enregistreur.current?.stream.getTracks().forEach((p) => p.stop()), [])

  const commencer = async () => {
    const type = typeDAudio()
    if (!type || !navigator.mediaDevices?.getUserMedia) {
      onErreur('Ce navigateur ne sait pas enregistrer de message vocal.')
      return
    }
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true })
      const r = new MediaRecorder(flux, { mimeType: type })
      morceaux.current = []
      r.ondataavailable = (e) => e.data.size > 0 && morceaux.current.push(e.data)
      r.onstop = () => {
        flux.getTracks().forEach((p) => p.stop())
        if (garder.current && morceaux.current.length > 0) onEnvoyer(new Blob(morceaux.current, { type: type.split(';')[0] }))
        enregistreur.current = null
        setDuree(null)
      }
      enregistreur.current = r
      r.start()
      setDuree(0)
    } catch {
      onErreur('Le micro est refusé. Autorisez-le dans les réglages du navigateur pour envoyer un message vocal.')
    }
  }

  const arreter = (envoyer: boolean) => {
    garder.current = envoyer
    enregistreur.current?.stop()
  }

  if (duree !== null) {
    return (
      <div className="chat__compose chat__compose--micro" role="group" aria-label="Message vocal en cours">
        <button type="button" className="chat__outil" aria-label="Abandonner le message vocal" onClick={() => arreter(false)}>
          <Trash size={24} aria-hidden="true" />
        </button>
        <span className="chat__enregistre" aria-live="off">
          <span className="chat__voyant" aria-hidden="true" />
          {Math.floor(duree / 60)}:{String(duree % 60).padStart(2, '0')}
        </span>
        <button type="button" className="chat__principal" aria-label="Envoyer le message vocal" onClick={() => arreter(true)}>
          <PaperPlaneRight size={22} weight="fill" aria-hidden="true" />
        </button>
      </div>
    )
  }

  return children(
    <button type="button" className="chat__principal" aria-label="Enregistrer un message vocal" onClick={() => void commencer()}>
      <Microphone size={22} weight="fill" aria-hidden="true" />
    </button>,
  )
}
