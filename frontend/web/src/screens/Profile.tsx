import { PhotoDuProfil } from '../components/PhotoDuProfil'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import {
  droits,
  ecole,
  motDePasse,
  revenus,
  serveurDisponible,
  rattachement,
} from '../api/server'
import { useSession } from '../app/session'
import {
  AppBar,
  Avatar,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Icon,
  Progress,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { gnf, RowItem } from '../components/kit'
import { SecoursDuProfil } from '../components/AdresseDeSecours'
import { MonCompte } from '../components/MonCompte'
import { applicationStatusLabel, availabilityLabel, duree, experienceLabel, institutionTypeLabel, relative } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { SalonsEnCours } from './SalonRecrutement'
import { AllerA } from '../components/ActionVide'
import { TuileIcone } from '../components/Kpi'

/** Profil public de l'enseignant (§15). */
/**
 * Profil, quel que soit le compte.
 *
 * L'ecran ne lisait que `session.teacherId` : un etablissement ou un parent
 * tombait donc sur « Profil indisponible », alors que son compte existait.
 * Chaque profil a maintenant sa vue, et toutes partagent la deconnexion.
 */
export function Profile() {
  const { session } = useSession()

  if (session?.role === 'INSTITUTION') return <InstitutionProfile />
  if (session?.role === 'STUDENT') return <EleveProfile />
  return <TeacherProfileView />
}

/**
 * Changer son mot de passe, commun aux trois profils.
 *
 * --- Ce qui a été demandé, et ce qui ne se peut pas ---------------------
 *
 * « Voir son mot de passe et le changer ici. » Le voir est impossible : le
 * serveur n'en garde qu'une empreinte, que personne ne sait relire — ni cet
 * écran, ni le support. Le rendre lisible voudrait dire le stocker en clair,
 * c'est-à-dire remplacer un inconfort par une fuite. Décision du 14/12 :
 * changer, pas voir.
 *
 * Ce qu'on peut offrir de plus proche, et qui répond au vrai besoin — « je
 * ne sais plus ce que j'ai tapé » : **voir ce qu'on tape**. Chaque champ a
 * son bouton « Afficher », et la carte dit en une phrase pourquoi l'actuel
 * n'est pas montré, au lieu de laisser chercher où il se cache.
 *
 * Repliée par défaut : on ne change pas son mot de passe à chaque visite, et
 * deux champs ouverts en permanence sur un profil invitent à y taper.
 */
function ChangerMotDePasse() {
  const [ouvert, setOuvert] = useState(false)
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [voirActuel, setVoirActuel] = useState(false)
  const [voirNouveau, setVoirNouveau] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [etat, setEtat] = useState<{ ton: 'violette' | 'ko'; texte: string }>()

  if (!serveurDisponible) return null

  const changer = async (event: React.FormEvent) => {
    event.preventDefault()
    setEnvoi(true)
    setEtat(undefined)
    try {
      await motDePasse.changer(actuel, nouveau)
      setActuel('')
      setNouveau('')
      setOuvert(false)
      // `Banner` n'a pas de ton « réussi » : la violette porte l'information.
      setEtat({ ton: 'violette', texte: 'Votre mot de passe est changé.' })
    } catch (cause) {
      setEtat({
        ton: 'ko',
        texte:
          cause instanceof Error
            ? cause.message
            : 'Le changement n’a pas abouti. Réessayez dans un instant.',
      })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>Mot de passe</strong>
          {ouvert ? null : (
            <Button variant="ghost" onClick={() => setOuvert(true)}>
              Changer
            </Button>
          )}
        </div>

        {etat ? <Banner tone={etat.ton}>{etat.texte}</Banner> : null}

        {ouvert ? (
          <form className="stack stack--tight" onSubmit={changer}>
            <p className="muted small">
              Votre mot de passe actuel ne peut pas être affiché : il est
              chiffré, et personne ne peut le lire, pas même nous. Vous pouvez en
              choisir un nouveau ici.
            </p>

            <Field label="Votre mot de passe actuel">
              <div className="motdepasse">
                <TextInput
                  type={voirActuel ? 'text' : 'password'}
                  autoComplete="current-password"
                  maxLength={128}
                  value={actuel}
                  onChange={(e) => setActuel(e.target.value)}
                />
                <button
                  type="button"
                  className="motdepasse__voir"
                  aria-pressed={voirActuel}
                  onClick={() => setVoirActuel((v) => !v)}
                >
                  {voirActuel ? 'Masquer' : 'Afficher'}
                </button>
              </div>
            </Field>

            <Field
              label="Votre nouveau mot de passe"
              hint="Huit caractères au moins."
            >
              <div className="motdepasse">
                <TextInput
                  type={voirNouveau ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={128}
                  value={nouveau}
                  onChange={(e) => setNouveau(e.target.value)}
                />
                <button
                  type="button"
                  className="motdepasse__voir"
                  aria-pressed={voirNouveau}
                  onClick={() => setVoirNouveau((v) => !v)}
                >
                  {voirNouveau ? 'Masquer' : 'Afficher'}
                </button>
              </div>
            </Field>

            <div className="row">
              <Button
                type="submit"
                disabled={actuel.length === 0 || nouveau.length < 8}
                occupe={envoi}
                libelleOccupe="Changement…"
              >
                Changer mon mot de passe
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  setOuvert(false)
                  setActuel('')
                  setNouveau('')
                }}
              >
                Annuler
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </Card>
  )
}

/** Bouton de sortie, commun aux trois profils. */
/** L'adresse de secours ; pour un élève, celle d'un parent fait aussi bien. */
function SecoursDuCompte() {
  const { session } = useSession()
  return <SecoursDuProfil eleve={session?.role === 'STUDENT'} />
}

/**
 * Le bas de chaque profil : nous joindre, les mentions, sortir.
 *
 * Les trois profils finissaient sur « Se déconnecter », et un compte ouvert
 * n'avait aucun chemin vers nous : les deux pages n'étaient liées que du pied
 * du site public, que l'on ne voit plus une fois connecté.
 */
function SignOut() {
  const { logout } = useSession()
  const navigate = useNavigate()

  return (
    <>
      <Card>
        <div className="lignes">
          <RowItem
            icon="chat"
            title="Nous joindre"
            onClick={() => navigate('/contact')}
          />
          <RowItem
            icon="file"
            title="Mentions légales et données personnelles"
            onClick={() => navigate('/mentions-legales')}
          />
        </div>
      </Card>
      <Button
        variant="ghost"
        block
        onClick={() => {
          navigate('/', { replace: true })
          logout()
        }}
      >
        Se déconnecter
      </Button>
    </>
  )
}

/**
 * Modifier le profil de l'établissement (17/12) : il était en lecture seule.
 * Le nom, le type, la ville et la description ; la vérification ne bouge pas.
 */
function ModifierEtablissement({
  actuel,
  onFait,
}: {
  actuel: {
    name: string
    type: string
    city: string
    description: string
    address: string
    phone: string
    website: string
  }
  onFait: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [valeurs, setValeurs] = useState(actuel)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  if (!ouvert) {
    return (
      <Button variant="ghost" onClick={() => setOuvert(true)}>
        Modifier le profil de l’établissement
      </Button>
    )
  }
  const enregistrer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.modifierProfil(valeurs)
      setOuvert(false)
      onFait()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }
  return (
    <Card>
      <div className="stack stack--tight">
        <Field label="Nom">
          <TextInput value={valeurs.name} maxLength={120} onChange={(e) => setValeurs({ ...valeurs, name: e.target.value })} />
        </Field>
        <Field label="Type">
          <Select value={valeurs.type} onChange={(e) => setValeurs({ ...valeurs, type: e.target.value })}>
            {['SCHOOL', 'HIGH_SCHOOL', 'UNIVERSITY', 'INSTITUTE', 'TRAINING_CENTER', 'OTHER'].map((t) => (
              <option key={t} value={t}>
                {institutionTypeLabel(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ville">
          <TextInput value={valeurs.city} maxLength={80} onChange={(e) => setValeurs({ ...valeurs, city: e.target.value })} />
        </Field>
        <Field label="Description">
          <textarea
            className="field__input"
            rows={4}
            maxLength={1000}
            value={valeurs.description}
            onChange={(e) => setValeurs({ ...valeurs, description: e.target.value })}
          />
        </Field>
        {/* L'adresse, le téléphone et le site (29/12, lot 4). */}
        <Field label="Adresse">
          <TextInput value={valeurs.address} maxLength={200} onChange={(e) => setValeurs({ ...valeurs, address: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <TextInput inputMode="tel" value={valeurs.phone} maxLength={30} onChange={(e) => setValeurs({ ...valeurs, phone: e.target.value })} />
        </Field>
        <Field label="Site web">
          <TextInput inputMode="url" value={valeurs.website} maxLength={200} placeholder="www.votre-ecole.com" onChange={(e) => setValeurs({ ...valeurs, website: e.target.value })} />
        </Field>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <Button occupe={envoi} libelleOccupe="Enregistrement…" onClick={enregistrer}>
          Enregistrer
        </Button>
        <Button variant="quiet" onClick={() => setOuvert(false)}>
          Annuler
        </Button>
      </div>
    </Card>
  )
}

function InstitutionProfile() {
  const { session } = useSession()
  const navigate = useNavigate()
  const schools = useAsync(() => api.institutions(), [])
  const mine = (schools.data ?? []).find((s) => s.id === session?.institutionId)

  return (
    <>
      <AppBar title="Mon établissement" />
      <div className="screen stack stack--loose">
        {schools.loading ? (
          <Skeleton height={64} count={3} />
        ) : (
          <>
            <Card>
              <div className="stack stack--tight">
                <strong className="carte-titre">
                  {mine?.name ?? session?.displayName}
                </strong>
                <span className="muted small">
                  {[
                    mine ? institutionTypeLabel(mine.type) : 'Établissement',
                    mine?.city,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {mine?.verified ? (
                  <Chip tone="ok">Établissement vérifié</Chip>
                ) : null}
              </div>
            </Card>

            {mine && !mine.verified ? (
              <Banner tone="attente">
                Votre établissement est en cours de vérification. Vous pouvez
                déjà publier une offre.
              </Banner>
            ) : null}

            {mine?.description ? (
              <p className="muted small">{mine.description}</p>
            ) : null}

            {mine ? (
              <ModifierEtablissement
                actuel={{
                  name: mine.name,
                  type: mine.type,
                  city: mine.city ?? '',
                  description: mine.description ?? '',
                  address: mine.address ?? '',
                  phone: mine.phone ?? '',
                  website: mine.website ?? '',
                }}
                onFait={schools.reload}
              />
            ) : null}
          </>
        )}

        {/*
          L'abonnement et la visibilité (19/12) : ils vivaient dans une carte
          « Établissement » de la page des classes, retirée à la demande du
          propriétaire. Ils restent à deux gestes : chacun ouvre son
          dialogue, sur la page des classes, où il est écrit.
        */}
        <Card>
          <div className="lignes">
            <RowItem
              icon="wallet"
              title="Abonnement"
              onClick={() =>
                navigate('/configuration', { state: { ouvrir: 'abonnement' } })
              }
            />
            <RowItem
              icon="shield"
              title="Visibilité de l’établissement"
              onClick={() =>
                navigate('/configuration', { state: { ouvrir: 'visibilite' } })
              }
            />
            {/* La marque blanche (31/12). */}
            <RowItem
              icon="sparkle"
              title="Votre logo et vos couleurs"
              onClick={() =>
                navigate('/configuration', { state: { ouvrir: 'marque' } })
              }
            />
          </div>
        </Card>

        <ChangerMotDePasse />
        <SecoursDuCompte />
        <MonCompte />
        <SignOut />
      </div>
    </>
  )
}

/**
 * Le profil d'un élève.
 *
 * =========================================================================
 * « Parent d'élève », et une liste d'enfants à remplir (06/11)
 * =========================================================================
 *
 * Cette vue s'appelait `ParentProfile`, et un compte `STUDENT` y tombait :
 * l'élève lisait son propre nom surmonté de « Parent d'élève », puis une
 * section « Mes enfants » vide qui l'invitait à en ajouter un.
 *
 * Le modèle parent a été retiré le 30/10 — base migrée, téléphone refait —
 * mais cet écran-ci est resté. Rien ne levait : c'est une section vide, et
 * une section vide ressemble à une section qui attend.
 *
 * Il n'y a plus de section à la place. La classe de l'élève n'est pas dans
 * la session (`Session` ne porte ni `levelId` ni `levelName`), et inventer
 * un appel pour remplir le vide coûterait un aller-retour pour une ligne.
 */
function EleveProfile() {
  const { session } = useSession()

  return (
    <>
      <AppBar title="Mon profil" />
      <div className="screen stack stack--loose">
        <div>
          <strong>{session?.displayName}</strong>
          <div className="muted small">Élève</div>
        </div>
        {/* Compte personnel ou rattaché à une école (28/12). */}
        <Rattachement role="STUDENT" />

        <TempsDeCours />

        <ChangerMotDePasse />
        <SecoursDuCompte />
        <MonCompte />
        <SignOut />
      </div>
    </>
  )
}

/**
 * « Temps de cours cette semaine ».
 *
 * Le chiffre qui dit à l'élève si sa semaine a servi. Il ne demande pas un
 * tableau de bord : il demande combien de temps il a suivi, et une réponse en
 * une ligne vaut mieux qu'un graphique qu'il n'ouvrira pas.
 *
 * Les minutes sont comptées par le serveur de visioconférence, jamais déclarées
 * par un client — un onglet fermé n'envoie pas de départ, et un élève qui
 * voudrait faire croire qu'il suit le cours n'aurait qu'à mentir une fois.
 *
 * Rien ne s'affiche tant qu'il n'y a rien à montrer : une semaine à zéro sur le
 * profil de quelqu'un qui vient de s'inscrire se lit comme un reproche.
 */
function TempsDeCours() {
  const resume = useAsync(() => api.studyMinutes(), [])

  if (resume.loading || !resume.data || resume.data.totalMinutes === 0) {
    return null
  }

  const { totalMinutes, sessions, perChild, perSubject } = resume.data

  return (
    <section className="stack stack--tight">
      <h3 className="section-title">Cette semaine</h3>
      <Card accent>
        <div className="stack stack--tight">
          <div>
            <strong className="chiffre">{duree(totalMinutes)}</strong>
            <div className="muted small">
              de cours en direct, sur {sessions} séance{sessions > 1 ? 's' : ''}
            </div>
          </div>

          {/* Par enfant d'abord : c'est la question posée. La matière vient
              ensuite, et répond à « sur quoi ? ». */}
          {perChild.length > 1 ? (
            <ul className="liste-nue small">
              {perChild.map((ligne) => (
                <li className="row row--between" key={ligne.childName}>
                  <span>{ligne.childName}</span>
                  <span className="muted">{duree(ligne.minutes)}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {perSubject.length > 0 ? (
            <div className="row" style={{ gap: 'var(--espace-1)', flexWrap: 'wrap' }}>
              {perSubject.map((ligne) => (
                <Chip key={ligne.subjectName}>
                  {ligne.subjectName} · {duree(ligne.minutes)}
                </Chip>
              ))}
            </div>
          ) : null}
        </div>
      </Card>
    </section>
  )
}

/** « 45 min », « 3 h 30 ». */

function TeacherProfileView() {
  const { session } = useSession()
  const profile = useAsync(
    () => (session?.teacherId ? api.teacher(session.teacherId) : Promise.resolve(null)),
    [session?.teacherId],
  )

  if (profile.loading) {
    return (
      <>
        <AppBar title="Mon profil" />
        <div className="screen">
          <Skeleton height={64} count={4} />
        </div>
      </>
    )
  }

  const me = profile.data
  if (!me) {
    return (
      <>
        <AppBar title="Mon profil" />
        <div className="screen stack stack--loose">
          <EmptyState
            title="Profil incomplet"
            description="Ajoutez votre matière, votre niveau et une photo : c’est ce que les familles regardent d’abord."
            action={<AllerA vers="/profil/completer">Compléter mon profil</AllerA>}
          />
          <ChangerMotDePasse />
          <SecoursDuCompte />
        <MonCompte />
        <SignOut />
        </div>
      </>
    )
  }

  const badges: [string, boolean][] = [
    ['Identité vérifiée', me.badges.identity],
    ['Diplôme vérifié', me.badges.diploma],
    ['Compétence certifiée', me.badges.competency],
    ['Expérience vérifiée', me.badges.experience],
  ]

  return (
    <>
      <AppBar title="Mon profil" />
      <div className="screen stack stack--loose">
        <RappelDossier badges={me.badges} />
        <div className="row">
          <Avatar first={me.firstName} last={me.lastName} src={me.photoUrl} />
          <div>
            <strong>{me.fullName}</strong>
            <div className="muted small">{me.headline}</div>
            <div className="row faint micro" style={{ gap: 'var(--espace-1)' }}>
              <Icon name="place" size={12} />
              {me.city}
            </div>
          </div>
        </div>
        {/* La photo, et le choix de la montrer (lot 9). */}
        <PhotoDuProfil />
        {/* Compte personnel ou rattaché à un établissement (28/12). */}
        <Rattachement role="TEACHER" />

        {me.completionRate < 100 ? (
          <Card accent>
            <div className="stack stack--tight">
              <div className="row row--between">
                <strong>Profil complété à {me.completionRate} %</strong>
              </div>
              <Progress value={me.completionRate / 100} label="Profil complété" />
              <span className="small">
                Continuez pour être visible par les établissements.
              </span>
            </div>
          </Card>
        ) : null}

        <section className="stack stack--tight">
          <h3 className="section-title">Vérification</h3>
          {badges.map(([label, done]) => (
            <div className="row small" key={label}>
              <span style={{ color: done ? 'var(--vert)' : 'var(--crayon)' }}>
                <Icon name={done ? 'check' : 'shield'} size={16} />
              </span>
              <span className={done ? '' : 'faint'}>{label}</span>
            </div>
          ))}
        </section>

        {me.certifications.length > 0 ? (
          <section className="stack stack--tight">
            <h3 className="section-title">Certifications</h3>
            {me.certifications.map((cert) => (
              <Card key={cert.id}>
                <div className="row row--between">
                  <span>
                    <strong>{cert.subject.name}</strong>
                    <span className="muted"> — {cert.level.name}</span>
                  </span>
                  <Chip tone="ok">{cert.score} %</Chip>
                </div>
              </Card>
            ))}
          </section>
        ) : null}

        <section className="stack stack--tight">
          <h3 className="section-title">Expérience</h3>
          <span className="muted small">
            {experienceLabel(me.yearsExperience)} ·{' '}
            {availabilityLabel(me.availability)}
          </span>
          {me.experiences.map((exp) => (
            <Card key={exp.id}>
              <div className="stack stack--tight">
                <strong>{exp.position}</strong>
                <span className="muted small">{exp.institutionName}</span>
                <span className="faint micro">
                  {exp.startYear} – {exp.endYear ?? 'aujourd’hui'}
                  {exp.verified ? ' · vérifiée' : ''}
                </span>
              </div>
            </Card>
          ))}
        </section>

        <RetirerDesFonds />

        <ChangerMotDePasse />
        <SecoursDuCompte />
        <MonCompte />
        <SignOut />
      </div>
    </>
  )
}

/**
 * « Retirer des fonds ».
 *
 * --- Pourquoi au profil, et pas ailleurs --------------------------------
 *
 * L'onglet « Revenus » est parti de la barre le 28/10. Les chiffres se
 * lisent au tableau de bord — ils s'observent — et le geste vit ici, à
 * cóté du compte qui reçoit l'argent : sortir de l'argent, c'est un geste de
 * compte, pas un geste de travail.
 *
 * --- Le montant est dans le bouton --------------------------------------
 *
 * Et c'est la seule chose qui compte dans ce bloc. Un bouton « Retirer des
 * fonds » seul oblige à ouvrir la page pour savoir s'il y a de quoi ; avec
 * la somme, la question est répondue avant le clic. C'est la règle maison
 * pour tout ce qui déplace de l'argent, et elle coûte ici un appel de plus.
 *
 * --- Les trois états, et le quatrième qui n'en est pas un ---------------
 *
 * Une demande en cours, un solde sous le minimum, un solde retirable : trois
 * phrases différentes, parce qu'un bouton gris sans raison visible est la
 * façon la plus sûre de faire croire à une panne.
 *
 * Le quatrième est l'échec de lecture. On n'affiche alors **rien** plutôt
 * qu'un « 0 GNF » : zéro est une réponse, et ce serait la mauvaise. La page
 * reste atteignable par le lien du tableau de bord, qui ne dépend pas de cet
 * appel.
 */
function RetirerDesFonds() {
  const etat = useAsync(
    () => (serveurDisponible ? revenus.lire() : Promise.resolve(undefined)),
    [],
  )

  const argent = etat.data
  if (!argent) return null

  const enAttente = argent.payouts.find(
    (r) => r.status === 'REQUESTED' || r.status === 'APPROVED',
  )

  return (
    <section className="stack stack--tight">
      <h3 className="section-title">Mon argent</h3>

      {enAttente ? (
        <>
          <span className="muted small">
            Une demande de {gnf(enAttente.amount)} est en cours. Elle doit être
            réglée avant la suivante.
          </span>
          <Link className="btn btn--ghost btn--block" to="/revenus">
            Suivre ma demande
          </Link>
        </>
      ) : argent.available < argent.minimum ? (
        <>
          <span className="muted small">
            {gnf(argent.available)} disponibles. Le retrait commence à{' '}
            {gnf(argent.minimum)} — en dessous, les frais de transfert
            dépasseraient le montant.
          </span>
          <Link className="btn btn--ghost btn--block" to="/revenus">
            Voir mes revenus
          </Link>
        </>
      ) : (
        <Link className="btn btn--primary btn--block" to="/revenus">
          Retirer {gnf(argent.available)}
        </Link>
      )}
    </section>
  )
}

/** Suivi des candidatures (§18). */
/**
 * « Il vous manque votre piece d'identite. »
 *
 * Une carte, et non une fenetre modale : une modale se ferme d'un geste, et
 * au troisieme passage on apprend ou est la croix sans plus rien lire.
 * Celle-ci reste tant que le dossier est incomplet, et n'empeche pas de
 * faire autre chose.
 */
function RappelDossier({
  badges,
}: {
  badges: { identity: boolean; diploma: boolean }
}) {
  /*
   * L'etat de l'essai vient du serveur, et son absence ne fait pas taire le
   * rappel.
   *
   * `/entitlements` lit des colonnes posees par la migration 0034. Tant
   * qu'elle n'est pas appliquee, l'appel echoue — et un dossier incomplet
   * reste un dossier incomplet. On affiche alors la forme douce.
   */
  const etat = useAsync(
    () => (serveurDisponible ? droits.lire() : Promise.resolve(undefined)),
    [],
  )

  const manque: string[] = []
  if (!badges.identity) manque.push('votre pièce d’identité')
  if (!badges.diploma) manque.push('votre diplôme')
  if (manque.length === 0) return null

  const enEssai = etat.data?.essai.enCours ?? true
  const restants = etat.data?.essai.joursRestants

  return (
    <Card>
      <div className="stack stack--tight">
        <strong>
          {enEssai
            ? 'Terminez votre inscription'
            : 'Votre fiche ne remonte pas encore'}
        </strong>
        <p className="muted small">
          {/* Court (27/12, le modèle) : ce qui manque, et le délai de l'essai s'il y en a un. */}
          Il manque {manque.join(' et ')}.
          {enEssai && typeof restants === 'number' && restants > 0
            ? ` Votre essai se termine dans ${restants} jour${restants > 1 ? 's' : ''}.`
            : null}
        </p>
        <Link className="btn btn--primary btn--block" to="/profil/dossier">
          Déposer mes pièces
        </Link>
      </div>
    </Card>
  )
}

export function Applications() {
  const { session } = useSession()
  const navigate = useNavigate()
  const state = useAsync(
    () =>
      session?.teacherId
        ? api.applications(session.teacherId)
        : Promise.resolve([]),
    [session?.teacherId],
  )

  return (
    <>
      <AppBar title="Mes candidatures" />
      <div className="screen stack">
        <SalonsEnCours />
        {state.loading ? (
          <Skeleton height={96} />
        ) : state.error ? (
          <Banner tone="ko">{state.error}</Banner>
        ) : (state.data ?? []).length === 0 ? (
          <EmptyState
            title="Aucune candidature"
            description="Vos candidatures aux offres des établissements se suivent ici."
            action={
              <Button variant="ghost" onClick={() => navigate('/offres')}>
                Parcourir les offres
              </Button>
            }
          />
        ) : (
          <div className="stack grid-cards">
            {(state.data ?? []).map((application) => (
            <Card
              key={application.id}
              onClick={() => navigate(`/offres/${application.job.id}`)}
            >
              <div className="stack stack--tight">
                <div className="row row--between">
                  <strong>{application.job.title}</strong>
                  {application.matchScore != null ? (
                    <Chip tone="violette">{application.matchScore} %</Chip>
                  ) : null}
                </div>
                <span className="muted small">
                  {application.job.institution.name}
                </span>
                <div className="row" style={{ gap: 'var(--espace-2)' }}>
                  <Chip>{applicationStatusLabel(application.status)}</Chip>
                  <span className="faint micro">
                    {relative(application.appliedAt)}
                  </span>
                </div>
              </div>
            </Card>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

/**
 * Le rattachement du compte (28/12) : « séparer clairement le profil créé en
 * solo du profil affilié à un établissement ». Une ligne : « Compte
 * personnel », ou l'école (les écoles) où l'on est, et la page qui les montre.
 */
function Rattachement({ role }: { role: 'STUDENT' | 'TEACHER' }) {
  const lecture = useAsync(
    () =>
      !serveurDisponible
        ? Promise.resolve(null)
        : role === 'STUDENT'
          ? rattachement.monEcole().then((d) => d.ecoles.map((e) => e.nom))
          : rattachement.monEtablissement().then((d) => d.etablissements.filter((e) => e.statut === 'ACTIVE').map((e) => e.nom)),
    [role],
  )
  if (lecture.loading || lecture.error || !lecture.data) return null
  const noms = lecture.data
  const vers = role === 'STUDENT' ? '/mon-ecole' : '/mon-etablissement'
  return (
    <Link className="card rattache-ligne rattache-ligne--lien" to={vers}>
      <TuileIcone icone="briefcase" ton={noms.length > 0 ? 'violette' : 'jaune'} />
      <span className="rattache-ligne__texte">
        <strong>{noms.length > 0 ? noms.join(' · ') : 'Compte personnel'}</strong>
        <span className="muted small">
          {noms.length > 0
            ? role === 'STUDENT'
              ? 'Mes classes, mes professeurs, mes groupes'
              : 'Mes classes et mes collègues'
            : role === 'STUDENT'
              ? 'Rattaché à aucune école'
              : 'Rattaché à aucun établissement'}
        </span>
      </span>
      <Icon name="chevron" size={18} />
    </Link>
  )
}
