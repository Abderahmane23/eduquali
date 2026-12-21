import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import {
  domicile,
  serveurDisponible,
  type DemandeDomicile,
  type ModeDomicile,
  type MonOffreDomicile,
  type OffreDomicile,
} from '../api/server'
import { useSession } from '../app/session'
import {
  PageHead,
  RowItem,
  SegmentedToggle,
  Tile,
  gnf,
} from '../components/kit'
import { EnteteMesCours } from '../components/EnteteMesCours'
import {
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Icon,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { formatDate } from '../lib/format'
import { AllerA } from '../components/ActionVide'
import { celebrer } from '../components/Reussite'

/**
 * Les cours à domicile.
 *
 * --- Pourquoi c'est la page la plus rentable du site --------------------
 *
 * 500 000 à 900 000 GNF par mois et par élève, contre quelques milliers pour
 * une place en direct. Les tables existaient depuis la première migration et
 * **aucune route ne les servait**, sur aucun client : une offre à domicile ne
 * pouvait ni se publier ni se recevoir.
 *
 * --- Une page, deux lectures -------------------------------------------
 *
 * Un professeur vient publier son offre et répondre aux demandes ; une
 * famille vient chercher quelqu'un près de chez elle. Ce sont deux écrans
 * différents sous la même adresse, et c'est le rôle qui tranche — pas une
 * bascule, parce que personne n'est les deux à la fois.
 */
/**
 * Les créneaux, mis en mots pour le serveur.
 *
 * `availabilityNote` est une phrase d'au plus 400 signes, et le reste du
 * produit la lit telle quelle — la fiche publique, l'application, la
 * recherche. L'écran a donc changé de forme, pas le contrat : les créneaux se
 * recomposent ici en français, avec la typographie de la charte (« 17 h 00 »,
 * et non « 17:00 »).
 *
 * Un créneau sans date n'entre pas : il ne dit rien, et il tiendrait la place
 * de ceux qui disent quelque chose.
 */
function creneauxEnMots(
  creneaux: readonly { jour: string; debut: string; fin: string }[],
): string {
  const heure = (h: string) => h.replace(':', ' h ')

  return creneaux
    .filter((c) => c.jour && c.debut && c.fin)
    .map((c) => {
      const quand = new Date(`${c.jour}T00:00:00`)
      const jour = Number.isNaN(quand.getTime())
        ? c.jour
        : quand.toLocaleDateString('fr-FR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })
      return `${jour}, ${heure(c.debut)} – ${heure(c.fin)}`
    })
    .join(' · ')
    .slice(0, 400)
}

export function Tutoring() {
  const { session } = useSession()
  if (session?.role === 'TEACHER') return <CoteProfesseur />
  return <CoteFamille />
}

const MODES: Record<ModeDomicile, string> = {
  AT_STUDENT: 'chez l’élève',
  AT_TEACHER: 'chez le professeur',
  ONLINE: 'à distance',
}

/* =========================================================================
 * Côté famille : le catalogue
 * =========================================================================*/

/**
 * Les demandes envoyées, comme sur le téléphone (17/12). Absente tant qu'il
 * n'y en a pas.
 */
function MesDemandes() {
  const navigate = useNavigate()
  const demandes = useAsync(
    () => domicile.mesDemandes().catch(() => ({ requests: [] })),
    [],
  )
  const liste = demandes.data?.requests ?? []
  if (liste.length === 0) return null
  const etat = (s: string) =>
    s === 'ACCEPTED' ? 'Acceptée' : s === 'DECLINED' ? 'Refusée' : 'En attente de réponse'
  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Mes demandes</h2>
      {liste.map((d) => (
        <RowItem
          key={d.id}
          title={[d.subject ?? 'Cours', d.teacherName].filter(Boolean).join(' · ')}
          sub={etat(d.status)}
          icon="pin"
          onClick={d.teacherId ? () => navigate(`/professeurs/${d.teacherId}`) : undefined}
        />
      ))}
    </section>
  )
}

function CoteFamille() {
  const { session } = useSession()
  const [params] = useSearchParams()

  // La ville du profil par defaut : la redemander alors qu'elle a ete donnee
  // a l'inscription est la redondance que l'audit du 04/10 reprochait au
  // parcours.
  const [ville, setVille] = useState(session?.city ?? '')

  // La matiere vient de l'accueil quand on y a tape quelque chose : poser la
  // question deux fois de suite est la facon la plus simple de perdre
  // quelqu'un entre deux ecrans.
  const [recherche, setRecherche] = useState(params.get('q') ?? '')

  const offres = useAsync(
    () => domicile.catalogue(ville ? { city: ville } : {}),
    [ville],
  )

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Cours à domicile</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  const liste = (offres.data?.offers ?? []).filter((offre) => {
    const q = recherche.trim().toLowerCase()
    if (!q) return true
    return (
      offre.subject.name.toLowerCase().includes(q)
      || offre.teacherName.toLowerCase().includes(q)
      || (offre.headline ?? '').toLowerCase().includes(q)
    )
  })

  // Ce que l'état vide peut dire de vrai (21/12) : les mots et la commune
  // tapés, et le nombre d'offres de la commune avant le filtre. « Autres »
  // et non « d'autres matières » : le champ cherche aussi dans le nom du
  // professeur et dans l'accroche.
  const matiereCherchee = recherche.trim()
  const commune = ville.trim()
  const dansLaCommune = (offres.data?.offers ?? []).length

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Un professeur chez vous"
      />

      {session?.studentId ? <MesDemandes /> : null}

      {/* Les filtres a droite, les offres a gauche : la forme de toutes les
          places de marche, et pour une raison concrete — on affine en
          regardant les resultats changer, pas en remontant les chercher. */}
      <div className="pagegrid">
        <aside className="pagegrid__aside">
      <div className="card stack">
        <Field label="Quelle matière ?">
          <TextInput
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Maths, physique, anglais…"
          />
        </Field>
        <Field
          label="Dans quelle commune ?"
          hint="Laissez vide pour voir toute la Guinée."
        >
          <TextInput
            value={ville}
            onChange={(e) => setVille(e.target.value)}
            placeholder="Ratoma, Matam, Kaloum…"
          />
        </Field>
      </div>

        </aside>

        <div className="pagegrid__main">
      {offres.loading ? (
        <Skeleton height={120} count={3} />
      ) : offres.error ? (
        <Banner tone="ko">{offres.error}</Banner>
      ) : liste.length === 0 && matiereCherchee && dansLaCommune > 0 ? (
        <EmptyState
          icon="pin"
          chouette="cherche"
          title={`Rien pour « ${matiereCherchee} »${commune ? ` à ${commune}` : ''}`}
          description={
            dansLaCommune > 1
              ? `${dansLaCommune} autres offres vous attendent${commune ? ` à ${commune}` : ''}.`
              : `Une autre offre vous attend${commune ? ` à ${commune}` : ''}.`
          }
          action={
            <Button variant="ghost" onClick={() => setRecherche('')}>
              {dansLaCommune > 1 ? `Voir les ${dansLaCommune} offres` : 'Voir l’offre'}
            </Button>
          }
        />
      ) : liste.length === 0 && commune ? (
        <EmptyState
          icon="pin"
          chouette="cherche"
          title={`Aucune offre à ${commune} pour l’instant`}
          action={
            <Button variant="ghost" onClick={() => setVille('')}>
              Voir toute la Guinée
            </Button>
          }
        />
      ) : liste.length === 0 ? (
        <EmptyState
          icon="pin"
          chouette="cherche"
          title="Aucune offre ici pour l’instant"
          description="Essayez une autre commune, ou une autre matière."
          action={
            <Link className="btn btn--ghost" to="/direct">
              Voir les cours en direct
            </Link>
          }
        />
      ) : (
        <div className="stack grid-cards">
          {liste.map((offre) => (
            <CarteOffre key={offre.id} offre={offre} />
          ))}
        </div>
      )}
        </div>
      </div>
    </div>
  )
}

function CarteOffre({ offre }: { offre: OffreDomicile }) {
  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>{offre.subject.name}</strong>
          <Chip>{MODES[offre.mode]}</Chip>
        </div>

        <span className="muted small">
          {offre.teacherName}
          {offre.yearsExperience > 0
            ? ` · ${offre.yearsExperience} an${offre.yearsExperience > 1 ? 's' : ''} d’expérience`
            : ''}
        </span>

        {offre.headline ? (
          <span className="faint small">{offre.headline}</span>
        ) : null}

        {offre.city ? (
          <span className="row faint micro" style={{ gap: 'var(--espace-1)' }}>
            <Icon name="place" size={12} />
            {offre.city}
            {offre.districts.length > 0
              ? ` — ${offre.districts.join(', ')}`
              : ''}
          </span>
        ) : null}

        {offre.description ? (
          <p className="small">{offre.description}</p>
        ) : null}

        {offre.availabilityNote ? (
          <span className="faint micro">{offre.availabilityNote}</span>
        ) : null}

        <div className="row row--between">
          {/*
            Un tarif absent n'est pas un tarif de zéro : certains professeurs
            préfèrent discuter avant d'annoncer un chiffre, et afficher
            « 0 GNF » serait faux.
          */}
          <strong>
            {offre.hourlyRate
              ? `${gnf(offre.hourlyRate)} / heure`
              : 'Tarif à discuter'}
          </strong>
          <Link className="btn btn--primary" to={`/professeurs/${offre.teacherId}`}>
            Voir la fiche
          </Link>
        </div>
      </div>
    </Card>
  )
}

/* =========================================================================
 * Côté professeur : mes offres et mes demandes
 * =========================================================================*/

function CoteProfesseur() {
  const [onglet, setOnglet] = useState(0)
  const miennes = useAsync(() => domicile.miennes(), [])
  const demandes = useAsync(() => domicile.demandes(), [])

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Cours à domicile</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  const offres = miennes.data?.services ?? []
  const recues = demandes.data?.requests ?? []
  const aTraiter = recues.filter((d) => d.status === 'SENT').length

  return (
    <div className="screen stack stack--loose">
      {/*
        Le sous-titre est parti le 28/10. Il annonçait « la ligne la mieux
        payée du produit : de 500 000 à 900 000 GNF ».

        Deux raisons de ne pas le regretter. C'est un argument de **vente** sur
        un écran de **gestion** : le professeur y est déjà, il n'a plus à être
        convaincu, et ce qu'il vient chercher est juste en dessous — ses
        demandes à traiter. Et il promet une fourchette que ses propres offres
        démentent, puisque c'est **lui** qui fixe son tarif.

        Les trois chiffres du bandeau restent : eux parlent de son activité.
      */}
      <EnteteMesCours
        stats={[
          { value: offres.filter((o) => o.active).length, label: 'offres en ligne' },
          { value: aTraiter, label: 'demandes à traiter' },
          { value: recues.filter((d) => d.status === 'ACCEPTED').length, label: 'acceptées' },
        ]}
      />

      <SegmentedToggle
        label="Ce que vous regardez"
        labels={[`Demandes${aTraiter > 0 ? ` (${aTraiter})` : ''}`, 'Mes offres']}
        selected={onglet}
        onSelect={setOnglet}
      />

      {onglet === 0 ? (
        <Demandes
          etat={demandes.loading}
          erreur={demandes.error}
          liste={recues}
          onChange={() => demandes.reload()}
        />
      ) : (
        <MesOffres
          etat={miennes.loading}
          erreur={miennes.error}
          liste={offres}
          onChange={() => miennes.reload()}
        />
      )}
    </div>
  )
}

const ETATS_DEMANDE: Record<
  string,
  { texte: string; ton?: 'ok' | 'attente' | 'ko' }
> = {
  SENT: { texte: 'à traiter', ton: 'attente' },
  ACCEPTED: { texte: 'acceptée', ton: 'ok' },
  DECLINED: { texte: 'refusée' },
}

function Demandes({
  etat,
  erreur,
  liste,
  onChange,
}: {
  etat: boolean
  erreur?: string
  liste: DemandeDomicile[]
  onChange: () => void
}) {
  const [occupe, setOccupe] = useState<string>()
  const [souci, setSouci] = useState<string>()

  const repondre = async (id: string, status: 'ACCEPTED' | 'DECLINED') => {
    setOccupe(id)
    setSouci(undefined)
    try {
      await domicile.repondre(id, status)
      onChange()
    } catch (cause) {
      setSouci(cause instanceof Error ? cause.message : 'Votre réponse n’est pas partie. Réessayez.')
    } finally {
      setOccupe(undefined)
    }
  }

  if (etat) return <Skeleton height={104} count={3} />
  if (erreur) return <Banner tone="ko">{erreur}</Banner>

  if (liste.length === 0) {
    return (
      <EmptyState
        icon="pin"
        title="Aucune demande pour l’instant"
        description="Les familles qui cherchent un répétiteur près de chez vous arriveront ici."
        action={<AllerA vers="/guide">Attirer vos premiers élèves</AllerA>}
      />
    )
  }

  return (
    <div className="stack">
      {souci ? <Banner tone="attente">{souci}</Banner> : null}
      {liste.map((demande) => {
        const etatLu = ETATS_DEMANDE[demande.status] ?? { texte: demande.status }
        return (
          <Card key={demande.id}>
            <div className="stack stack--tight">
              <div className="row row--between">
                <strong>
                  {demande.subject ?? 'Cours'} —{' '}
                  {demande.studentName ?? demande.childName ?? 'Élève'}
                </strong>
                <Chip tone={etatLu.ton}>{etatLu.texte}</Chip>
              </div>

              <span className="muted small">
                Reçue le {formatDate(demande.createdAt)}
                {demande.preferredStart
                  ? ` · souhaite commencer le ${formatDate(demande.preferredStart)}`
                  : ''}
              </span>

              {demande.message ? <p className="small">{demande.message}</p> : null}

              {demande.status === 'SENT' ? (
                <div className="row">
                  <Button
                    onClick={() => repondre(demande.id, 'ACCEPTED')}
                    disabled={occupe === demande.id}
                  >
                    Accepter
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => repondre(demande.id, 'DECLINED')}
                    disabled={occupe === demande.id}
                  >
                    Refuser
                  </Button>
                </div>
              ) : null}
              {/*
                « Ouvrir la discussion » est retiré (16/12) : accepter n'ouvre
                aucun groupe côté serveur, et le bouton menait à une
                messagerie vide. Il reviendra avec le groupe.
              */}
            </div>
          </Card>
        )
      })}
    </div>
  )
}

function MesOffres({
  etat,
  erreur,
  liste,
  onChange,
}: {
  etat: boolean
  erreur?: string
  liste: MonOffreDomicile[]
  onChange: () => void
}) {
  const [ouvert, setOuvert] = useState(false)

  if (etat) return <Skeleton height={104} count={2} />
  if (erreur) return <Banner tone="ko">{erreur}</Banner>

  return (
    <div className="stack">
      {liste.map((offre) => (
        <div className="rowitem" key={offre.id}>
          <Tile icon="pin" tone={offre.active ? 'ok' : 'neutre'} />
          <span className="rowitem__body">
            <span className="rowitem__title">{offre.subject.name}</span>
            <span className="rowitem__sub">
              {MODES[offre.mode]}
              {offre.hourlyRate ? ` · ${gnf(offre.hourlyRate)} / h` : ''}
              {offre.city ? ` · ${offre.city}` : ''}
            </span>
          </span>
          <span className="rowitem__end">
            <Button
              variant="quiet"
              onClick={async () => {
                await domicile.basculer(offre.id, !offre.active)
                onChange()
              }}
            >
              {offre.active ? 'Retirer' : 'Remettre'}
            </Button>
          </span>
        </div>
      ))}

      {liste.length === 0 && !ouvert ? (
        <EmptyState
          icon="plus"
          title="Aucune offre publiée"
          description="Publiez une annonce : votre commune, votre matière et votre tarif, et les familles vous trouvent."
          action={<Button onClick={() => setOuvert(true)}>Publier une offre</Button>}
        />
      ) : null}

      {ouvert ? (
        <FormulaireOffre
          onDone={() => {
            setOuvert(false)
            onChange()
          }}
          onCancel={() => setOuvert(false)}
        />
      ) : (
        <Button block onClick={() => setOuvert(true)}>
          <Icon name="plus" size={18} />
          Publier une offre
        </Button>
      )}
    </div>
  )
}

function FormulaireOffre({
  onDone,
  onCancel,
}: {
  onDone: () => void
  onCancel: () => void
}) {
  const matieres = useAsync(() => api.subjects(), [])
  const niveaux = useAsync(() => api.levels(), [])

  const [subjectId, setSubjectId] = useState('')
  const [choisis, setChoisis] = useState<string[]>([])
  const [tarif, setTarif] = useState('')
  /*
   * Les disponibilités, en créneaux et non en phrase.
   *
   * Le champ était un texte libre — « Lundi, mercredi et vendredi à partir de
   * 17 h ». Une famille ne pouvait rien en faire qu'une lecture, et deux
   * professeurs n'écrivaient jamais la même forme. Un créneau est une date et
   * deux heures, et c'est tout.
   *
   * Le serveur reçoit toujours `availabilityNote`, une phrase d'au plus 400
   * signes : les créneaux sont mis en mots au moment de publier. L'écran
   * change, pas le contrat.
   */
  const [creneaux, setCreneaux] = useState<
    { jour: string; debut: string; fin: string }[]
  >([])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const majCreneau = (
    index: number,
    champs: Partial<{ jour: string; debut: string; fin: string }>,
  ) =>
    setCreneaux((avant) =>
      avant.map((c, i) => (i === index ? { ...c, ...champs } : c)),
    )

  const basculer = (id: string) =>
    setChoisis((avant) =>
      avant.includes(id) ? avant.filter((v) => v !== id) : [...avant, id],
    )

  const publier = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!subjectId || choisis.length === 0) {
      setErreur('Choisissez une matière et au moins un niveau.')
      return
    }

    setEnvoi(true)
    setErreur(undefined)
    try {
      await domicile.publier({
        subjectId,
        levelIds: choisis,
        // Ni `mode` ni `districts` : on ne demande plus où le cours a
        // lieu. Le serveur retient « je me déplace chez l’élève », son
        // défaut, qui est aussi le cas courant.
        hourlyRate: tarif ? Number(tarif.replace(/\s/g, '')) : undefined,
        availabilityNote: creneauxEnMots(creneaux) || undefined,
        // Plus de champ « quelques mots sur ta façon de travailler » : ce
        // qu'une famille regarde est la matière, le niveau, le tarif et
        // l'heure. Le serveur l'accepte toujours, il ne le reçoit plus d'ici.
      })
      void celebrer({ leger: true })
      onDone()
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'L’annonce n’a pas été publiée. Réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <form className="card stack form-col" onSubmit={publier}>
      <h3>Nouvelle offre</h3>

      <Field label="Matière">
        <Select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
        >
          <option value="">Choisir…</option>
          {(matieres.data ?? []).map((matiere) => (
            <option key={matiere.id} value={matiere.id}>
              {matiere.name}
            </option>
          ))}
        </Select>
      </Field>

      {/*
        Une liste déroulante qui AJOUTE, et les classes retenues en
        pastilles sous elle.

        C’était une rangée de boutons. La demande dit « une liste
        déroulante pour les matières et les classes » ; un
        `select multiple` natif, lui, ne se manipule pas au doigt —
        d’où la liste pour choisir et les pastilles pour retirer.
      */}
      <Field label="Pour quels niveaux ?">
        <Select
          value=""
          onChange={(e) => {
            if (e.target.value) basculer(e.target.value)
          }}
        >
          <option value="">Ajouter une classe…</option>
          {(niveaux.data ?? [])
            .filter((niveau) => !choisis.includes(niveau.id))
            .map((niveau) => (
              <option key={niveau.id} value={niveau.id}>
                {niveau.name}
              </option>
            ))}
        </Select>

        {choisis.length > 0 ? (
          <div className="tags">
            {choisis.map((id) => {
              const niveau = (niveaux.data ?? []).find((n) => n.id === id)
              return (
                <button
                  key={id}
                  type="button"
                  className="tag"
                  aria-pressed
                  onClick={() => basculer(id)}
                >
                  {niveau?.name ?? id} ×
                </button>
              )
            })}
          </div>
        ) : null}
      </Field>

      <Field
        label="Votre tarif horaire (facultatif)"
        hint="Un point de départ, pas un prix fixe : on négocie toujours avec les parents. Laissez vide pour en discuter de vive voix."
      >
        <TextInput
          inputMode="numeric"
          value={tarif}
          onChange={(e) => setTarif(e.target.value.replace(/[^0-9\s]/g, ''))}
          placeholder="50 000"
        />
      </Field>

      <Field
        label="Vos créneaux (facultatif)"
        hint={
          creneaux.length === 0
            ? 'Une date et deux heures. Ajoutez ceux que vous pouvez tenir.'
            : creneauxEnMots(creneaux)
        }
      >
        <div className="stack stack--tight">
          {creneaux.map((creneau, index) => (
            <div className="creneau" key={index}>
              <TextInput
                type="date"
                aria-label={`Date du créneau ${index + 1}`}
                value={creneau.jour}
                onChange={(e) => majCreneau(index, { jour: e.target.value })}
              />
              <TextInput
                type="time"
                aria-label={`Début du créneau ${index + 1}`}
                value={creneau.debut}
                onChange={(e) => majCreneau(index, { debut: e.target.value })}
              />
              <span className="creneau__lien" aria-hidden="true">
                –
              </span>
              <TextInput
                type="time"
                aria-label={`Fin du créneau ${index + 1}`}
                value={creneau.fin}
                onChange={(e) => majCreneau(index, { fin: e.target.value })}
              />
              {/* Un mot, et non un glyphe : le jeu d'icones n'a pas de
                  croix, et en inventer une pour un seul emploi ferait une
                  forme que rien d'autre ne porte. */}
              <button
                type="button"
                className="creneau__retirer"
                aria-label={`Retirer le créneau ${index + 1}`}
                onClick={() =>
                  setCreneaux((avant) => avant.filter((_, i) => i !== index))
                }
              >
                Retirer
              </button>
            </div>
          ))}

          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              setCreneaux((avant) => [
                ...avant,
                { jour: '', debut: '17:00', fin: '19:00' },
              ])
            }
          >
            Ajouter un créneau
          </Button>
        </div>
      </Field>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <div className="row">
        <Button type="submit" occupe={envoi}
        libelleOccupe="Publication…">
          Publier
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  )
}
