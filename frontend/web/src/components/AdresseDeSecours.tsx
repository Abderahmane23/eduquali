import { useState } from 'react'

import { secours, serveurDisponible, type EtatDuSecours } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { Banner, Button, Card, Dialogue, Field, TextInput } from './ui'
import { MotDePasse } from './MotDePasse'

/**
 * L'adresse de secours : celle où part le code quand on oublie son mot de
 * passe.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * Tout l'écran. « Mot de passe oublié » écrivait à l'adresse du compte, et
 * aucun des 85 comptes n'en avait : personne ne pouvait en saisir une.
 *
 * --- Trois portes, un formulaire ----------------------------------------
 *
 *   * juste après l'inscription, une seule question ;
 *   * une carte sur l'accueil des comptes qui n'en ont pas ;
 *   * le profil, pour l'ajouter ou la changer.
 *
 * On continue d'entrer avec son numéro : cette adresse ne sert pas à se
 * connecter, et l'écran ne laisse pas croire le contraire.
 */
export function FormulaireSecours({
  etat,
  eleve,
  onFait,
  onPlusTard,
}: {
  etat: EtatDuSecours
  /** Pour un élève, l'adresse d'un parent fait aussi bien. */
  eleve?: boolean
  onFait: (adresse: string) => void
  /** Absent quand la question ne se remet pas à plus tard. */
  onPlusTard?: () => void
}) {
  const [adresse, setAdresse] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [code, setCode] = useState('')
  const [attendCode, setAttendCode] = useState(false)
  const [impossible, setImpossible] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const geste = async (action: () => Promise<void>) => {
    setOccupe(true)
    setErreur(undefined)
    try {
      await action()
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas abouti. Réessayez dans un instant.',
      )
    } finally {
      setOccupe(false)
    }
  }

  const envoyer = () =>
    geste(async () => {
      const { etat: suite } = await secours.demander(
        adresse,
        etat.motDePasseRequis ? motDePasse : undefined,
      )
      if (suite === 'envoye') {
        setAttendCode(true)
        setCode('')
        return
      }
      // Notre panne, pas la sienne : on le dit, et on ne retient personne.
      setImpossible(true)
    })

  const confirmer = () =>
    geste(async () => {
      const { adresse: masquee } = await secours.confirmer(code)
      onFait(masquee)
    })

  if (impossible) {
    return (
      <div className="stack">
        <Banner tone="attente">
          Le code n’a pas pu partir. Le problème vient de notre côté : vous
          pourrez ajouter votre adresse plus tard, depuis votre profil.
        </Banner>
        <div className="gestes">
          <Button variant="ghost" onClick={() => setImpossible(false)}>
            Réessayer
          </Button>
          <Button onClick={() => onFait('')}>Continuer</Button>
        </div>
      </div>
    )
  }

  if (attendCode) {
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void confirmer()
        }}
      >
        <p>
          Un code à six chiffres vient de partir vers{' '}
          <strong>{adresse.trim()}</strong>. Regardez aussi dans les courriers
          indésirables.
        </p>
        <Field label="Code reçu" error={erreur}>
          <TextInput
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Button
          type="submit"
          block
          disabled={code.length !== 6}
          occupe={occupe}
          libelleOccupe="Vérification…"
        >
          Confirmer mon adresse
        </Button>
        <Button
          variant="quiet"
          block
          onClick={() => {
            setAttendCode(false)
            setErreur(undefined)
          }}
        >
          Corriger l’adresse
        </Button>
      </form>
    )
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void envoyer()
      }}
    >
      <Field
        label="Adresse de courriel"
        hint={eleve ? 'La vôtre, ou celle d’un parent.' : undefined}
        error={etat.motDePasseRequis ? undefined : erreur}
      >
        <TextInput
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={160}
          placeholder="nom@gmail.com"
          value={adresse}
          onChange={(e) => setAdresse(e.target.value)}
        />
      </Field>
      {etat.motDePasseRequis ? (
        <Field
          label="Votre mot de passe actuel"
          hint="Pour vérifier que c’est bien vous."
          error={erreur}
        >
          <MotDePasse
            autoComplete="current-password"
            maxLength={128}
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
          />
        </Field>
      ) : null}
      <Button
        type="submit"
        block
        disabled={
          !adresse.includes('@') || (etat.motDePasseRequis && motDePasse === '')
        }
        occupe={occupe}
        libelleOccupe="Envoi…"
      >
        Recevoir mon code
      </Button>
      {onPlusTard ? (
        <Button variant="quiet" block onClick={onPlusTard}>
          Plus tard
        </Button>
      ) : null}
    </form>
  )
}

/** La carte de l'accueil. Rien à demander, rien à l'écran. */
export function CarteSecours({ eleve }: { eleve?: boolean }) {
  const lecture = useAsync(
    () => (serveurDisponible ? secours.lire() : Promise.resolve(undefined)),
    [],
  )
  const [ouvert, setOuvert] = useState(false)
  const [fermee, setFermee] = useState(false)
  const [faite, setFaite] = useState<string>()

  const etat = lecture.data
  if (faite) {
    return <Banner tone="violette">Adresse confirmée : {faite}</Banner>
  }
  // Une lecture en panne ne doit rien casser sur l'accueil.
  if (fermee || !etat?.rappel) return null

  return (
    <Card accent>
      <div className="stack stack--tight">
        <strong className="carte-titre">
          Et si vous oubliez votre mot de passe ?
        </strong>
        <p className="small">
          Ajoutez une adresse de secours : nous y enverrons le code pour en
          choisir un nouveau.
        </p>
        <div className="gestes">
          <Button variant="ghost" onClick={() => setOuvert(true)}>Ajouter une adresse</Button>
          {etat.obligatoire ? null : (
            <Button
              variant="quiet"
              onClick={() => {
                setFermee(true)
                // S'il se perd, la carte revient demain : le bon sens de
                // l'erreur.
                void secours.plusTard().catch(() => {})
              }}
            >
              Plus tard
            </Button>
          )}
        </div>
      </div>
      {ouvert ? (
        <Dialogue titre="Adresse de secours" onFermer={() => setOuvert(false)}>
          <FormulaireSecours
            etat={etat}
            eleve={eleve}
            onFait={(adresse) => {
              setOuvert(false)
              if (adresse) setFaite(adresse)
            }}
          />
        </Dialogue>
      ) : null}
    </Card>
  )
}

/** La ligne du profil : l'adresse masquée, et le geste pour la changer. */
export function SecoursDuProfil({ eleve }: { eleve?: boolean }) {
  const lecture = useAsync(
    () => (serveurDisponible ? secours.lire() : Promise.resolve(undefined)),
    [],
  )
  const [ouvert, setOuvert] = useState(false)
  const etat = lecture.data
  if (!etat || !etat.possible) return null

  return (
    <Card>
      <div className="row row--between">
        <div className="stack stack--tight">
          <strong>Adresse de secours</strong>
          <span className="muted small">
            {etat.adresse ?? 'Aucune : un mot de passe oublié ne pourrait pas être remplacé.'}
          </span>
        </div>
        <Button variant="ghost" onClick={() => setOuvert(true)}>
          {etat.adresse ? 'Changer' : 'Ajouter'}
        </Button>
      </div>
      {ouvert ? (
        <Dialogue titre="Adresse de secours" onFermer={() => setOuvert(false)}>
          <FormulaireSecours
            etat={etat}
            eleve={eleve}
            onFait={() => {
              setOuvert(false)
              lecture.reload()
            }}
          />
        </Dialogue>
      ) : null}
    </Card>
  )
}
