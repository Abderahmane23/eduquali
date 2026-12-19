import { useState } from 'react'

import { rapportDEcole, temoignages } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { Partager } from './Partager'
import { Banner, Button, Field, TextInput } from './ui'

/**
 * Le lien d'inscription d'une école, et son rapport (19/12).
 *
 * Tiré de la revue marketing : chaque visite d'école doit produire une suite.
 * Un lien propre à l'école, qui se suit ; puis un rapport simple — invités,
 * comptes activés, inscrits par le lien, séances tenues — à relire ensemble.
 */
export function LienDInscription() {
  const rapport = useAsync(() => rapportDEcole.lire(), [])
  const r = rapport.data
  if (!r) return null

  return (
    <section className="card stack stack--tight">
      <h2 className="carte-titre">Votre lien d’inscription</h2>
      <p className="muted small">
        Partagez-le à vos élèves et à leurs familles : vous voyez combien se
        sont inscrits par lui.
      </p>
      {r.lien ? (
        <Partager lien={r.lien} texte="Inscrivez-vous à notre établissement sur EduQuali :" />
      ) : null}
      <ul className="rapport">
        <li>
          <strong>{r.invites}</strong>
          <span className="muted small">invités</span>
        </li>
        <li>
          <strong>{r.actives}</strong>
          <span className="muted small">comptes activés</span>
        </li>
        <li>
          <strong>{r.inscritsParLien}</strong>
          <span className="muted small">inscrits par le lien</span>
        </li>
        <li>
          <strong>{r.seancesTenues30j}</strong>
          <span className="muted small">séances en 30 jours</span>
        </li>
      </ul>
    </section>
  )
}

/**
 * Votre avis (19/12) : un témoignage écrit par l'école elle-même, publié
 * seulement avec son accord. Rien n'est jamais rédigé à sa place.
 */
export function AvisDeLEcole() {
  const [texte, setTexte] = useState('')
  const [nom, setNom] = useState('')
  const [accord, setAccord] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [fait, setFait] = useState(false)
  const [erreur, setErreur] = useState<string>()

  if (fait) {
    return <Banner tone="violette">Merci, votre message est enregistré.</Banner>
  }

  const envoyer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await temoignages.envoyer({ texte: texte.trim(), nomAffiche: nom.trim() || undefined, accord })
      setFait(true)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Votre message n’a pas pu partir.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="card stack stack--tight">
      <h2 className="carte-titre">Votre avis</h2>
      <p className="muted small">
        Qu’est-ce qui a changé pour vos élèves et vos enseignants ?
      </p>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Field label="Votre message">
        <textarea
          className="field__input"
          rows={4}
          maxLength={1200}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
        />
      </Field>
      <Field label="Le nom à afficher (facultatif)">
        <TextInput value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} />
      </Field>
      <label className="row souvenir">
        <input type="checkbox" checked={accord} onChange={(e) => setAccord(e.target.checked)} />
        <span>J’accepte que ce message paraisse sur le site d’EduQuali</span>
      </label>
      <div className="gestes">
        <Button
          disabled={envoi || texte.trim().length < 20}
          occupe={envoi}
          libelleOccupe="Envoi…"
          onClick={() => void envoyer()}
        >
          Envoyer
        </Button>
      </div>
    </section>
  )
}
