import { useState } from 'react'
import { useParams } from 'react-router-dom'

import { classe, serveurDisponible } from '../api/server'
import { numeroNational } from '../api/numero'
import {
  AppBar,
  Banner,
  Button,
  Chip,
  EmptyState,
  Skeleton,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { AllerA } from '../components/ActionVide'

/**
 * La classe d'un professeur : qui en fait partie, et qui reste à inviter.
 *
 * --- Deux appelants, un seul écran ---------------------------------------
 *
 * Le professeur y arrive depuis son tableau de bord, l'école depuis la fiche
 * d'un de ses professeurs. C'est le même écran, parce que c'est la même
 * liste : la différence n'est pas dans ce qu'on voit, elle est dans
 * `added_by`, que le serveur garde.
 *
 * --- Pourquoi « invité » est un état visible ------------------------------
 *
 * En Guinée, un élève saisi n'a presque jamais de compte au moment où on le
 * saisit. Masquer la différence ferait croire à une classe de quinze alors
 * que trois seulement peuvent lire le groupe — et le professeur écrirait
 * dans le vide sans le savoir.
 */
export function Classe() {
  const { id = '' } = useParams<{ id: string }>()
  const eleves = useAsync(() => classe.eleves(id), [id])

  const [nom, setNom] = useState('')
  const [telephone, setTelephone] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [invitation, setInvitation] = useState<string>()

  const manque = (): string | undefined => {
    if (!nom.trim()) return 'Indiquez son nom.'
    if (numeroNational(telephone).length !== 9) {
      return 'Le numéro compte neuf chiffres.'
    }
    return undefined
  }

  const ajouter = async () => {
    setEnvoi(true)
    setErreur(undefined)
    setInvitation(undefined)
    try {
      const ajoute = await classe.ajouterEleve(id, {
        name: nom.trim(),
        phone: telephone.trim(),
      })
      setNom('')
      setTelephone('')
      eleves.reload()
      // L'invitation n'est proposée que quand elle sert : un élève déjà
      // inscrit n'a rien à recevoir.
      if (ajoute.status !== 'ACTIVE') setInvitation(ajoute.sms)
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'L’ajout n’a pas abouti.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="La classe" onBack />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  const liste = eleves.data?.students ?? []
  const probleme = manque()

  return (
    <>
      <AppBar title="La classe" onBack />
      <div className="screen stack">
        {/* Le groupe de saisie est borne a la largeur de lecture ; la
            liste des eleves, en dessous, garde la largeur de la page.
            Un champ etale sur 1120 px donne l'impression qu'on attend
            un paragraphe la ou l'on attend un nom. */}
        <section className="stack form-col">
          <h2 className="small">Ajouter un élève</h2>

          <label className="field">
            <span className="field__label">Nom de l’élève</span>
            <input
              className="field__input"
              value={nom}
              maxLength={120}
              onChange={(e) => setNom(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Numéro</span>
            <input
              className="field__input"
              value={telephone}
              inputMode="tel"
              maxLength={9}
              placeholder="620000101"
              onChange={(e) => setTelephone(e.target.value)}
            />
            <span className="muted small">
              C’est par lui qu’il rejoindra la classe.
            </span>
          </label>

          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          {probleme && !envoi ? <p className="muted small">{probleme}</p> : null}

          <Button onClick={ajouter} disabled={envoi || probleme != null}
            occupe={envoi}
            libelleOccupe="Ajout…"
          >
            Ajouter à la classe
          </Button>
        </section>

        {invitation ? (
          <div className="card stack stack--tight">
            <strong>Il n’a pas encore de compte</strong>
            <p className="muted small">
              Il rejoindra la classe dès qu’il s’inscrira avec ce numéro. Vous pouvez le lui dire :
            </p>
            <p>{invitation}</p>
            <Button
              variant="ghost"
              onClick={() => navigator.clipboard?.writeText(invitation)}
            >
              Copier le message
            </Button>
            <p className="muted small">
              EduQuali n’envoie pas encore de SMS : collez-le dans vos messages
              ou dans WhatsApp.
            </p>
          </div>
        ) : null}

        {eleves.loading ? (
          <Skeleton height={64} count={3} />
        ) : liste.length === 0 ? (
          <EmptyState
            title="Personne encore"
            description="Les élèves ajoutés à cette classe apparaîtront ici."
            action={<AllerA vers="/direct/nouveau">Programmer une séance</AllerA>}
          />
        ) : (
          <>
            <h2 className="small">
              {liste.length === 1 ? '1 élève' : `${liste.length} élèves`}
            </h2>
            {liste.map((eleve) => (
              <div key={eleve.id} className="card row row--between">
                <span className="stack stack--tight">
                  <strong>{eleve.name}</strong>
                  <span className="muted small">{eleve.phone}</span>
                </span>
                <Chip tone={eleve.inscrit ? 'violette' : 'neutre'}>
                  {eleve.inscrit ? 'Inscrit' : 'Invité'}
                </Chip>
              </div>
            ))}
          </>
        )}
      </div>
    </>
  )
}
