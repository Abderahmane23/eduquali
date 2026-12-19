import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { compte, serveurDisponible } from '../api/server'
import { useSession } from '../app/session'
import { Banner, Button, Card, Field, TextInput } from './ui'

/**
 * Corriger son nom, supprimer son compte (19/12).
 *
 * Ni l'un ni l'autre n'était possible : une faute de frappe à l'inscription
 * restait sur chaque reçu, et quitter EduQuali voulait dire nous écrire. Les
 * deux cartes sont repliées, comme le mot de passe : on n'y vient pas à
 * chaque visite.
 */
export function MonCompte() {
  if (!serveurDisponible) return null
  return (
    <>
      <CorrigerMonNom />
      <SupprimerMonCompte />
    </>
  )
}

function CorrigerMonNom() {
  const { session } = useSession()
  const [ouvert, setOuvert] = useState(false)
  const morceaux = (session?.displayName ?? '').split(' ')
  const [prenom, setPrenom] = useState(morceaux[0] ?? '')
  const [nom, setNom] = useState(morceaux.slice(1).join(' '))
  const [envoi, setEnvoi] = useState(false)
  const [etat, setEtat] = useState<{ ton: 'violette' | 'ko'; texte: string }>()

  const enregistrer = async (event: React.FormEvent) => {
    event.preventDefault()
    setEnvoi(true)
    setEtat(undefined)
    try {
      await compte.renommer(prenom.trim(), nom.trim())
      setOuvert(false)
      setEtat({
        ton: 'violette',
        texte: 'Votre nom est corrigé. Il s’affichera partout à votre prochaine connexion.',
      })
    } catch (cause) {
      setEtat({
        ton: 'ko',
        texte: cause instanceof Error ? cause.message : 'La correction n’a pas abouti.',
      })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>Mon nom</strong>
          {ouvert ? null : (
            <Button variant="ghost" onClick={() => setOuvert(true)}>
              Corriger
            </Button>
          )}
        </div>
        {etat ? <Banner tone={etat.ton}>{etat.texte}</Banner> : null}
        {ouvert ? (
          <form className="stack stack--tight" onSubmit={enregistrer}>
            <Field label="Prénom">
              <TextInput
                autoComplete="given-name"
                maxLength={60}
                value={prenom}
                onChange={(e) => setPrenom(e.target.value)}
              />
            </Field>
            <Field label="Nom">
              <TextInput
                autoComplete="family-name"
                maxLength={60}
                value={nom}
                onChange={(e) => setNom(e.target.value)}
              />
            </Field>
            <div className="row">
              <Button type="submit" disabled={envoi || prenom.trim() === ''}>
                {envoi ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setOuvert(false)}>
                Annuler
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </Card>
  )
}

function SupprimerMonCompte() {
  const { logout } = useSession()
  const navigate = useNavigate()
  const [ouvert, setOuvert] = useState(false)
  const [mot, setMot] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const supprimer = async (event: React.FormEvent) => {
    event.preventDefault()
    setEnvoi(true)
    setErreur(undefined)
    try {
      await compte.supprimer(mot)
      navigate('/', { replace: true })
      logout()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La demande n’a pas abouti.')
      setEnvoi(false)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>Supprimer mon compte</strong>
          {ouvert ? null : (
            <Button variant="ghost" onClick={() => setOuvert(true)}>
              Supprimer
            </Button>
          )}
        </div>
        {ouvert ? (
          <form className="stack stack--tight" onSubmit={supprimer}>
            <p className="muted small">
              Votre compte est fermé tout de suite et vos informations
              personnelles sont effacées sous trente jours. Les reçus de vos
              paiements sont gardés.
            </p>
            <Field label="Écrivez SUPPRIMER pour confirmer">
              <TextInput
                autoComplete="off"
                maxLength={20}
                value={mot}
                onChange={(e) => setMot(e.target.value)}
              />
            </Field>
            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
            <div className="row">
              <Button
                type="submit"
                variant="ghost"
                disabled={envoi || mot.trim().toUpperCase() !== 'SUPPRIMER'}
              >
                {envoi ? 'Envoi…' : 'Supprimer mon compte'}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setOuvert(false)}>
                Annuler
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </Card>
  )
}
