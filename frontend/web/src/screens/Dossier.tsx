import { useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../api'
import {
  dossier,
  dossierComplet,
  serveurDisponible,
  type Piece,
  type TypePiece,
} from '../api/server'
import type { Availability, Expérience } from '../api/types'
import { useSession } from '../app/session'
import { MotDeChouette } from '../components/Chouette'
import { Tile } from '../components/kit'
import {
  AppBar,
  Banner,
  Button,
  Chip,
  Field,
  Icon,
  Progress,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { differer, useEnAttente } from '../lib/annuler'

/**
 * Le dossier : les pièces qui font passer les pastilles au vert.
 *
 * --- Le défaut que cette page corrige -----------------------------------
 *
 * Sur le site, la fiche d'un professeur était en **lecture seule**. Les
 * quatre pastilles — identité, diplôme, compétence, expérience — ne pouvaient
 * passer au vert que depuis le téléphone, parce que c'était le seul endroit
 * d'où l'on pouvait déposer une pièce. Un professeur qui n'a pas
 * l'application restait non vérifié à vie.
 *
 * Et des professeurs vérifiés, c'est précisément ce que ce produit vend. Une
 * école qui compare deux candidats regarde ces pastilles ; un parent aussi.
 *
 * --- Ce que le dépôt ne fait pas ---------------------------------------
 *
 * Il ne vérifie rien. L'état passe à « reçu », pas à « vérifié » : la
 * vérification est un acte humain, et c'est elle qui allume la pastille.
 * L'écran le dit, parce qu'un professeur qui dépose son diplôme et voit
 * « reçu » se demanderait sinon ce qui manque encore.
 */

/** Ce qu'on demande, dans l'ordre où cela compte. */
const DEMANDES: {
  type: TypePiece
  titre: string
  pourquoi: string
  accept: string
}[] = [
  {
    type: 'DIPLOMA',
    titre: 'Votre diplôme',
    pourquoi:
      'C’est lui qui fait la différence quand un établissement compare deux candidats.',
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
  },
  {
    type: 'ID_FRONT',
    titre: 'Pièce d’identité — recto',
    pourquoi:
      'Elle confirme que vous êtes bien la personne du profil. Elle n’est jamais montrée aux familles.',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  },
  {
    type: 'ID_BACK',
    titre: 'Pièce d’identité — verso',
    pourquoi: 'Le verso porte la date de validité.',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  },
  {
    type: 'SELFIE',
    titre: 'Une photo de vous',
    pourquoi:
      'Comparée à la pièce d’identité. C’est aussi celle qui s’affiche sur votre fiche.',
    accept: 'image/jpeg,image/png,image/webp',
  },
  {
    type: 'CV',
    titre: 'Votre CV',
    pourquoi:
      'Facultatif, mais il raconte un parcours que quatre pastilles ne disent pas.',
    accept: 'application/pdf,image/jpeg,image/png',
  },
]

/**
 * Les quatre pièces attendues, telles que la chouette les nomme. Le CV est
 * facultatif : il ne compte pas dans « ce qui reste ».
 */
const ATTENDUES: [TypePiece, string][] = [
  ['DIPLOMA', 'votre diplôme'],
  ['ID_FRONT', 'le recto de la pièce d’identité'],
  ['ID_BACK', 'le verso de la pièce d’identité'],
  ['SELFIE', 'votre photo'],
]

/** Une pièce arrivée : reçue ou déjà vérifiée. */
const arrivee = (piece?: Piece) =>
  piece?.status === 'UPLOADED' || piece?.status === 'VERIFIED'

/** « a, b et c ». */
const enumerer = (noms: string[]) =>
  noms.length < 2
    ? noms.join('')
    : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`

const ETATS: Record<string, { texte: string; ton?: 'ok' | 'attente' }> = {
  PENDING_UPLOAD: { texte: 'envoi interrompu', ton: 'attente' },
  UPLOADED: { texte: 'reçu, en attente de vérification' },
  VERIFIED: { texte: 'vérifié', ton: 'ok' },
  REJECTED: { texte: 'refusé, à reprendre', ton: 'attente' },
}

export function Dossier() {
  const { session } = useSession()
  const pieces = useAsync(() => dossier.pieces(), [])
  // Arrivé ici parce qu'un document de l'inscription n'est pas parti (19/12).
  const depotEchoue = Boolean(
    (useLocation().state as { depotEchoue?: boolean } | null)?.depotEchoue,
  )
  const fiche = useAsync(
    () =>
      session?.teacherId
        ? api.teacher(session.teacherId)
        : Promise.resolve(null),
    [session?.teacherId],
  )

  const [deposees, setDeposees] = useState<Piece[]>([])
  const [erreur, setErreur] = useState<string>()
  const [enCours, setEnCours] = useState<TypePiece>()

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Mon dossier" onBack />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  // Les pièces lues au chargement, plus celles déposées depuis : recharger la
  // liste entière après chaque dépôt ferait clignoter la page sur une
  // connexion lente.
  //
  // La plus récente d'abord : le serveur rend ses pièces de la plus récente
  // à la plus ancienne, et prendre le dernier élément donnait la PLUS ANCIENNE. Un
  // diplôme refusé puis redéposé restait « refusé » au rechargement (16/12).
  const toutes = [...[...deposees].reverse(), ...(pieces.data?.documents ?? [])]
  const derniere = (type: TypePiece) => toutes.find((p) => p.type === type)

  const deposer = async (type: TypePiece, fichier: File) => {
    setEnCours(type)
    setErreur(undefined)
    try {
      const piece = await dossier.deposer(type, fichier)
      setDeposees((avant) => [...avant, piece])
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Le dépôt n’a pas abouti. Réessayez.',
      )
    } finally {
      setEnCours(undefined)
    }
  }

  const badges = fiche.data?.badges

  // Une seule chouette dans la page. Après un dépôt arrivé, elle dit ce qui
  // reste ; avant, elle dit le dépôt de l'inscription qui n'est pas parti.
  // Elle se tait quand un dépôt vient d'échouer : le bandeau rouge parle seul.
  const vientDArriver =
    !erreur && pieces.data != null && arrivee(deposees[deposees.length - 1])
  const manquantes = ATTENDUES.filter(([type]) => !arrivee(derniere(type)))
  const restantes = manquantes.map(([, nom]) => nom)
  // Une pièce refusée ou dont l'envoi s'est interrompu n'est pas « à
  // déposer » : elle est à reprendre.
  const aReprendre = manquantes.some(([type]) => derniere(type) !== undefined)

  return (
    <>
      <AppBar title="Mon dossier" onBack />
      {/* La progression et les pastilles a droite, les pieces a gauche :
          on depose en regardant ce qui manque encore. Empilees, il fallait
          remonter apres chaque depot pour savoir ou l'on en etait. */}
      <div className="screen stack stack--loose">
        {depotEchoue && deposees.length === 0 ? (
          <MotDeChouette pose="oups">
            Votre CV ou votre diplôme n’est pas parti. Déposez-le ci-dessous :
            vos autres réponses sont enregistrées.
          </MotDeChouette>
        ) : null}
        <div className="pagegrid">
        <aside className="pagegrid__aside">
        {fiche.data ? (
          <section className="card card--accent">
            <div className="stack stack--tight">
              <div className="row row--between">
                <strong>Profil complété à {fiche.data.completionRate} %</strong>
              </div>
              <Progress value={fiche.data.completionRate / 100} label="Profil complété" />
              <span className="small">
                {fiche.data.completionRate < 100
                  ? 'Un profil complet passe devant les autres dans les résultats, parce que les établissements filtrent sur ce qui est vérifié.'
                  : 'Votre dossier est complet. Il ne reste qu’à attendre la vérification.'}
              </span>
            </div>
          </section>
        ) : fiche.loading ? (
          <Skeleton height={96} count={1} />
        ) : null}

        {/*
          Ce que j'enseigne, et pourquoi c'est en tête du dossier.

          Une famille cherche par matière et par niveau. Sans cette
          déclaration, le professeur n'apparaît dans aucune recherche — il a
          beau avoir déposé son diplôme et passé le test, il est invisible.
          C'est donc la pièce la plus importante, et elle manquait.
        */}
        <section className="stack stack--tight">
          <h2 className="section-title">Ce que j’enseigne</h2>
          {fiche.data && fiche.data.subjects.length > 0 ? (
            <>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                {fiche.data.subjects.map((matiere) => (
                  <Chip key={matiere.id}>{matiere.name}</Chip>
                ))}
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                {fiche.data.levels.map((niveau) => (
                  <Chip key={niveau.id}>{niveau.name}</Chip>
                ))}
              </div>
            </>
          ) : (
            <Banner tone="attente">
              Vous n’apparaissez dans aucune recherche tant que vous n’avez
              pas déclaré vos matières et vos niveaux.
            </Banner>
          )}
          <Link className="btn btn--ghost btn--block" to="/profil/competences">
            {fiche.data && fiche.data.subjects.length > 0
              ? 'Modifier mes matières et niveaux'
              : 'Déclarer mes matières et niveaux'}
          </Link>
        </section>

        {badges ? (
          <section className="stack stack--tight">
            <h2 className="section-title">Ce qui est vérifié</h2>
            {(
              [
                ['Identité', badges.identity],
                ['Diplôme', badges.diploma],
                ['Compétence', badges.competency],
                ['Expérience', badges.experience],
              ] as [string, boolean][]
            ).map(([nom, acquis]) => (
              <div className="row small" key={nom}>
                <span
                  style={{
                    color: acquis ? 'var(--vert)' : 'var(--crayon)',
                  }}
                >
                  <Icon name={acquis ? 'check' : 'shield'} size={16} />
                </span>
                <span className={acquis ? '' : 'faint'}>{nom}</span>
              </div>
            ))}
            <p className="faint micro">
              La compétence s’obtient en passant un test, pas en déposant une
              pièce. L’expérience se vérifie auprès de l’établissement que vous avez déclaré.
            </p>
            {/* La porte du test (22/12) : la phrase du dessus l'annonçait, et
                aucun écran n'y menait. On n'y arrivait que par une notification. */}
            {badges.competency ? null : (
              <Link className="btn btn--ghost btn--block" to="/tests">
                Passer un test de compétence
              </Link>
            )}
          </section>
        ) : null}

        </aside>

        <div className="pagegrid__main">
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

        <section className="stack">
          <h2 className="section-title">Les pièces</h2>
          {vientDArriver ? (
            restantes.length === 0 ? (
              <MotDeChouette pose="chrono">
                Vos {ATTENDUES.length} pièces sont déposées.
                {/* Seules les pastilles encore éteintes sont annoncées. */}
                {badges?.identity && badges?.diploma
                  ? null
                  : badges?.identity
                    ? ' L’équipe les vérifie avant d’allumer la pastille Diplôme.'
                    : badges?.diploma
                      ? ' L’équipe les vérifie avant d’allumer la pastille Identité.'
                      : ' L’équipe les vérifie avant d’allumer les pastilles Identité et Diplôme.'}
              </MotDeChouette>
            ) : (
              <MotDeChouette pose="lit">
                Bien reçu.{' '}
                {restantes.length === 1
                  ? 'Il reste 1 pièce à déposer'
                  : `Il reste ${restantes.length} pièces à déposer`}
                {aReprendre ? ' ou à reprendre' : ''} : {enumerer(restantes)}.
              </MotDeChouette>
            )
          ) : null}
          {pieces.loading ? (
            <Skeleton height={96} count={3} />
          ) : (
            DEMANDES.map((demande) => (
              <Depot
                key={demande.type}
                demande={demande}
                piece={derniere(demande.type)}
                occupe={enCours === demande.type}
                onFichier={(fichier) => deposer(demande.type, fichier)}
              />
            ))
          )}
        </section>

        {/* Le reste du dossier, comme sur le téléphone (17/12). */}
        {fiche.data ? (
          <>
            <Disponibilite
              actuelle={fiche.data.availability}
              onChange={fiche.reload}
            />
            <Experiences liste={fiche.data.experiences} onChange={fiche.reload} />
            <FicheDiplome />
          </>
        ) : null}

        <p className="faint micro measure">
          Vos pièces ne sont jamais visibles par les familles ni par les
          établissements. Elles servent uniquement à la vérification, et le dépôt est
          privé — c’est la règle posée pour toutes les pièces d’identité du
          produit.
        </p>
        </div>
        </div>
      </div>
    </>
  )
}

function Disponibilite({
  actuelle,
  onChange,
}: {
  actuelle: Availability
  onChange: () => void
}) {
  const [etat, setEtat] = useState<Availability>(actuelle)
  const [aPartirDu, setAPartirDu] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [message, setMessage] = useState<{ ton: 'ok' | 'ko'; texte: string }>()

  const enregistrer = async () => {
    setEnvoi(true)
    setMessage(undefined)
    try {
      await dossierComplet.disponibilite(etat, aPartirDu || undefined)
      setMessage({ ton: 'ok', texte: 'Disponibilité enregistrée.' })
      onChange()
    } catch (cause) {
      setMessage({ ton: 'ko', texte: cause instanceof Error ? cause.message : 'Réessayez.' })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Disponibilité</h2>
      <Field label="Êtes-vous disponible pour un poste ?">
        <Select value={etat} onChange={(e) => setEtat(e.target.value as Availability)}>
          <option value="AVAILABLE">Disponible</option>
          <option value="AVAILABLE_SOON">Bientôt disponible</option>
          <option value="UNAVAILABLE">Indisponible</option>
        </Select>
      </Field>
      {etat === 'AVAILABLE_SOON' ? (
        <Field label="À partir du">
          <TextInput type="date" value={aPartirDu} onChange={(e) => setAPartirDu(e.target.value)} />
        </Field>
      ) : null}
      {message ? <Banner tone={message.ton === 'ok' ? 'violette' : 'ko'}>{message.texte}</Banner> : null}
      <Button variant="ghost" occupe={envoi} libelleOccupe="Enregistrement…" onClick={enregistrer}>
        Enregistrer
      </Button>
    </section>
  )
}

function Experiences({
  liste,
  onChange,
}: {
  liste: Expérience[]
  onChange: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [etablissement, setEtablissement] = useState('')
  const [poste, setPoste] = useState('')
  const [ville, setVille] = useState('')
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const ajouter = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await dossierComplet.ajouterExperience({
        institutionName: etablissement,
        position: poste,
        city: ville || undefined,
        startDate: debut,
        endDate: fin || undefined,
      })
      setOuvert(false)
      setEtablissement('')
      setPoste('')
      setVille('')
      setDebut('')
      setFin('')
      onChange()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }

  // Retirer : « Annuler » cinq secondes avant que le retrait parte (lot 6).
  const enAttente = useEnAttente()
  const retirer = (id: string) =>
    differer({
      cle: `experience:${id}`,
      texte: 'Expérience retirée du dossier.',
      faire: () => dossierComplet.retirerExperience(id),
      apres: onChange,
    })

  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Expérience</h2>
      {liste.length === 0 ? (
        <p className="muted small">
          Les établissements regardent où vous avez enseigné. Ajoutez vos postes.
        </p>
      ) : (
        liste.filter((x) => !enAttente(`experience:${x.id}`)).map((x) => (
          <div className="row row--between small" key={x.id}>
            <span>
              <strong>{x.position}</strong> · {x.institutionName}
              {x.city ? `, ${x.city}` : ''} · {x.startYear}
              {x.endYear ? `–${x.endYear}` : ' – aujourd’hui'}
              {x.verified ? ' · vérifiée' : ''}
            </span>
            <Button variant="quiet" onClick={() => retirer(x.id)}>
              Retirer
            </Button>
          </div>
        ))
      )}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {ouvert ? (
        <div className="stack stack--tight">
          <Field label="Établissement">
            <TextInput value={etablissement} maxLength={120} onChange={(e) => setEtablissement(e.target.value)} />
          </Field>
          <Field label="Poste">
            <TextInput value={poste} maxLength={120} placeholder="Professeur de mathématiques" onChange={(e) => setPoste(e.target.value)} />
          </Field>
          <Field label="Ville (facultatif)">
            <TextInput value={ville} maxLength={80} onChange={(e) => setVille(e.target.value)} />
          </Field>
          <Field label="Début">
            <TextInput type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
          </Field>
          <Field label="Fin (vide si c’est votre poste actuel)">
            <TextInput type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
          </Field>
          <Button
            disabled={!etablissement.trim() || !poste.trim() || !debut}
            occupe={envoi}
            libelleOccupe="Enregistrement…"
            onClick={ajouter}
          >
            Ajouter ce poste
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setOuvert(true)}>
          Ajouter une expérience
        </Button>
      )}
    </section>
  )
}

function FicheDiplome() {
  const [ouvert, setOuvert] = useState(false)
  const [type, setType] = useState('')
  const [etablissement, setEtablissement] = useState('')
  const [domaine, setDomaine] = useState('')
  const [annee, setAnnee] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [message, setMessage] = useState<{ ton: 'ok' | 'ko'; texte: string }>()

  const enregistrer = async () => {
    setEnvoi(true)
    setMessage(undefined)
    try {
      await dossierComplet.diplome({
        diplomaType: type,
        institutionName: etablissement,
        field: domaine || undefined,
        graduationYear: Number(annee),
      })
      setMessage({
        ton: 'ok',
        texte: 'Fiche enregistrée. Déposez aussi la copie du diplôme dans « Les pièces ».',
      })
      setOuvert(false)
    } catch (cause) {
      setMessage({ ton: 'ko', texte: cause instanceof Error ? cause.message : 'Réessayez.' })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Diplôme</h2>
      <p className="muted small">
        Le diplôme, l’établissement et l’année : c’est ce qu’on vérifie sur la copie.
      </p>
      {message ? <Banner tone={message.ton === 'ok' ? 'violette' : 'ko'}>{message.texte}</Banner> : null}
      {ouvert ? (
        <div className="stack stack--tight">
          <Field label="Diplôme">
            <TextInput value={type} maxLength={80} placeholder="Licence, Master, CAPES…" onChange={(e) => setType(e.target.value)} />
          </Field>
          <Field label="Établissement">
            <TextInput value={etablissement} maxLength={120} onChange={(e) => setEtablissement(e.target.value)} />
          </Field>
          <Field label="Domaine (facultatif)">
            <TextInput value={domaine} maxLength={120} placeholder="Mathématiques" onChange={(e) => setDomaine(e.target.value)} />
          </Field>
          <Field label="Année d’obtention">
            <TextInput type="number" inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value)} />
          </Field>
          <Button
            disabled={!type.trim() || !etablissement.trim() || !annee}
            occupe={envoi}
            libelleOccupe="Enregistrement…"
            onClick={enregistrer}
          >
            Enregistrer la fiche
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setOuvert(true)}>
          Renseigner mon diplôme
        </Button>
      )}
    </section>
  )
}

function Depot({
  demande,
  piece,
  occupe,
  onFichier,
}: {
  demande: { type: TypePiece; titre: string; pourquoi: string; accept: string }
  piece?: Piece
  occupe: boolean
  onFichier: (fichier: File) => void
}) {
  const champ = useRef<HTMLInputElement>(null)
  const etat = piece ? ETATS[piece.status] : undefined

  return (
    <div className="card">
      <div className="stack stack--tight">
        <div className="row">
          <Tile
            icon={demande.type === 'DIPLOMA' ? 'diploma' : 'file'}
            tone={piece?.status === 'VERIFIED' ? 'ok' : 'neutre'}
          />
          <div className="rowitem__body">
            <strong>{demande.titre}</strong>
            <span className="rowitem__sub">{demande.pourquoi}</span>
          </div>
          {etat ? <Chip tone={etat.ton}>{etat.texte}</Chip> : null}
        </div>

        {/* Pourquoi l'équipe l'a refusée (22/12) : sans le motif, on redépose
            la même photo. */}
        {piece?.status === 'REJECTED' && piece.motif ? (
          <Banner tone="attente">Refusée par l’équipe : {piece.motif}</Banner>
        ) : null}

        {/*
          Un `input[type=file]` caché derrière un bouton : le champ natif ne
          se met pas en forme, et son libellé « Choisir un fichier » est en
          anglais sur la moitié des navigateurs.
        */}
        <input
          ref={champ}
          type="file"
          accept={demande.accept}
          aria-label={demande.titre}
          className="sr-only"
          onChange={(event) => {
            const fichier = event.target.files?.[0]
            if (fichier) onFichier(fichier)
            // Remis à zéro : sans cela, redéposer le même fichier après un
            // échec ne déclenche aucun événement.
            event.target.value = ''
          }}
        />

        <button
          type="button"
          className="dropzone"
          onClick={() => champ.current?.click()}
          disabled={occupe}
        >
          <Icon name="upload" size={22} />
          <span className="small">
            {occupe
              ? 'Envoi en cours…'
              : piece
                ? 'Remplacer le fichier'
                : 'Choisir un fichier'}
          </span>
          <span className="faint micro">
            PDF ou photo, 12 Mo au maximum
          </span>
        </button>
      </div>
    </div>
  )
}
