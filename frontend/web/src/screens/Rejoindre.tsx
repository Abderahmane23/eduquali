import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { lienDeClasse } from '../api/server'
import { useSession } from '../app/session'
import { useCouleurDeMarque } from '../app/marque'
import { AllerA } from '../components/ActionVide'
import { Banner, Button, Field, Skeleton, TextInput } from '../components/ui'
import { useAsync } from '../lib/useAsync'

/** Le code d'une classe, gardé le temps de créer un compte (28/12). */
const CLE = 'rejoindre-apres-inscription'

export function codeARejoindre(): string | null {
  try {
    return window.localStorage.getItem(CLE)
  } catch {
    return null
  }
}

export function oublierLeCode() {
  try {
    window.localStorage.removeItem(CLE)
  } catch {
    // Rien à faire : le code ne servira plus.
  }
}

/**
 * Le lien d'une classe, vu de l'élève (28/12).
 *
 * Le principe du propriétaire : « l'établissement crée la classe et obtient
 * le lien ; il le partage ; les élèves sont redirigés sur une page pour
 * inscrire leurs informations ; l'établissement accepte ou refuse ».
 *
 * La page dit d'abord qui invite (l'école, la classe). Sans compte : créer son
 * compte élève, ou se connecter ; le code est gardé, et l'accueil ramène ici
 * après l'inscription. Avec un compte élève : son nom, un mot facultatif, et
 * « Envoyer ma demande ».
 */
export function Rejoindre() {
  const { code = '' } = useParams()
  const { session } = useSession()
  const navigate = useNavigate()
  const lecture = useAsync(() => lienDeClasse.lire(code), [code])
  const [nom, setNom] = useState(session?.displayName ?? '')
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [etat, setEtat] = useState<'en-attente' | 'accepte' | 'deja-dans-la-classe'>()
  const [erreur, setErreur] = useState<string>()
  // La marque de l'établissement (31/12) : le lien partagé est la première
  // chose que l'apprenant voit de lui. Avant les retours anticipés : un
  // crochet ne se pose jamais sous une condition.
  useCouleurDeMarque(lecture.data?.ecole.couleur)

  if (lecture.loading) {
    return (
      <div className="screen screen--narrow">
        <Skeleton height={140} count={2} />
      </div>
    )
  }
  if (lecture.error || !lecture.data) {
    return (
      <div className="screen screen--narrow stack">
        <div className="card vide-court">
          <p className="muted small">Ce lien n’existe pas, ou la classe a été supprimée. Demandez le bon lien à votre établissement.</p>
          <AllerA vers="/">Aller à l’accueil</AllerA>
        </div>
      </div>
    )
  }

  const { classe, ecole } = lecture.data
  const envoyer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      const reponse = await lienDeClasse.demander(code, { nom: nom.trim(), message: message.trim() || undefined })
      oublierLeCode()
      setEtat(reponse.etat)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'La demande n’est pas partie. Réessayez dans un instant.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="screen screen--narrow stack stack--loose">
      <section className="rejoindre" aria-labelledby="rejoindre-titre">
        {ecole.logo ? (
          <img className="rejoindre__logo" src={ecole.logo} alt={`Logo de ${ecole.nom}`} />
        ) : null}
        <p className="rejoindre__ecole">{[ecole.nom, ecole.ville].filter(Boolean).join(' · ')}</p>
        <h1 id="rejoindre-titre" className="rejoindre__titre">
          Rejoindre la classe {classe.nom}
        </h1>
        {classe.niveau ? <p className="muted">{classe.niveau}</p> : null}
      </section>

      {!session ? (
        <div className="card stack">
          <p>Créez votre compte élève, ou connectez-vous : votre demande partira ensuite à l’établissement.</p>
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                try {
                  window.localStorage.setItem(CLE, code)
                } catch {
                  // Sans mémoire : l'élève reviendra par le lien.
                }
                navigate('/inscription/eleve')
              }}
            >
              Créer mon compte élève
            </Button>
            <Button
              variant="ghost"
              onClick={() => navigate('/connexion', { state: { from: { pathname: `/rejoindre/${code}` } } })}
            >
              J’ai déjà un compte
            </Button>
          </div>
        </div>
      ) : session.role !== 'STUDENT' ? (
        <div className="card vide-court">
          <p className="muted small">Ce lien est réservé aux élèves. Vous êtes connecté avec un autre compte.</p>
          <AllerA vers="/" second>Aller à mon accueil</AllerA>
        </div>
      ) : etat ? (
        <div className="card vide-court">
          <p>
            {etat === 'en-attente'
              ? `Demande envoyée. ${ecole.nom || 'L’établissement'} vous répondra : vous recevrez une notification.`
              : etat === 'accepte'
                ? `Vous êtes dans la classe ${classe.nom}.`
                : `Vous êtes déjà dans la classe ${classe.nom}.`}
          </p>
          <AllerA vers={etat === 'en-attente' ? '/accueil' : '/mon-ecole'}>
            {etat === 'en-attente' ? 'Aller à mon accueil' : 'Voir mon école'}
          </AllerA>
        </div>
      ) : (
        <div className="card stack">
          <Field label="Votre nom et prénom">
            <TextInput value={nom} maxLength={120} onChange={(e) => setNom(e.target.value)} autoComplete="name" />
          </Field>
          <Field label="Un mot pour l’établissement" hint="Facultatif">
            <textarea
              className="field__input"
              rows={3}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Je suis en 10e année A depuis la rentrée."
            />
          </Field>
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          <Button block disabled={!nom.trim() || envoi} occupe={envoi} libelleOccupe="Envoi…" onClick={() => void envoyer()}>
            Envoyer ma demande
          </Button>
        </div>
      )}
    </div>
  )
}
