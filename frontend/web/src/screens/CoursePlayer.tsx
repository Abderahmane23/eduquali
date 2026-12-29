import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api'
import { coursVideo, ressourcesDeCours, serveurDisponible, video } from '../api/server'
import type { CourseChapterPreview, CourseItemPreview } from '../api/types'
import {
  AppBar,
  Banner,
  Button,
  Card,
  EmptyState,
  Icon,
  Progress,
  Skeleton,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { clock } from '../lib/format'
import { ouvrirDansUnOnglet } from '../lib/onglet'
import { adresseQuiReprend, avecAffiche, chargerStream, ecrirePosition, oublierPosition, positionDe, suivreLaLecture } from '../lib/position-video'
import {
  coursVerrouille,
  finDAbonnement,
  joursAvantEffacement,
  type FinDAbonnement,
} from '../lib/abonnement'
import { AllerA } from '../components/ActionVide'
import { noterDernierCours } from '../components/Reprendre'
import { FORMULES_EN_VENTE } from '../lib/formules'

/**
 * Lire un cours vidéo acheté.
 *
 * --- Ce que cet écran répare --------------------------------------------
 *
 * Un élève pouvait **acheter** un cours vidéo sur le site et n'avait aucun
 * moyen de le regarder. La route `/videos/:itemId/url` est servie depuis le
 * premier jour, et rien côté web ne l'appelait : on vendait quelque chose
 * qu'on ne livrait pas.
 *
 * --- Pourquoi le sommaire vient de la base, pas d'une route --------------
 *
 * `course_items` est fermée par RLS depuis la migration 0010 : seuls
 * l'auteur et ceux qui ont payé y accèdent. Une liste vide veut donc dire
 * « pas acheté », et c'est la base qui le dit. Une route serveur qui
 * revérifierait l'achat referait, sous la clé de service, ce que la base
 * fait déjà — et c'est là qu'on se trompe.
 *
 * --- Pourquoi un `iframe` et non notre lecteur ---------------------------
 *
 * La vidéo est servie en HLS. Safari le lit nativement, Chrome et Firefox
 * non : il leur faudrait `hls.js`, les niveaux de qualité, la reprise après
 * coupure. Sur une ligne guinéenne, c'est exactement le code qu'on écrit
 * mal. Le lecteur de Cloudflare Stream le fait déjà, depuis le même réseau
 * que la vidéo.
 */
export function CoursePlayer() {
  const { id = '' } = useParams()
  const cours = useAsync(() => api.videoCourse(id), [id])
  const sommaire = useAsync(() => api.courseLecture(id), [id])
  const [choisi, setChoisi] = useState<CourseItemPreview>()

  const [vues, setVues] = useState<Set<string>>(() => vuesDuCours(id))

  // Le dernier cours ouvert, pour « Reprendre » sur l'accueil (20/12).
  useEffect(() => {
    if (cours.data?.title) noterDernierCours(id, cours.data.title)
  }, [id, cours.data?.title])

  /*
   * La reprise (20/12) : la première vidéo pas encore ouverte, sinon la
   * première. Un écran qui ouvre sur un cadre vide se lit comme une panne.
   */
  useEffect(() => {
    if (choisi || !sommaire.data) return
    const videos = sommaire.data.flatMap((c) => c.items.filter((i) => i.kind === 'VIDEO'))
    const suite = videos.find((v) => !vues.has(v.id)) ?? videos[0]
    if (suite) setChoisi(suite)
  }, [sommaire.data, choisi, vues])

  // Une vidéo ouverte est notée, dans ce navigateur.
  useEffect(() => {
    if (!choisi || vues.has(choisi.id)) return
    const neuves = new Set(vues).add(choisi.id)
    setVues(neuves)
    garderLesVues(id, neuves)
  }, [choisi, vues, id])

  /*
   * Et sur le serveur (27/12, soir) : l'accueil dit « 3 vidéos sur 8 », et un
   * autre appareil reprend où l'on en était. À chaque ouverture, pour que le
   * cours remonte en tête de « Continuer ». Un échec ne gêne pas la lecture.
   */
  useEffect(() => {
    if (!choisi || !serveurDisponible) return
    coursVideo.vue(id, choisi.id).catch(() => undefined)
  }, [choisi, id])

  // Les vidéos vues ailleurs rejoignent celles de ce navigateur.
  useEffect(() => {
    if (!serveurDisponible) return
    let vivant = true
    coursVideo
      .avancement()
      .then(({ cours }) => {
        const ailleurs = cours.find((c) => c.coursId === id)?.videos ?? []
        if (!vivant || ailleurs.length === 0) return
        setVues((avant) => {
          if (ailleurs.every((v) => avant.has(v))) return avant
          const toutes = new Set([...avant, ...ailleurs])
          garderLesVues(id, toutes)
          return toutes
        })
      })
      .catch(() => undefined)
    return () => {
      vivant = false
    }
  }, [id])

  if (cours.loading || sommaire.loading) {
    return (
      <>
        <AppBar title="Cours" onBack />
        <div className="screen">
          <Skeleton height={200} count={2} />
        </div>
      </>
    )
  }

  // Une lecture ratée n'est pas « pas à vous » (16/12) : on le disait à
  // quelqu'un qui avait peut-être payé.
  if (sommaire.error) {
    return (
      <>
        <AppBar title={cours.data?.title ?? 'Cours'} onBack />
        <div className="screen stack">
          <Banner tone="ko">{sommaire.error}</Banner>
          <Button onClick={sommaire.reload}>Réessayer</Button>
        </div>
      </>
    )
  }

  const chapitres = sommaire.data ?? []

  if (chapitres.length === 0) {
    return (
      <>
        <AppBar title={cours.data?.title ?? 'Cours'} onBack />
        <div className="screen stack stack--loose">
          <EmptyState
            icon="play"
            title="Ce cours n’est pas encore à vous"
            description="Achetez-le depuis le catalogue pour en ouvrir les chapitres."
            action={<AllerA vers={`/cours/${id}`}>Voir le cours</AllerA>}
          />
        </div>
      </>
    )
  }

  return (
    <>
      {/*
        Un seul titre.

        L'ecran portait la barre de navigation **et** le bandeau de la
        charte, tous deux avec le nom du cours : le titre s'affichait deux
        fois a dix points d'intervalle. Sur un sous-ecran, c'est la barre qui
        reste — elle porte le retour, et le bandeau n'a rien a ajouter.
      */}
      <AppBar title={cours.data?.title ?? 'Cours'} onBack />
      <div className="screen stack stack--loose">
        <OuJenSuis chapitres={chapitres} choisi={choisi} vues={vues} onChoisir={setChoisi} />
        {choisi ? <Lecteur item={choisi} /> : null}

        {/*
          Le professeur, seulement si on le connait.

          La phrase etait `Par ${teacherName}` sans garde : une fiche sans
          nom affichait « Par undefined ». Un champ vide se tait.
        */}
        {cours.data?.teacherName ? (
          <p className="muted small">
            Par {cours.data.teacherName}. Revu autant de fois qu’il faut pendant
            votre abonnement.
          </p>
        ) : null}

        <section className="stack stack--tight">
          <h2 className="section-title">Le sommaire</h2>
          {chapitres.map((chapitre) => (
            <Chapitre
              key={chapitre.id}
              chapitre={chapitre}
              choisi={choisi}
              onChoisir={setChoisi}
            />
          ))}
        </section>
      </div>
    </>
  )
}

/*
 * Les vidéos ouvertes d'un cours (20/12), gardées dans ce navigateur.
 *
 * Le lecteur de Cloudflare Stream est un cadre : on ne lit pas sa position.
 * On note donc la vidéo ouverte, ce qui suffit pour « Chapitre 3 sur 8 » et
 * pour reprendre là où l'on s'était arrêté. Un stockage refusé (navigation
 * privée) ne casse rien : la reprise repart du début.
 */
function vuesDuCours(coursId: string): Set<string> {
  try {
    const brut = window.localStorage.getItem(`cours-vues:${coursId}`)
    const liste = brut ? (JSON.parse(brut) as unknown) : []
    return new Set(Array.isArray(liste) ? liste.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

function garderLesVues(coursId: string, vues: Set<string>) {
  try {
    window.localStorage.setItem(`cours-vues:${coursId}`, JSON.stringify([...vues]))
  } catch {
    // Rien à faire : la reprise repartira du début.
  }
}

/** « Chapitre 3 sur 8 », la barre des vidéos ouvertes, et la suivante. */
function OuJenSuis({
  chapitres,
  choisi,
  vues,
  onChoisir,
}: {
  chapitres: CourseChapterPreview[]
  choisi?: CourseItemPreview
  vues: Set<string>
  onChoisir: (item: CourseItemPreview) => void
}) {
  const videos = chapitres.flatMap((c) => c.items.filter((i) => i.kind === 'VIDEO'))
  if (videos.length === 0) return null
  const rang = chapitres.findIndex((c) => c.items.some((i) => i.id === choisi?.id))
  const ouvertes = videos.filter((v) => vues.has(v.id)).length
  const ici = videos.findIndex((v) => v.id === choisi?.id)
  const suivante = ici >= 0 ? videos[ici + 1] : undefined
  return (
    <div className="ou-jen-suis">
      <p className="ou-jen-suis__chapitre">
        Chapitre {rang >= 0 ? rang + 1 : 1} sur {chapitres.length}
      </p>
      <Progress value={ouvertes / videos.length} label={`${ouvertes} vidéos ouvertes sur ${videos.length}`} />
      <div className="row row--between">
        <span className="muted small">
          {ouvertes} vidéo{ouvertes > 1 ? 's' : ''} ouverte{ouvertes > 1 ? 's' : ''} sur {videos.length}
        </span>
        {suivante ? (
          <Button variant="ghost" onClick={() => onChoisir(suivante)}>Vidéo suivante</Button>
        ) : null}
      </div>
    </div>
  )
}

/** Le lecteur, et ce qu'il dit quand la vidéo n'est pas prête. */
function Lecteur({ item }: { item: CourseItemPreview }) {
  const adresse = useAsync(() => video.adresse(item.id), [item.id])
  /*
   * La reprise à la seconde (25/12) : lue une fois à l'ouverture de la
   * vidéo. Relue à chaque position gardée, l'adresse du cadre changerait, et
   * le lecteur repartirait toutes les cinq secondes.
   */
  const [depart, setDepart] = useState(() => positionDe(item.id))
  const cadre = useRef<HTMLIFrameElement>(null)
  const pret = Boolean(adresse.data?.iframe)

  useEffect(() => {
    const element = cadre.current
    if (!pret || !element) return
    let arreter: (() => void) | undefined
    let vivant = true
    void chargerStream().then((Stream) => {
      if (!vivant || !Stream || !cadre.current) return
      arreter = suivreLaLecture(item.id, Stream(cadre.current))
    })
    return () => {
      vivant = false
      arreter?.()
    }
  }, [pret, item.id, depart])

  if (adresse.loading) return <Skeleton height={220} count={1} />

  /*
   * La fin d'abonnement se reconnaît à `reason`, et non à la phrase du
   * serveur : un message retouché ferait retomber l’écran sur le bandeau
   * d’en dessous, qui dit quelque chose de vrai — il manquerait seulement
   * les sept jours et le bouton, c’est-à-dire tout ce qui sert.
   */
  const fin = finDAbonnement(adresse.details)
  if (fin) return <MurDeFinDAbonnement fin={fin} />

  // Le cours du mois est déjà pris (19/12) : le message du serveur dit
  // combien l'abonnement en ouvre et quand le compteur repart.
  const verrou = coursVerrouille(adresse.details, adresse.error)
  if (verrou) return <CoursVerrouille message={verrou} />

  if (adresse.error || !adresse.data) {
    return (
      <Banner tone="attente">
        {/*
          Le message du serveur, pas un message générique : il distingue
          « pas encore déposée » de « en préparation », et ces deux-là
          n'appellent pas la même patience.
        */}
        {adresse.error ?? 'Cette vidéo n’est pas disponible.'}
      </Banner>
    )
  }

  return (
    <div className="stack stack--tight">
      <div className="replay">
        <iframe
          // Une autre adresse, un autre cadre : « Depuis le début » le recharge.
          key={depart}
          ref={cadre}
          className="replay__cadre"
          src={avecAffiche(adresseQuiReprend(adresse.data.iframe, depart), adresse.data.thumbnail, depart)}
          title={item.title}
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
          allowFullScreen
        />
      </div>
      <strong>{item.title}</strong>
      {depart > 0 ? (
        <p className="row row--between muted small">
          <span>Reprise à {ecrirePosition(depart)}, là où vous vous étiez arrêté.</span>
          <Button
            variant="quiet"
            onClick={() => {
              oublierPosition(item.id)
              setDepart(0)
            }}
          >
            Depuis le début
          </Button>
        </p>
      ) : null}
    </div>
  )
}

/**
 * Un document ou un lien : il s'ouvre dans un onglet.
 *
 * Il était listé, et éteint : « un document n'ouvre pas le lecteur ». C'était
 * vrai, et on vendait donc un fichier qu'on ne livrait pas (16/12).
 */
function Document({ item }: { item: CourseItemPreview }) {
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string>()
  // L'onglet refusé par le navigateur : le lien, à toucher une fois de plus.
  const [lien, setLien] = useState<string>()

  const ouvrir = async () => {
    setEnCours(true)
    setErreur(undefined)
    setLien(undefined)
    try {
      const resultat = await ouvrirDansUnOnglet(
        async () => (await ressourcesDeCours.adresse(item.id)).url,
      )
      if (!resultat.ouvert) setLien(resultat.url)
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Le document n’a pas pu s’ouvrir. Réessayez.',
      )
    } finally {
      setEnCours(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="rowitem"
        disabled={enCours}
        onClick={ouvrir}
      >
        <span className="rowitem__body">
          <span className="rowitem__title">
            <Icon name="file" size={14} /> {item.title}
          </span>
          <span className="rowitem__sub">
            {item.kind === 'LINK' ? 'Lien' : 'Document'}
          </span>
        </span>
        <span className="rowitem__end">
          <span className="small">{enCours ? 'Ouverture…' : 'Ouvrir'}</span>
        </span>
      </button>
      {lien ? (
        <a href={lien} target="_blank" rel="noopener noreferrer">
          Toucher ici pour ouvrir « {item.title} »
        </a>
      ) : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
    </>
  )
}

function Chapitre({
  chapitre,
  choisi,
  onChoisir,
}: {
  chapitre: CourseChapterPreview
  choisi?: CourseItemPreview
  onChoisir: (item: CourseItemPreview) => void
}) {
  return (
    <Card>
      <div className="stack stack--tight">
        <strong className="small">
          {chapitre.position + 1}. {chapitre.title}
        </strong>

        {chapitre.items.map((item) => {
          if (item.kind !== 'VIDEO') return <Document key={item.id} item={item} />
          const actif = item.id === choisi?.id
          return (
            <button
              key={item.id}
              type="button"
              className="rowitem"
              aria-current={actif ? 'true' : undefined}
              onClick={() => onChoisir(item)}
            >
              <span className="rowitem__body">
                <span className="rowitem__title">
                  <Icon name="play" size={14} />{' '}
                  {item.title}
                </span>
                {item.durationSeconds ? (
                  <span className="rowitem__sub">
                    {clock(item.durationSeconds)}
                  </span>
                ) : null}
              </span>
              <span className="rowitem__end">
                {actif ? <span className="faint micro">en cours</span> : null}
              </span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

/**
 * Ce qui s'affiche à la place de la vidéo quand le cours du mois est pris.
 *
 * Le statut, puis le chemin : le message du serveur dit ce que l'abonnement
 * ouvre et quand un autre cours s'ouvre ; le bouton mène aux abonnements.
 */
function CoursVerrouille({ message }: { message: string }) {
  return (
    <Card>
      <div className="stack stack--tight">
        <strong>Ce cours est verrouillé</strong>
        <span className="muted small">{message}</span>
        {/* Sans abonnement en vente (29/12), on revient aux cours. */}
        {FORMULES_EN_VENTE.length > 0 ? (
          <a className="btn btn--primary" href="/formules">
            Voir les abonnements
          </a>
        ) : (
          <a className="btn btn--primary" href="/cours">
            Voir les cours
          </a>
        )}
      </div>
    </Card>
  )
}

/**
 * Ce qui s'affiche à la place de la vidéo quand l'abonnement est fini.
 *
 * --- Les trois choses qu'un état fermé doit dire ------------------------
 *
 * La charte les nomme dans cet ordre : le **statut**, le **repère**, le
 * **chemin**. Un écran qui dit seulement « abonnement expiré » laisse la
 * personne deviner les deux autres.
 *
 *   * statut  : la lecture est fermée, et l'achat est gardé ;
 *   * repère  : les copies hors ligne partent dans N jours ;
 *   * chemin  : un lien vers le renouvellement.
 *
 * Le délai est le fait qui décide. Sans lui, personne ne sait s'il a une
 * heure ou un mois, et une famille qui a payé un cours apprendrait sa
 * disparition en l'ouvrant — ce qui est exactement la manière de perdre un
 * client qu'on vient de gagner.
 */
function MurDeFinDAbonnement({ fin }: { fin: FinDAbonnement }) {
  const jours = joursAvantEffacement(fin, new Date())

  return (
    <Card>
      <div className="stack stack--tight">
        <strong>Vos cours sont en pause</strong>
        <span className="muted small">
          {fin.essai
            ? 'Votre essai est terminé. La lecture reprend dès que vous prenez '
              + 'un abonnement, et vos cours achetés sont gardés.'
            : 'Votre abonnement est arrivé à son terme. La lecture reprend dès '
              + 'que vous renouvelez, et vos cours achetés sont gardés.'}
        </span>

        {/*
          Le seul chiffre de cet écran, et le seul qui compte. Pluriel juste à
          un jour près — « 1 jour », pas « 1 jours ».
        */}
        {jours !== null ? (
          <span className="small">
            {jours === 0
              ? fin.essai
                ? 'Les cours téléchargés sur votre téléphone ont été retirés. Ils reviennent avec votre abonnement.'
                : 'Les cours téléchargés sur votre téléphone ont été retirés. Ils reviennent au renouvellement.'
              : `Les cours déjà téléchargés sur votre téléphone restent encore ${jours} jour${jours === 1 ? '' : 's'}.`}
          </span>
        ) : null}

        {/*
          Un seul chemin : deux actions sur l'écran qui bloque feraient
          hésiter, au moment précis où l'hésitation coûte un abonnement.
        */}
        {/*
          Vers les formules, et non vers le profil (14/12). Le bouton menait
          à `/profil`, où un élève trouvait son nom, « Élève », et « Se
          déconnecter » : rien à renouveler. Le mur disait quoi faire et
          envoyait là où on ne peut pas le faire.
        */}
        {FORMULES_EN_VENTE.length > 0 ? (
          <a className="btn btn--primary" href="/formules">
            Voir les abonnements
          </a>
        ) : (
          <a className="btn btn--primary" href="/cours">
            Voir les cours
          </a>
        )}
      </div>
    </Card>
  )
}
