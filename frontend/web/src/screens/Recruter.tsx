import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { classe, serveurDisponible, type ProfesseurCree } from '../api/server'
import { numeroNational } from '../api/numero'
import { AppBar, Banner, Button, Chip } from '../components/ui'
import { MotDeChouette } from '../components/Chouette'

/**
 * Une école inscrit un de ses professeurs.
 *
 * --- Pourquoi le mot de passe s'affiche ----------------------------------
 *
 * Le lot demandait « le professeur reçoit ses identifiants **par
 * courriel** ». L'envoi existe, mais il n'est pas le chemin principal, et ce
 * n'est pas une facilité : beaucoup de professeurs guinéens n'ont pas
 * d'adresse, et ceux qui en ont une la consultent rarement.
 *
 * Un écran qui dirait « identifiants envoyés » et rien d'autre laisserait un
 * directeur devant un professeur qui ne recevra rien — et sans rattrapage,
 * puisque le mot de passe n'existe qu'une fois.
 *
 * --- Le même écran que sur le téléphone ----------------------------------
 *
 * Mêmes mots, même ordre, même règle d'affichage. Un directeur qui passe du
 * téléphone au site ne doit pas avoir à réapprendre : c'est la même
 * décision, prise au même endroit du produit.
 */
export function Recruter() {
  const naviguer = useNavigate()

  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [telephone, setTelephone] = useState('')
  const [courriel, setCourriel] = useState('')

  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [resultat, setResultat] = useState<ProfesseurCree>()

  const manque = (): string | undefined => {
    if (!prenom.trim()) return 'Indiquez son prénom.'
    if (!nom.trim()) return 'Indiquez son nom.'
    if (numeroNational(telephone).length !== 9) {
      return 'Le numéro compte neuf chiffres.'
    }
    if (courriel.trim() && !courriel.includes('@')) {
      return 'Cette adresse ne ressemble pas à un courriel.'
    }
    return undefined
  }

  const inscrire = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      setResultat(
        await classe.inscrireProfesseur({
          firstName: prenom.trim(),
          lastName: nom.trim(),
          phone: telephone.trim(),
          email: courriel.trim() || undefined,
        }),
      )
    } catch (cause) {
      // Le message du serveur plutôt qu'un message générique : « Ce numéro
      // appartient déjà à un compte qui n'est pas professeur » dit quoi
      // faire, « Une erreur est survenue » ne dit rien.
      setErreur(
        cause instanceof Error ? cause.message : 'L’inscription n’a pas abouti.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Recruter un professeur" onBack />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  if (resultat) {
    return (
      <>
        <AppBar title="Professeur inscrit" />
        <div className="screen stack">
          {resultat.motDePasse ? (
            <>
              {/* La consigne qui compte, en haut et avec son bouton (21/12) :
                  elle était en gris, sous les identifiants. */}
              <MotDeChouette
                pose="montre"
                action={
                  <Button
                    variant="ghost"
                    onClick={() =>
                      navigator.clipboard?.writeText(
                        `EduQuali — identifiant : ${resultat.identifiant}, ` +
                          `mot de passe : ${resultat.motDePasse}`,
                      )
                    }
                  >
                    Copier pour les lui transmettre
                  </Button>
                }
              >
                Le compte de {prenom.trim()} {nom.trim()} est créé, et son mot de
                passe ne s’affichera plus. Recopiez-le maintenant.
              </MotDeChouette>

              <div className="card stack stack--tight">
                <span className="muted small">Identifiant</span>
                <strong style={{ fontSize: '1.1rem' }}>
                  {resultat.identifiant}
                </strong>
                <span className="muted small">Mot de passe provisoire</span>
                <strong style={{ fontSize: '1.1rem' }}>
                  {resultat.motDePasse}
                </strong>
              </div>

              <p className="muted small">
                {resultat.courriel === 'parti'
                  ? 'Ses identifiants lui ont aussi été envoyés par courriel. ' +
                    'Transmettez-les-lui quand même : un courriel peut ne pas ' +
                    'arriver.'
                  : 'Aucun courriel n’est parti. Transmettez-lui ces ' +
                    'identifiants.'}
              </p>
            </>
          ) : (
            <>
              <Chip tone="violette">Professeur inscrit</Chip>
              <Banner tone="neutre">
              Ce professeur avait déjà un compte EduQuali. Il est maintenant
              rattaché à votre établissement, et garde ses identifiants
              habituels.
              </Banner>
            </>
          )}

          <Button onClick={() => naviguer(`/classe/${resultat.teacherId}`)}>
            Voir sa classe
          </Button>
        </div>
      </>
    )
  }

  const probleme = manque()

  return (
    <>
      <AppBar title="Recruter un professeur" onBack />
      <div className="screen stack">
        {/* Toute la page est un formulaire : rien d'autre ne s'y
            affiche. On borne quand meme par une section plutot que sur
            `.screen`, qui porte deja `max-width: var(--largeur-contenu)` — deux
            largeurs maximales sur un meme element se resolvent par
            l'ordre du fichier, et cet ordre n'est pas une intention. */}
        <section className="stack form-col">
          <p className="muted">
            Il recevra ses identifiants et pourra se connecter tout de suite.
          </p>

          <label className="field">
            <span className="field__label">Prénom</span>
            <input
              className="field__input"
              value={prenom}
              maxLength={80}
              onChange={(e) => setPrenom(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Nom</span>
            <input
              className="field__input"
              value={nom}
              maxLength={80}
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
            <span className="muted small">9 chiffres. C’est son identifiant.</span>
          </label>

          <label className="field">
            <span className="field__label">Courriel (facultatif)</span>
            <input
              className="field__input"
              value={courriel}
              type="email"
              maxLength={160}
              onChange={(e) => setCourriel(e.target.value)}
            />
            <span className="muted small">
              S’il en a un, ses identifiants lui sont aussi envoyés.
            </span>
          </label>

          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
          {probleme && !envoi ? <p className="muted small">{probleme}</p> : null}

          <Button onClick={inscrire} disabled={envoi || probleme != null}
            occupe={envoi}
            libelleOccupe="Inscription…"
          >
            Inscrire ce professeur
          </Button>
        </section>
      </div>
    </>
  )
}
