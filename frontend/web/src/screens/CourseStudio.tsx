import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { direct, prof, serveurDisponible, studio, type MonCoursVideo } from '../api/server'
import { Steps, gnf } from '../components/kit'
import { VignetteDeCours } from '../components/Vignette'
import { EnteteMesCours } from '../components/EnteteMesCours'
import {
  AppBar,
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
import { COMMISSION_VENTE, netVente } from '../lib/format'
import { PRIX_COURS_VIDEO, PRIX_SEANCE_DIRECT, prixHorsBornes } from '../lib/prix'
import { useAsync } from '../lib/useAsync'
import { useSession } from '../app/session'
import { AllerA } from '../components/ActionVide'
import { ChiffreDActivite } from '../components/Activite'
import { MotDeChouette } from '../components/Chouette'
import { ChoixDuLabo } from './CoursEnDirect'
import { differer, useEnAttente } from '../lib/annuler'
import { tempsRestant } from '../lib/envoi'

/**
 * La création d'un cours vidéo.
 *
 * --- Le vide que ceci remplit -------------------------------------------
 *
 * `sync.ts` refuse depuis toujours l'écriture directe de `video_courses`,
 * `course_chapters` et `course_items`, et chacun des trois refus renvoie vers
 * « une route dédiée ». Ces routes n'existaient pas. Un professeur ne pouvait
 * donc pas créer un cours vidéo, sur aucun des deux clients — la table était
 * remplie par le jeu de démonstration et par rien d'autre.
 *
 * --- Pourquoi un cours vidéo, et pas seulement du direct ---------------
 *
 * Un cours en direct se paie une fois par place et demande d'être là. Un
 * cours vidéo se vend sans vous, autant de fois qu'on l'achète : c'est le
 * seul revenu du produit qui ne soit pas proportionnel au temps passé.
 *
 * --- Le chemin d'une vidéo ---------------------------------------------
 *
 * Le serveur signe une adresse, le navigateur y envoie le fichier, puis
 * déclare le dépôt fini ; le serveur demande alors à Cloudflare Stream
 * d'ingérer depuis une adresse signée en lecture. Le fichier ne traverse
 * jamais le Worker — une vidéo de 300 Mo y serait refusée, et le temps de
 * calcul est facturé.
 */

/* =========================================================================
 * La liste : mes cours vidéo
 * =========================================================================*/

const ETATS: Record<
  MonCoursVideo['status'],
  { texte: string; ton?: 'ok' | 'attente' }
> = {
  DRAFT: { texte: 'brouillon', ton: 'attente' },
  // L'équipe regarde le cours avant de le publier (25/12).
  EN_REVUE: { texte: 'en attente de validation', ton: 'attente' },
  PUBLISHED: { texte: 'en vente', ton: 'ok' },
  HIDDEN: { texte: 'retiré' },
}

export function MesCours() {
  const navigate = useNavigate()
  const mes = useAsync(() => prof.mesCoursVideo(), [])
  // Un cours qu'on vient de supprimer quitte la liste tout de suite (lot 6).
  const enAttente = useEnAttente()

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Mes cours vidéo</h1>
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      </div>
    )
  }

  const liste = (mes.data?.courses ?? []).filter((c) => !enAttente(`cours:${c.id}`))
  const vendus = liste.reduce((total, cours) => total + cours.purchaseCount, 0)

  return (
    <div className="screen stack stack--loose">
      <EnteteMesCours
        stats={[
          { value: liste.length, label: 'cours' },
          { value: liste.filter((c) => c.status === 'PUBLISHED').length, label: 'en vente' },
          { value: vendus, label: 'exemplaires vendus' },
        ]}
      />

      <Button block onClick={() => navigate('/cours/nouveau')}>
        <Icon name="plus" size={18} />
        Créer un cours
      </Button>

      {mes.loading ? (
        <Skeleton height={96} count={2} />
      ) : mes.error ? (
        <Banner tone="ko">{mes.error}</Banner>
      ) : liste.length === 0 ? (
        <EmptyState
          icon="play"
          title="Aucun cours vidéo"
          description="Déposez une première vidéo : vous fixez son prix, et elle rejoint le catalogue."
          action={
            <div className="stack stack--tight">
              <ChiffreDActivite quoi="coursEnVente" />
              <AllerA vers="/cours/nouveau">Créer un cours</AllerA>
            </div>
          }
        />
      ) : (
        <section className="stack grid-cards">
          {/*
            La liste des cours du professeur : une grille, pas une colonne.

            Le lot 1 lui avait pose `form-col` (520 px) le 08/11 — une borne
            faite pour un champ de saisie, appliquee par erreur a une liste.
            Elle n'a aucun champ : la verification du lot 1 avait echantillonne
            trois cibles sur neuf, et celle-ci n'en faisait pas partie.

            `grid-cards` est le patron deja eprouve des cinq listes publiques :
            `repeat(auto-fill, minmax(300px, 1fr))`, donc une colonne sur un
            telephone et autant que la largeur en porte ensuite.
          */}
          {liste.map((cours) => {
            const etat = ETATS[cours.status]
            return (
              <div className="rowitem rowitem--empile" key={cours.id}>
                {/* La miniature du cours (19/12) : celle que voit l'élève. */}
                <VignetteDeCours coursId={cours.id} sujet={cours.subject} petite />
                <span className="rowitem__body">
                  <span className="rowitem__title">{cours.title}</span>
                  <span className="rowitem__sub">
                    {cours.subject ?? 'Matière inconnue'} ·{' '}
                    {cours.price === 0 ? 'offert' : gnf(cours.price)} ·{' '}
                    {cours.chapters} chapitre{cours.chapters > 1 ? 's' : ''},{' '}
                    {cours.items} vidéo{cours.items > 1 ? 's' : ''}
                    {cours.purchaseCount > 0
                      ? ` · ${cours.purchaseCount} vendu${cours.purchaseCount > 1 ? 's' : ''}`
                      : ''}
                  </span>
                </span>
                <span className="rowitem__end">
                  <Chip tone={etat.ton}>{etat.texte}</Chip>
                  <Link className="btn btn--quiet" to={`/cours/${cours.id}/contenu`}>
                    Ouvrir
                  </Link>
                  <ActionsCours cours={cours} onChange={mes.reload} />
                </span>
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

/**
 * Corriger le titre d'un cours, ou le retirer.
 *
 * Les deux gestes manquaient : on pouvait creer, deposer, publier — jamais
 * revenir. Un titre fautif restait a l'ecran de tous ceux qui parcourent le
 * catalogue, et un cours rate ne se retirait pas.
 */
function ActionsCours({
  cours,
  onChange,
}: {
  cours: MonCoursVideo
  onChange: () => void
}) {
  const [mode, setMode] = useState<'repos' | 'titre'>('repos')
  const [titre, setTitre] = useState(cours.title)
  const [occupe, setOccupe] = useState(false)
  const [souci, setSouci] = useState<string>()

  const renommer = async () => {
    const propre = titre.trim()
    if (propre.length < 3 || propre === cours.title) {
      setMode('repos')
      return
    }
    setOccupe(true)
    setSouci(undefined)
    try {
      await studio.modifier(cours.id, { title: propre })
      setMode('repos')
      onChange()
    } catch (cause) {
      setSouci(
        cause instanceof Error ? cause.message : 'Le titre n’a pas été modifié. Réessayez.',
      )
    } finally {
      setOccupe(false)
    }
  }

  /*
   * Supprimer : le cours quitte la liste tout de suite, et « Annuler »
   * reste cinq secondes avant que la suppression parte (lot 6). Le refus du
   * serveur se lit dans la barre, mot pour mot : il nomme le nombre
   * d'achats et propose de masquer (« des familles ont payé » est
   * précisément la réponse qui fait accepter le refus), et le cours revient.
   */
  const supprimer = () =>
    differer({
      cle: `cours:${cours.id}`,
      texte: `Cours « ${cours.title} » supprimé.`,
      faire: () => studio.supprimer(cours.id),
      apres: onChange,
    })

  if (mode === 'titre') {
    return (
      <span className="stack stack--tight">
        <TextInput
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          aria-label="Titre du cours"
          maxLength={120}
        />
        <span className="row" style={{ gap: 'var(--espace-2)' }}>
          <Button onClick={renommer} occupe={occupe}
        libelleOccupe="Enregistrement…">
            Enregistrer
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              setTitre(cours.title)
              setMode('repos')
            }}
          >
            Annuler
          </Button>
        </span>
        {souci ? <Banner tone="attente">{souci}</Banner> : null}
      </span>
    )
  }

  return (
    <span className="stack stack--tight">
      <span className="row" style={{ gap: 'var(--espace-2)' }}>
        <Button variant="quiet" onClick={() => setMode('titre')}>
          Renommer
        </Button>
        <Button variant="quiet" disabled={occupe} onClick={supprimer}>
          Supprimer
        </Button>
      </span>
      {souci ? <Banner tone="attente">{souci}</Banner> : null}
    </span>
  )
}

/* =========================================================================
 * La création : titre, prix, chapitres
 * =========================================================================*/

export function NouveauCours() {
  const navigate = useNavigate()
  const [etape, setEtape] = useState<'fiche' | 'choix'>('fiche')
  const matieres = useAsync(() => api.subjects(), [])
  const niveaux = useAsync(() => api.levels(), [])

  const [titre, setTitre] = useState('')
  /*
   * --- « De quoi parle ce cours ? » est parti le 28/10 ------------------
   *
   * Un champ libre de quatre mille signes, facultatif, au milieu d'un
   * formulaire que le professeur remplit debout. Il allongeait la page pour
   * un texte que l'élève ne lit pas : ce qui décide d'un achat, c'est le
   * titre, la matière, la classe et le prix.
   *
   * L'état part avec le champ, et pas par goût du rangement :
   * `noUnusedLocals` est à `true`, donc un `setDescription` que personne
   * n'appelle **empêche la compilation**.
   *
   * Ce qu'on perd, nommé : `description` partait aussi vers
   * `direct.immediat` — un direct lancé depuis cet écran n'a plus de
   * résumé. Les deux champs restent **facultatifs cóté serveur**
   * (`coursVideoSchema`), donc rien ne refuse l'absence, et le jour où une
   * description redeviendra utile elle se rebranche à un seul endroit.
   */
  const [subjectId, setSubjectId] = useState('')
  const [choisis, setChoisis] = useState<string[]>([])
  const [prix, setPrix] = useState('')
  // L'exercice de labo joint (lot 3) : un labo du site, ou un des siens.
  const [labo, setLabo] = useState('')
  const [chapitres, setChapitres] = useState<string[]>([''])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Créer un cours" onBack />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  const propres = chapitres.map((c) => c.trim()).filter((c) => c !== '')

  /*
   * --- Le chapitre devient facultatif (28/10) -------------------------
   *
   * `propres.length > 0` bloquait le bouton tant qu'un chapitre n'était pas
   * nommé. Or un professeur qui vend **une** vidéo n'a pas à comprendre ce
   * qu'est un chapitre avant de pouvoir commencer — et un bouton gris sans
   * raison visible est la façon la plus sûre de perdre quelqu'un.
   *
   * Le serveur, lui, exige au moins un chapitre (`coursVideoSchema`,
   * `.min(1)`) et il a raison : c'est le chapitre qui porte les vidéos, et
   * un cours sans chapitre n'aurait **nulle part où déposer un fichier**.
   *
   * On ne touche donc pas au serveur. Quand aucun chapitre n'est nommé, on
   * en envoie **un, portant le titre du cours**. C'est ce que « facultatif »
   * veut dire ici : la personne n'a pas à y penser, la structure existe
   * quand même. Le titre est déjà garanti long de trois signes par
   * `complet`, et tronqué à 140 pour la même borne que le serveur.
   */
  const chapitresAEnvoyer =
    propres.length > 0 ? propres : [titre.trim().slice(0, 140)]

  const complet = titre.trim().length >= 3 && subjectId && choisis.length > 0

  const montant = () => (prix ? Number(prix.replace(/\s/g, '')) : 0)

  /*
   * La fiche remplie ouvre le choix, elle ne cree rien.
   *
   * Un cours en direct et un cours enregistre sont deux objets differents
   * — `live_courses` d'un cote, `video_courses` de l'autre. Creer l'un puis
   * changer d'avis laisserait un brouillon mort dans le catalogue du
   * professeur. Le bouton choisi cree le bon objet, et lui seul.
   */
  const choisir = (event: React.FormEvent) => {
    event.preventDefault()
    const hors = prixHorsBornes(montant(), PRIX_COURS_VIDEO)
    if (hors) {
      setErreur(hors)
      return
    }
    if (!complet) {
      setErreur(
        'Il manque le titre, la matière, un niveau ou un premier chapitre.',
      )
      return
    }
    setErreur(undefined)
    setEtape('choix')
  }

  /** Ouvrir la salle tout de suite. */
  const demarrerLeDirect = async () => {
    // Un direct a ses propres bornes (16/12) : le prix d'un cours vidéo
    // (0 à 2 000 000 GNF) partait tel quel, et le serveur répondait
    // « Demande incomplète. » sans dire quoi corriger.
    if (prixHorsBornes(montant(), PRIX_SEANCE_DIRECT)) {
      setErreur(
        `Un cours en direct coûte entre ${PRIX_SEANCE_DIRECT.minGnf.toLocaleString('fr-FR')} `
          + `et ${PRIX_SEANCE_DIRECT.maxGnf.toLocaleString('fr-FR')} GNF par élève.`,
      )
      return
    }
    setEnvoi(true)
    setErreur(undefined)
    try {
      const seance = await direct.immediat({
        subjectId,
        levelId: choisis[0],
        title: titre.trim(),
        price: montant(),
      })
      /*
       * La salle s'ouvre par la route qui tient deja la fenetre
       * d'ouverture, l'enregistrement et le jeton LiveKit. On ne la
       * reecrit pas ici : deux chemins vers une meme salle finissent par
       * diverger, et c'est la salle qui en patit.
       */
      await api.openRoom(seance.sessionId)
      navigate(`/direct/${seance.sessionId}/salle`, { replace: true })
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Le direct n’a pas pu s’ouvrir.',
      )
      setEnvoi(false)
    }
  }

  /** Deposer un cours deja enregistre. */
  const deposerUneRediffusion = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      const cree = await studio.creer({
        title: titre.trim(),
        subjectId,
        levelIds: choisis,
        price: montant(),
        chapters: chapitresAEnvoyer.map((nom) => ({ title: nom })),
        labo: labo || undefined,
      })
      // Droit sur l'écran de dépôt : un cours sans vidéo n'est pas un cours,
      // et renvoyer vers la liste laisserait le professeur devant un
      // brouillon sans savoir ce qui manque.
      navigate(`/cours/${cree.id}/contenu`, { replace: true })
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le cours n’a pas été créé. Réessayez.')
      setEnvoi(false)
    }
  }

  if (etape === 'choix') {
    return (
      <>
        <AppBar title="Comment donnez-vous ce cours ?" onBack />
        <div className="screen screen--narrow stack stack--loose">
          <Steps labels={['La fiche', 'Le format', 'En ligne']} current={1} />

          <p className="muted measure">
            <strong>{titre.trim()}</strong>
            {montant() > 0 ? ` · ${montant().toLocaleString('fr-FR')} GNF` : null}
          </p>

          <Card>
            <div className="stack stack--tight">
              <strong>Démarrer le direct maintenant</strong>
              <p className="muted small">
                La salle s’ouvre tout de suite.
              </p>
              <Button block onClick={demarrerLeDirect} occupe={envoi}
        libelleOccupe="Ouverture…">
                Ouvrir la salle
              </Button>
            </div>
          </Card>

          <Card>
            <div className="stack stack--tight">
              <strong>Déposer un enregistrement</strong>
              <p className="muted small">
                Vous avez déjà filmé le cours. Il se vend autant de fois
                qu’il se regarde, sans que vous le redonniez.
              </p>
              <Button
                block
                variant="quiet"
                onClick={deposerUneRediffusion}
                occupe={envoi}
                libelleOccupe="Création…"
              >
                Déposer les vidéos
              </Button>
            </div>
          </Card>

          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

          <Button variant="quiet" block onClick={() => setEtape('fiche')}>
            Revenir à la fiche
          </Button>
        </div>
      </>
    )
  }

  return (
    <>
      <AppBar title="Créer un cours" onBack />
      <form
        className="screen screen--narrow stack stack--loose"
        onSubmit={choisir}
      >
        <Steps labels={['La fiche', 'Le format', 'En ligne']} current={0} />

        <Field
          label="Le titre"
          hint="Ce que l’élève lit en premier. « Les limites en terminale » dit plus que « Cours de maths »."
        >
          <TextInput
            value={titre}
            onChange={(e) => setTitre(e.target.value)}
            maxLength={140}
            autoFocus
          />
        </Field>

        <Field label="Matière">
          <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choisir…</option>
            {(matieres.data ?? []).map((matiere) => (
              <option key={matiere.id} value={matiere.id}>
                {matiere.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Pour quels niveaux ?">
          <div className="tags">
            {(niveaux.data ?? []).map((niveau) => (
              <button
                key={niveau.id}
                type="button"
                className="tag"
                aria-pressed={choisis.includes(niveau.id)}
                onClick={() =>
                  setChoisis((avant) =>
                    avant.includes(niveau.id)
                      ? avant.filter((v) => v !== niveau.id)
                      : [...avant, niveau.id],
                  )
                }
              >
                {niveau.name}
              </button>
            ))}
          </div>
        </Field>

        <Field
          label="Le prix"
          hint="Zéro est permis, et c’est un choix : un cours offert fait venir du monde sur les suivants."
        >
          <TextInput
            inputMode="numeric"
            value={prix}
            onChange={(e) => setPrix(e.target.value.replace(/[^0-9\s]/g, ''))}
            placeholder="25 000"
          />

          {/*
            A5 : « prix en GNF saisi à la main, part affichée en direct ».

            En direct, et pas au clic : découvrir la retenue au premier
            virement est la meilleure façon de perdre quelqu'un. L'écran du
            direct le faisait déjà ; celui-ci montrait le prix seul.

            Le dépassement se dit ici aussi, pendant la frappe. Sans cela, la
            part s'affiche pour un prix que le serveur refusera — elle
            rassure au moment où elle est fausse.
          */}
          {prix.trim() && montant() > 0 ? (
            prixHorsBornes(montant(), PRIX_COURS_VIDEO) ? (
              <span className="field__error">
                {prixHorsBornes(montant(), PRIX_COURS_VIDEO)}
              </span>
            ) : (
              <span className="muted small">
                Sur {gnf(montant())}, il vous revient{' '}
                <strong>{gnf(netVente(montant()))}</strong>. EduQuali garde{' '}
                {Math.round(COMMISSION_VENTE * 100)} % — hébergement des
                vidéos et encaissement.
              </span>
            )
          ) : null}
        </Field>

        <section className="stack stack--tight">
          <h2 className="section-title">Exercice de labo (facultatif)</h2>
          <ChoixDuLabo valeur={labo} onChange={setLabo} />
        </section>

        <Field
          label="Les chapitres"
          hint="Facultatif. Un chapitre = une vidéo, en général, et vous pourrez en ajouter plus tard. Sans aucun nom, le cours en reçoit un, au titre du cours."
        >
          <div className="stack stack--tight form-col">
            {chapitres.map((nom, index) => (
              <div className="row" key={index}>
                <TextInput
                  value={nom}
                  onChange={(e) =>
                    setChapitres((avant) =>
                      avant.map((v, i) => (i === index ? e.target.value : v)),
                    )
                  }
                  placeholder={`Chapitre ${index + 1}`}
                  maxLength={140}
                />
                {chapitres.length > 1 ? (
                  <button
                    type="button"
                    className="iconbtn"
                    aria-label={`Retirer le chapitre ${index + 1}`}
                    onClick={() =>
                      setChapitres((avant) => avant.filter((_, i) => i !== index))
                    }
                  >
                    <Icon name="back" size={18} />
                  </button>
                ) : null}
              </div>
            ))}
            {chapitres.length < 30 ? (
              <Button
                variant="quiet"
                onClick={() => setChapitres((avant) => [...avant, ''])}
              >
                <Icon name="plus" size={16} />
                Ajouter un chapitre
              </Button>
            ) : null}
          </div>
        </Field>

        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

        <Button type="submit" block disabled={!complet}>
          Continuer
        </Button>

        <p className="faint micro measure">
          Vous choisirez ensuite entre ouvrir le direct tout de suite, ou
          déposer un cours déjà filmé.
        </p>
      </form>
    </>
  )
}

/* =========================================================================
 * Le contenu : déposer les vidéos, puis publier
 * =========================================================================*/

const ETATS_VIDEO: Record<string, { texte: string; ton?: 'ok' | 'attente' }> = {
  PENDING_UPLOAD: { texte: 'envoi interrompu', ton: 'attente' },
  TRANSFERRING: { texte: 'préparation en cours' },
  READY: { texte: 'prête', ton: 'ok' },
  FAILED: { texte: 'échec, à reprendre', ton: 'attente' },
}

export function ContenuCours() {
  const { id = '' } = useParams<{ id: string }>()
  const contenu = useAsync(() => studio.contenu(id), [id])
  // La mise en vente attend l'identité vérifiée (19/12) ; le serveur le
  // refuse aussi, l'écran le dit avant qu'on essaie.
  const { session } = useSession()
  const fiche = useAsync(
    () =>
      session?.teacherId
        ? api.teacher(session.teacherId).catch(() => null)
        : Promise.resolve(null),
    [session?.teacherId],
  )
  const verifie = fiche.data?.identityStatus === 'VERIFIED'
  const [envoi, setEnvoi] = useState<string>()
  const [avancement, setAvancement] = useState(0)
  const [debutDeLEnvoi, setDebutDeLEnvoi] = useState(0)
  const reste = tempsRestant(debutDeLEnvoi, avancement, Date.now())
  const [erreur, setErreur] = useState<string>()
  const [publication, setPublication] = useState(false)
  // Vrai seulement juste après « Mettre en vente » : la phrase accompagne
  // les confettis, elle ne revient pas à chaque réouverture du cours.
  const [vientDEtreMisEnVente, setVientDEtreMisEnVente] = useState(false)

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Le contenu" onBack />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  if (contenu.loading) {
    return (
      <>
        <AppBar title="Le contenu" onBack />
        <div className="screen">
          <Skeleton height={96} count={3} />
        </div>
      </>
    )
  }

  if (contenu.error || !contenu.data) {
    return (
      <>
        <AppBar title="Le contenu" onBack />
        <div className="screen">
          <Banner tone="ko">
            {contenu.error ?? 'Cours introuvable.'}
          </Banner>
        </div>
      </>
    )
  }

  const cours = contenu.data
  const pretes = cours.chapters.reduce(
    (total, chapitre) =>
      total + chapitre.items.filter((item) => item.status === 'READY').length,
    0,
  )
  const enPreparation = cours.chapters.reduce(
    (total, chapitre) =>
      total
      + chapitre.items.filter((item) => item.status === 'TRANSFERRING').length,
    0,
  )
  // Les vidéos déjà déposées, prêtes ou non : un envoi interrompu ou un échec
  // en est une, et « une première vidéo » serait alors faux.
  const deposees = cours.chapters.reduce(
    (total, chapitre) =>
      total + chapitre.items.filter((item) => item.status).length,
    0,
  )

  const deposer = async (chapterId: string, titre: string, fichier: File) => {
    setEnvoi(chapterId)
    setAvancement(0)
    setDebutDeLEnvoi(Date.now())
    setErreur(undefined)
    try {
      await studio.deposerVideo(chapterId, titre, fichier, setAvancement)
      contenu.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La vidéo n’a pas été envoyée. Réessayez.')
    } finally {
      setEnvoi(undefined)
    }
  }

  const publier = async () => {
    setPublication(true)
    setErreur(undefined)
    try {
      await studio.publier(
        cours.id,
        cours.status === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED',
      )
      setVientDEtreMisEnVente(cours.status !== 'PUBLISHED')
      contenu.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le cours n’a pas été publié. Réessayez.')
    } finally {
      setPublication(false)
    }
  }

  return (
    <>
      <AppBar title={cours.title} onBack />
      <div className="screen screen--narrow stack stack--loose">
        <Steps
          labels={['La fiche', 'Les vidéos', 'En vente']}
          current={cours.status === 'PUBLISHED' ? 2 : pretes > 0 ? 2 : 1}
        />

        {/* L'exercice de labo joint, à changer ou retirer (lot 3). */}
        <LaboDuCoursVideo coursId={cours.id} actuel={cours.labo} onFait={contenu.reload} />

        <div className="row row--between">
          <span className="muted small">
            {cours.price === 0 ? 'Offert' : gnf(cours.price)} ·{' '}
            {pretes} vidéo{pretes > 1 ? 's' : ''} prête{pretes > 1 ? 's' : ''}
            {enPreparation > 0 ? `, ${enPreparation} en préparation` : ''}
          </span>
          <Chip tone={cours.status === 'PUBLISHED' ? 'ok' : 'attente'}>
            {ETATS[cours.status as MonCoursVideo['status']]?.texte
              ?? cours.status}
          </Chip>
        </div>

        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

        {cours.chapters.map((chapitre) => (
          <Card key={chapitre.id}>
            <div className="stack stack--tight">
              <strong>{chapitre.title}</strong>
              {chapitre.description ? (
                <span className="faint small">{chapitre.description}</span>
              ) : null}

              {chapitre.items.map((item) => {
                const etat = item.status
                  ? ETATS_VIDEO[item.status]
                  : undefined
                return (
                  <div className="row row--between small" key={item.id}>
                    <span className="row" style={{ gap: 'var(--espace-2)' }}>
                      <Icon name="play" size={16} />
                      {item.title}
                    </span>
                    {etat ? <Chip tone={etat.ton}>{etat.texte}</Chip> : null}
                  </div>
                )
              })}

              {envoi === chapitre.id ? (
                <div className="stack stack--tight">
                  <Progress value={avancement / 100} label="Envoi de la vidéo" />
                  <span className="faint micro">
                    Envoi : {avancement} %{reste ? `, encore ${reste}` : ''}. Ne fermez pas cette page.
                  </span>
                </div>
              ) : (
                <DepotVideo
                  onFichier={(fichier) =>
                    deposer(chapitre.id, chapitre.title, fichier)
                  }
          occupe={envoi !== undefined}
                />
              )}
            </div>
          </Card>
        ))}

        {/*
          Publier n'est proposé qu'avec une vidéo prête. Le serveur le refuse
          de toute façon, et un bouton qui échoue vaut moins qu'un bouton
          absent accompagné de la raison.
        */}
        {pretes > 0 && !verifie && cours.status !== 'PUBLISHED' && !fiche.loading ? (
          <Banner>
            Votre cours sera mis en vente une fois votre identité vérifiée.{' '}
            <Link to="/profil/dossier">Déposer ma pièce d’identité</Link>
          </Banner>
        ) : pretes > 0 ? (
          <>
            {/* Soumis à l'équipe (25/12) : elle le regarde, puis le publie. */}
            {cours.status === 'EN_REVUE' ? (
              <MotDeChouette pose="reflechit">
                L’équipe EduQuali regarde votre cours avant de le mettre en vente. Vous recevrez une notification dès
                qu’il est publié, ou ce qu’il faut corriger.
              </MotDeChouette>
            ) : null}
            {vientDEtreMisEnVente && cours.status === 'PUBLISHED' ? (
              <MotDeChouette pose="bravo">
                {cours.price === 0
                  ? 'Votre cours est en ligne, offert à vos élèves.'
                  : `Votre cours est en vente. Chaque vente vous rapporte ${gnf(netVente(cours.price))}.`}
              </MotDeChouette>
            ) : null}
            {cours.status === 'EN_REVUE' ? null : (
              <Button block onClick={publier} disabled={publication || fiche.loading}>
                {publication
                  ? 'Enregistrement…'
                  : cours.status === 'PUBLISHED'
                    ? 'Retirer de la vente'
                    : 'Envoyer à la validation'}
              </Button>
            )}
          </>
        ) : envoi !== undefined ? null : enPreparation > 0 ? (
          // La page ne se relit pas seule : « revenez », pas « patientez ».
          <MotDeChouette pose="reflechit">
            {enPreparation > 1
              ? 'Vos vidéos se préparent. Comptez quelques minutes, puis revenez mettre le cours en vente.'
              : 'Votre vidéo se prépare. Comptez quelques minutes, puis revenez la mettre en vente.'}
          </MotDeChouette>
        ) : (
          <MotDeChouette pose="montre">
            {deposees > 0
              ? 'Aucune vidéo n’est prête. Déposez-la de nouveau pour ouvrir la mise en vente.'
              : 'Déposez une première vidéo : c’est elle qui ouvre la mise en vente.'}
          </MotDeChouette>
        )}
      </div>
    </>
  )
}

function DepotVideo({
  onFichier,
  occupe,
}: {
  onFichier: (fichier: File) => void
  occupe: boolean
}) {
  const [cle, setCle] = useState(0)

  return (
    <label className="dropzone" style={{ cursor: occupe ? 'wait' : 'pointer' }}>
      <Icon name="upload" size={22} />
      <span className="small">Ajouter une vidéo</span>
      <span className="faint micro">MP4, MOV ou WEBM — 600 Mo au maximum</span>
      <span className="faint micro">En 720p, la vidéo part plus vite et reste nette sur un téléphone.</span>
      <input
        key={cle}
        type="file"
        accept="video/mp4,video/quicktime,video/webm"
        className="sr-only"
        disabled={occupe}
        onChange={(event) => {
          const fichier = event.target.files?.[0]
          if (fichier) onFichier(fichier)
          // Le champ est remonté : sans cela, redéposer le même fichier après
          // un échec ne déclenche aucun événement.
          setCle((n) => n + 1)
        }}
      />
    </label>
  )
}

/** L'exercice de labo d'un cours vidéo, à choisir ou retirer (28/12, lot 3). */
function LaboDuCoursVideo({
  coursId,
  actuel,
  onFait,
}: {
  coursId: string
  actuel: string | null
  onFait: () => void
}) {
  const [labo, setLabo] = useState(actuel ?? '')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const change = labo !== (actuel ?? '')

  const enregistrer = async () => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await studio.modifier(coursId, { labo: labo || null })
      onFait()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le labo n’a pas été enregistré.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Exercice de labo</h2>
      <ChoixDuLabo valeur={labo} onChange={setLabo} />
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {change ? (
        <Button variant="ghost" occupe={envoi} libelleOccupe="Enregistrement…" onClick={() => void enregistrer()}>
          Enregistrer le labo
        </Button>
      ) : null}
    </section>
  )
}
