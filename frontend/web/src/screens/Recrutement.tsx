import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { api } from '../api'
import {
  ecole,
  serveurDisponible,
  type CandidatureRecue,
  type NouvelleOffre,
  type OffreDeLEcole,
  recrutement,
} from '../api/server'
import { EnteteRecrutement } from '../components/EnteteRecrutement'
import {
  Banner,
  Button,
  Card,
  Chip,
  Dialogue,
  EmptyState,
  Field,
  Icon,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { pluriel } from '../lib/ecole'
import { contractLabel } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { MotDeChouette } from '../components/Chouette'
import { SalonsEnCours } from './SalonRecrutement'

/*
 * Le recrutement d'une école : ses offres, et leurs candidats.
 *
 * --- Ce que ces écrans remplacent ---------------------------------------
 *
 * L'onglet « Offres » d'une école lui montrait les annonces des AUTRES
 * écoles, et sa fiche d'offre l'invitait à « postuler ». C'était l'écran d'un
 * professeur, servi à tout le monde. Et une école ne pouvait publier aucune
 * offre : la table existait, la route non.
 *
 * --- Une question par écran ---------------------------------------------
 *
 *   `/offres`        — qu'ai-je publié, et qui a répondu ?
 *   `/candidatures`  — à qui dois-je répondre ?
 *
 * --- Le formulaire est derrière son bouton -------------------------------
 *
 * On vient ici lire ses offres. Publier est un geste court — cinq champs —
 * qui s'ouvre, se fait et se referme.
 */

const CONTRATS: NouvelleOffre['contractType'][] = [
  'HOURLY',
  'FIXED_TERM',
  'PERMANENT',
  'INTERNSHIP',
]

/** L'état d'une offre, en un mot. */
function etatEnMots(status: OffreDeLEcole['status']): {
  mot: string
  tone: 'ok' | 'neutre' | 'attente'
} {
  if (status === 'PUBLISHED') return { mot: 'En ligne', tone: 'ok' }
  if (status === 'CLOSED') return { mot: 'Clôturée', tone: 'neutre' }
  return { mot: 'Brouillon', tone: 'attente' }
}

export function RecrutementEcole() {
  const navigate = useNavigate()
  const [publie, setPublie] = useState(false)
  // Le titre de l'offre qui vient de partir : la chouette le dit (21/12).
  const [enLigne, setEnLigne] = useState<string>()
  const offres = useAsync(
    () => (serveurDisponible ? ecole.offres() : Promise.resolve(undefined)),
    [],
  )

  const liste = offres.data?.offres ?? []
  const aTraiter = liste.reduce((total, o) => total + o.aTraiter, 0)

  return (
    <div className="screen stack stack--loose">
      <EnteteRecrutement aTraiter={aTraiter} />

      {/* À sa largeur, comme les autres boutons de page (19/12). */}
      <div className="gestes">
        <Button onClick={() => setPublie(true)}>Publier une offre</Button>
      </div>

      {enLigne ? (
        <MotDeChouette pose="bravo">
          Votre offre « {enLigne} » est en ligne. Les professeurs peuvent postuler.
        </MotDeChouette>
      ) : null}

      {offres.error ? <Banner tone="ko">{offres.error}</Banner> : null}

      {offres.loading ? (
        <Skeleton height={96} />
      ) : liste.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title="Aucune offre publiée"
          description="Publiez un poste : les professeurs de la matière le voient et postulent."
          action={<Button onClick={() => setPublie(true)}>Publier une offre</Button>}
        />
      ) : (
        <div className="stack grid-cards">
          {liste.map((offre) => (
            <CarteOffre
              key={offre.id}
              offre={offre}
              onOuvrir={() => navigate(`/offres/${offre.id}`)}
            />
          ))}
        </div>
      )}

      {publie ? (
        <Dialogue titre="Publier une offre" onFermer={() => setPublie(false)}>
          <FormulaireOffre
            onPubliee={(titre) => {
              setPublie(false)
              setEnLigne(titre)
              offres.reload()
            }}
          />
        </Dialogue>
      ) : null}
    </div>
  )
}

/** Le poste, son état, et le nombre de candidats. Rien d'autre. */
function CarteOffre({
  offre,
  onOuvrir,
}: {
  offre: OffreDeLEcole
  onOuvrir: () => void
}) {
  const etat = etatEnMots(offre.status)
  return (
    <Card onClick={onOuvrir}>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{offre.title}</strong>
          <Chip tone={etat.tone}>{etat.mot}</Chip>
        </div>
        <span className="muted small">
          {[offre.subject?.name, contractLabel(offre.contractType), offre.city]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <strong>
          {pluriel(offre.applicationCount, 'candidature', 'candidatures')}
          {offre.aTraiter > 0 ? ` · ${offre.aTraiter} à traiter` : ''}
        </strong>
      </div>
    </Card>
  )
}

function FormulaireOffre({ onPubliee }: { onPubliee: (titre: string) => void }) {
  const matieres = useAsync(() => api.subjects(), [])
  const [titre, setTitre] = useState('')
  const [matiere, setMatiere] = useState('')
  const [ville, setVille] = useState('')
  const [contrat, setContrat] = useState<NouvelleOffre['contractType']>('HOURLY')
  const [description, setDescription] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const complet =
    titre.trim().length >= 3 && matiere !== '' && ville.trim().length >= 2

  const publier = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.publierOffre({
        title: titre.trim(),
        subjectId: matiere,
        city: ville.trim(),
        contractType: contrat,
        description: description.trim() || undefined,
      })
      onPubliee(titre.trim())
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'L’offre n’a pas pu être publiée. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="stack">
      <Field label="Intitulé du poste" hint="« Professeur de mathématiques, Terminale »">
        <TextInput
          value={titre}
          maxLength={120}
          onChange={(e) => setTitre(e.target.value)}
        />
      </Field>

      <div className="champs">
        <Field label="Matière">
          <Select value={matiere} onChange={(e) => setMatiere(e.target.value)}>
            <option value="">Choisir</option>
            {(matieres.data ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Contrat">
          <Select
            value={contrat}
            onChange={(e) =>
              setContrat(e.target.value as NouvelleOffre['contractType'])
            }
          >
            {CONTRATS.map((code) => (
              <option key={code} value={code}>
                {contractLabel(code)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Ville">
        <TextInput
          value={ville}
          maxLength={60}
          onChange={(e) => setVille(e.target.value)}
        />
      </Field>

      <Field label="Description" hint="Facultatif">
        <textarea
          className="field__input"
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <Button
        block
        disabled={!complet || envoi}
        occupe={envoi}
        libelleOccupe="Publication…"
        onClick={publier}
      >
        Publier l’offre
      </Button>
    </div>
  )
}

/* ===========================================================================
 * Les candidatures reçues
 * ===========================================================================*/

/** Ce que l'école a répondu, ou ce qui l'attend. */
function reponseEnMots(status: string): {
  mot: string
  tone: 'ok' | 'neutre' | 'attente'
} {
  if (status === 'REJECTED') return { mot: 'Écartée', tone: 'neutre' }
  if (status === 'SENT' || status === 'VIEWED') {
    return { mot: 'À traiter', tone: 'attente' }
  }
  return { mot: 'Retenue', tone: 'ok' }
}

export function CandidaturesEcole() {
  const navigate = useNavigate()
  const lecture = useAsync(
    () => (serveurDisponible ? ecole.candidatures() : Promise.resolve(undefined)),
    [],
  )
  const [erreur, setErreur] = useState<string>()
  const [occupee, setOccupee] = useState<string>()

  const repondre = async (id: string, statut: 'SHORTLISTED' | 'REJECTED') => {
    setOccupee(id)
    setErreur(undefined)
    try {
      await ecole.repondre(id, statut)
      lecture.reload()
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La réponse n’a pas pu être enregistrée. Réessayez.',
      )
    } finally {
      setOccupee(undefined)
    }
  }

  const liste = lecture.data?.candidatures ?? []
  const aTraiter = liste.filter(
    (c) => c.status === 'SENT' || c.status === 'VIEWED',
  ).length

  return (
    <div className="screen stack stack--loose">
      <EnteteRecrutement aTraiter={aTraiter} />
      <SalonsEnCours />

      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {lecture.loading ? (
        <Skeleton height={96} />
      ) : liste.length === 0 ? (
        <EmptyState
          icon="clipboard"
          title="Aucune candidature pour l’instant"
          description="Elles arrivent ici dès qu’un professeur répond à l’une de vos offres."
          action={
            <Button variant="ghost" onClick={() => navigate('/offres')}>
              Voir mes offres
            </Button>
          }
        />
      ) : (
        /*
          Rangées par offre, les plus proches du poste d'abord (17/12),
          comme sur le téléphone : à plat et par date, on comparait deux
          candidats à des postes différents.
        */
        <div className="stack stack--loose">
          {parOffre(liste).map(({ offre, candidatures }) => (
            <section className="stack stack--tight" key={offre.id}>
              <h2 className="section-title">
                {offre.titre} · {candidatures.length} candidature
                {candidatures.length > 1 ? 's' : ''}
              </h2>
              <div className="stack grid-cards">
                {candidatures.map((candidature) => (
                  <CarteCandidature
                    key={candidature.id}
                    candidature={candidature}
                    occupee={occupee === candidature.id}
                    onProfil={() =>
                      navigate(`/professeurs/${candidature.professeur.id}`)
                    }
                    onRepondre={(statut) => repondre(candidature.id, statut)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** Les candidatures par offre ; dans une offre, le meilleur score d'abord. */
function parOffre(liste: CandidatureRecue[]) {
  const offres = new Map<string, { offre: CandidatureRecue['offre']; candidatures: CandidatureRecue[] }>()
  for (const c of liste) {
    const cle = c.offre.id
    if (!offres.has(cle)) offres.set(cle, { offre: c.offre, candidatures: [] })
    offres.get(cle)!.candidatures.push(c)
  }
  for (const groupe of offres.values()) {
    groupe.candidatures.sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
  }
  return [...offres.values()]
}

/**
 * Qui postule, à quoi, et les deux réponses.
 *
 * Le nom ouvre la fiche. Les deux réponses sont côte à côte, de même largeur,
 * toutes deux dites sans dureté : « Retenir » et « Écarter ». Une fois
 * donnée, la réponse remplace les boutons — on ne répond pas deux fois, et
 * l'écran le montre.
 *
 * Trois boutons, deux pastilles et une date tenaient dans cette carte : elle
 * garde ce qui sert à répondre.
 */
function CarteCandidature({
  candidature,
  occupee,
  onProfil,
  onRepondre,
}: {
  candidature: CandidatureRecue
  occupee: boolean
  onProfil: () => void
  onRepondre: (statut: 'SHORTLISTED' | 'REJECTED') => void
}) {
  const { professeur, offre } = candidature
  const reponse = reponseEnMots(candidature.status)
  const enAttente =
    candidature.status === 'SENT' || candidature.status === 'VIEWED'
  const verifie = verificationEnMots(professeur)

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <button type="button" className="titre-lien" onClick={onProfil}>
            {professeur.nom || 'Professeur'}
            <Icon name="chevron" size={16} />
          </button>
          {enAttente ? null : <Chip tone={reponse.tone}>{reponse.mot}</Chip>}
        </div>
        <span className="muted small">
          {[offre.titre, professeur.ville].filter(Boolean).join(' · ')}
        </span>
        {verifie ? <Chip tone="ok">{verifie}</Chip> : null}
        {typeof candidature.score === 'number' ? (
          <Chip tone={candidature.score >= 75 ? 'ok' : undefined}>
            {candidature.score} % de correspondance
          </Chip>
        ) : null}
        {enAttente ? (
          <div className="reponses">
            <Button
              variant="ghost"
              disabled={occupee}
              onClick={() => onRepondre('REJECTED')}
            >
              Écarter
            </Button>
            <Button disabled={occupee} onClick={() => onRepondre('SHORTLISTED')}>
              Retenir
            </Button>
          </div>
        ) : candidature.status === 'SHORTLISTED' ? (
          <Contacter candidatureId={candidature.id} />
        ) : null}
      </div>
    </Card>
  )
}

/**
 * Après « Retenir », la suite (17/12) : « Contacter » ouvre le salon de
 * recrutement, ou rend celui qui existe déjà. La fiche publique disait
 * « ouvrez l'application », et l'application gardait le salon pour elle.
 */
function Contacter({ candidatureId }: { candidatureId: string }) {
  const navigate = useNavigate()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const ouvrir = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      const { id } = await recrutement.contacter(candidatureId)
      navigate(`/recrutement/${id}`)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
      setEnvoi(false)
    }
  }
  return (
    <div className="stack stack--tight">
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Button occupe={envoi} libelleOccupe="Ouverture…" onClick={ouvrir}>
        Contacter
      </Button>
    </div>
  )
}

/** Ce qui a été contrôlé, en une seule pastille. Rien quand rien ne l'a été. */
function verificationEnMots(
  professeur: CandidatureRecue['professeur'],
): string | undefined {
  if (professeur.identiteVerifiee && professeur.diplomeVerifie) {
    return 'Identité et diplôme vérifiés'
  }
  if (professeur.diplomeVerifie) return 'Diplôme vérifié'
  if (professeur.identiteVerifiee) return 'Identité vérifiée'
  return undefined
}
