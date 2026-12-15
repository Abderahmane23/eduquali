import { useEffect, useRef, useState, type FormEvent } from 'react'

import { LONGUEUR_MESSAGE, type MessageDeSalle } from '../lib/discussion'
import { Button, TextInput } from './ui'

/**
 * Le fil écrit d'un cours en direct.
 *
 * À côté de l'image sur un ordinateur, dessous sur un téléphone : il ne la
 * recouvre jamais, on vient voir ce que le professeur écrit au tableau.
 */
export function DiscussionDeSalle({
  fil,
  onEnvoyer,
}: {
  fil: MessageDeSalle[]
  onEnvoyer: (texte: string) => Promise<void>
}) {
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState<string>()
  const liste = useRef<HTMLOListElement>(null)
  // Collé au bas tant qu'on y est. Qui remonte lire n'est pas ramené de force.
  const auBas = useRef(true)

  useEffect(() => {
    const cible = liste.current
    if (cible && auBas.current) cible.scrollTop = cible.scrollHeight
  }, [fil])

  const envoyer = async (evenement: FormEvent) => {
    evenement.preventDefault()
    const propre = texte.trim()
    if (!propre) return
    setErreur(undefined)
    try {
      auBas.current = true
      await onEnvoyer(propre)
      setTexte('')
    } catch {
      // Le texte reste dans le champ : le retaper sur une ligne qui coupe est
      // la pire des punitions.
      setErreur('Le message n’est pas parti. Réessayez.')
    }
  }

  return (
    <section className="discussion" aria-label="Messages de la classe">
      <h2 className="carte-titre">Messages</h2>
      {fil.length === 0 ? (
        <p className="muted small discussion__vide">
          Toute la classe lit ce que vous écrivez ici. Les messages ne sont pas
          gardés après la séance.
        </p>
      ) : (
        <ol
          className="discussion__fil"
          ref={liste}
          role="log"
          aria-live="polite"
          tabIndex={0}
          aria-label="Le fil des messages"
          onScroll={(e) => {
            const c = e.currentTarget
            auBas.current = c.scrollHeight - c.scrollTop - c.clientHeight < 40
          }}
        >
          {fil.map((message) => (
            <li
              key={message.id}
              className={
                message.duProfesseur
                  ? 'discussion__message discussion__message--prof'
                  : 'discussion__message'
              }
            >
              <strong>
                {message.leMien ? 'Vous' : message.auteur}
                {message.duProfesseur && !message.leMien ? ' · professeur' : ''}
              </strong>
              <span>{message.texte}</span>
            </li>
          ))}
        </ol>
      )}
      {erreur ? (
        <p className="field__error" role="alert">
          {erreur}
        </p>
      ) : null}
      <form className="discussion__saisie" onSubmit={envoyer}>
        <label className="sr-only" htmlFor="message-de-salle">
          Votre message
        </label>
        <TextInput
          id="message-de-salle"
          value={texte}
          maxLength={LONGUEUR_MESSAGE}
          autoComplete="off"
          placeholder="Écrire à la classe…"
          onChange={(e) => setTexte(e.target.value)}
        />
        <Button type="submit" disabled={!texte.trim()}>
          Envoyer
        </Button>
      </form>
    </section>
  )
}
