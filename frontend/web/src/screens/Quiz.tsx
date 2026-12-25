import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowDown } from '@phosphor-icons/react/dist/csr/ArrowDown'
import { ArrowUp } from '@phosphor-icons/react/dist/csr/ArrowUp'

import {
  progression,
  quiz as quizApi,
  serveurDisponible,
  type NiveauDeBadge,
  type EtapeAPasser,
  type QuizAPasser,
  type ReponseSaisie,
  type ResultatDeMonQuiz,
} from '../api/server'
import { PageHead, RowItem, Statut, Steps } from '../components/kit'
import { EnteteQuizEleve } from '../components/EnteteEleve'
import { FiltreMatiere, Sections, useMatiereChoisie, useMatieres } from '../components/Rangement'
import { compteDe, ranger } from '../lib/rangement'
import { compterResultat, LIBELLE_DU_STATUT, statutDe, type StatutDeQuestion } from '../lib/quizResultat'
import { OuvrirUnQuiz } from '../components/QuizDejaFait'
import { MomentDeReussite, celebrer, vibrer } from '../components/Reussite'
import {
  Banner,
  Button,
  Card,
  Chip,
  Icon,
  EmptyState,
  Field,
  Skeleton,
  TextInput,
} from '../components/ui'
import { useSession } from '../app/session'
import { MotDeChouette } from '../components/Chouette'
import { oublierQuizAFaire } from '../lib/quizAFaire'
import {
  envoyerLesReponses,
  enMots,
  estUneCoupure,
  garderPassage,
  lirePassage,
  oublierPassage,
  type Passage,
  type ReponseEnAttente,
} from '../lib/passage-quiz'
import { useAsync } from '../lib/useAsync'
import { Actions, AllerA, PreparerAvecLAssistant, SEntrainerAvecLAssistant } from '../components/ActionVide'

/**
 * Les quiz, côté site (lot 13, 30/10).
 *
 * =========================================================================
 * Ce que ce fichier ne fait jamais
 * =========================================================================
 *
 * **Il ne sait pas quelle réponse est la bonne, et ne peut pas le savoir.**
 *
 * `quiz_answers.correcte` n'a aucune politique de lecture (migration 0062),
 * parce que RLS filtre des lignes et non des colonnes : il n'existe pas de
 * façon de rendre la table lisible en cachant cette colonne. Les étapes
 * sortent par une fonction qui n'émet pas la correction, et chaque réponse se
 * fait corriger par le serveur.
 *
 * Un navigateur est encore plus ouvert qu'un APK : l'onglet réseau montre
 * chaque réponse de l'API, sans rien installer. Si la correction descendait,
 * le quiz ne mesurerait rien du tout.
 *
 * Donc pas de mode simulé pour ces écrans : sans serveur, ils le disent.
 */

/**
 * Les quatre types de quiz, tous actifs depuis le 14/12.
 *
 * Trois d'entre eux ont été nommés ici et grisés pendant six semaines. Les
 * rendre actifs a demandé plus que d'ôter un drapeau : élargir
 * `quizzes.kind`, ajouter le vis-à-vis d'un appariement, apprendre à
 * `corriger_etape` que son tableau est parfois une suite, et écrire la saisie
 * et le passage des trois — ici et sur le téléphone.
 */
const TYPES = [
  {
    code: 'QA',
    titre: 'Question – réponses',
    quoi: 'Une question, plusieurs réponses, une ou plusieurs vraies.',
    exemple: 'Quel est ce drapeau ? Combien font 7 × 8 ?',
    disponible: true,
  },
  {
    code: 'TF',
    titre: 'Vrai ou faux',
    quoi: 'Une affirmation, deux réponses.',
    exemple: 'La Guinée a obtenu son indépendance en 1958.',
    disponible: true,
  },
  {
    code: 'ORDER',
    titre: 'Remettre dans l’ordre',
    quoi: 'Des événements à replacer sur une frise.',
    exemple: 'Les étapes de la photosynthèse, dans l’ordre.',
    disponible: true,
  },
  {
    code: 'MATCH',
    titre: 'Associer deux colonnes',
    quoi: 'Un mot, sa définition.',
    exemple: 'Conakry – Guinée, Bamako – Mali.',
    disponible: true,
  },
] as const

/**
 * L'écran des types, en rangées empilées.
 *
 * Les types à venir sont **affichés et inertes**, pas cachés. Une liste à un
 * seul élément n'est pas une liste — c'est un bouton, et on se demande
 * pourquoi il a fallu un écran. Les nommer dit deux choses utiles : que ce
 * n'est pas tout ce qu'il y aura, et à quoi s'attendre.
 */
export function TypesDeQuiz() {
  const navigate = useNavigate()

  return (
    <div className="screen">
      <PageHead
        title="Créer un quiz"
      />

      {!serveurDisponible && (
        <Banner tone="attente">
          Cette page est indisponible pour le moment. Réessayez plus tard.
        </Banner>
      )}

      <div className="rows">
        {TYPES.map((type) => (
          <RowItem
            key={type.code}
            icon="clipboard"
            tone={type.disponible ? 'violette' : 'neutre'}
            title={type.titre}
            end={type.disponible ? undefined : <Chip>Bientôt</Chip>}
            onClick={
              type.disponible
                ? () => navigate(`/quiz/nouveau?type=${type.code}`)
                : undefined
            }
          />
        ))}
      </div>
    </div>
  )
}

interface LigneReponse {
  libelle: string
  correcte: boolean
  /** Le vis-à-vis, pour un quiz `MATCH`. Vide pour les trois autres types. */
  paire: string
}

/** Le type, ramené à l'un des quatre. Un code inconnu vaut `QA`. */
function formeDe(type: string): 'QA' | 'TF' | 'ORDER' | 'MATCH' {
  return type === 'TF' || type === 'ORDER' || type === 'MATCH' ? type : 'QA'
}

/**
 * Les réponses d'une étape neuve, selon le type.
 *
 * Un vrai ou faux a ses deux réponses d'avance. Les faire taper serait
 * demander au professeur d'écrire « Vrai » et « Faux » à chaque étape, et
 * laisser passer « vrai » et « VRAI », qui s'afficheraient tels quels à
 * l'élève. Il ne reste qu'à dire laquelle des deux est vraie.
 */
function reponsesDeDepart(type: string): LigneReponse[] {
  return formeDe(type) === 'TF'
    ? [
        { libelle: 'Vrai', correcte: false, paire: '' },
        { libelle: 'Faux', correcte: false, paire: '' },
      ]
    : [
        { libelle: '', correcte: false, paire: '' },
        { libelle: '', correcte: false, paire: '' },
      ]
}

/**
 * La saisie, étape par étape.
 *
 * --- Le brouillon vit en base dès la première étape -------------------
 *
 * Chaque « Continuer » envoie l'étape au serveur avant d'en ouvrir une neuve.
 * Garder huit étapes dans l'état de React aurait été plus simple, et aurait
 * tout perdu au premier rafraîchissement de la page — ce qui, dans un
 * navigateur, arrive par accident : un `F5`, un clic sur un lien, un
 * téléphone qui recharge l'onglet.
 *
 * --- Ce que cet écran refuse, et pourquoi ici --------------------------
 *
 * Une étape sans réponse marquée vraie ne peut être réussie par personne, et
 * **cela ne se voit qu'en passant le quiz** : l'auteur voit un écran complet.
 *
 * Le serveur refuse à la publication, et c'est la barrière qui compte.
 * Refuser dès « Continuer » change ce que la personne vit : elle corrige
 * l'étape qu'elle a sous les yeux, au lieu d'apprendre vingt minutes plus
 * tard que la troisième d'entre huit est à reprendre.
 */
export function NouveauQuiz() {
  const navigate = useNavigate()
  const requete = new URLSearchParams(window.location.search)
  const type = requete.get('type') ?? 'QA'

  /*
   * =======================================================================
   * « Continuer » forkait un second quiz (corrigé le 08/11)
   * =======================================================================
   *
   * Cet écran sert deux routes : `/quiz/nouveau` et `/quiz/:quizId/saisie`.
   * Il ne lisait **ni** le paramètre de route, **ni** le `?depart=` que
   * `MesQuiz` lui passe. Donc toucher un brouillon dans « Mes quiz » :
   *
   *   * partait sur `quizId = null` → l'écran redemandait un titre et
   *     `creer()` ouvrait **un deuxième quiz**, laissant le premier intact ;
   *   * repartait de la position 1 → et comme `enregistrer_etape` fait
   *     `on conflict (quiz_id, position) do update`, enregistrer là
   *     **écrasait l'étape 1** du quiz au lieu d'ajouter la suivante.
   *
   * Rien ne levait dans les deux cas. Le professeur accumulait des
   * brouillons et perdait sa première question sans qu'on le lui dise.
   *
   * Les deux paramètres étaient passés, écrits dans l'URL, et jamais lus.
   * Le serveur, lui, sait modifier depuis toujours : c'est l'`on conflict`
   * ci-dessus. Il ne manquait que de lui dire où.
   */
  const { quizId: idDeLaRoute } = useParams()
  const depart = Number.parseInt(requete.get('depart') ?? '', 10)
  const premiere = Number.isFinite(depart) && depart >= 1 ? depart : 1

  const [quizId, setQuizId] = useState<string | null>(idDeLaRoute ?? null)
  const [titre, setTitre] = useState('')
  const [position, setPosition] = useState(premiere)
  // Les étapes déjà en base : `depart` est la première **à écrire**, donc il
  // y en a une de moins derrière. Sans cela, « Étape 5/4 » s'afficherait.
  const [enregistrees, setEnregistrees] = useState(premiere - 1)

  const [secondes, setSecondes] = useState('10')
  const [question, setQuestion] = useState('')
  // Pourquoi c'est la bonne réponse (25/12) : l'élève la lit après avoir répondu.
  const [explication, setExplication] = useState('')
  const forme = formeDe(type)
  const [reponses, setReponses] = useState<LigneReponse[]>(() =>
    reponsesDeDepart(type),
  )

  const [image, setImage] = useState<File | null>(null)
  const [imageCle, setImageCle] = useState<string | null>(null)
  const [apercu, setApercu] = useState<string | null>(null)

  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  // L'aperçu local est une URL d'objet : la révoquer évite de garder le
  // fichier en mémoire après qu'on l'a remplacé.
  useEffect(() => {
    if (!image) {
      setApercu(null)
      return
    }
    const url = URL.createObjectURL(image)
    setApercu(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  const total = position > enregistrees ? position : enregistrees

  /**
   * Ce qui manque, ou `null`. **Une** phrase, la première qui bloque :
   * énumérer trois manques à la fois donne un pavé qu'on ne lit pas.
   */
  function cequiManque(): string | null {
    if (!quizId && titre.trim() === '') {
      return 'Donnez un titre à votre quiz — c’est ce que les élèves verront.'
    }
    if (question.trim() === '') {
      return 'Écrivez la question ou le contexte de cette étape.'
    }
    const remplies = reponses.filter((r) => r.libelle.trim() !== '')
    if (remplies.length < 2) {
      return 'Il faut au moins deux réponses : une seule n’est pas une question.'
    }
    /*
     * Ce qui manque dépend du type, et c'est la même règle que le serveur
     * applique — `refusDeLaSaisie`, dans `quiz-formes.ts`. Elle est écrite
     * deux fois, et c'est assumé : ici elle évite un aller-retour et nomme le
     * manque pendant qu'on le regarde ; là-bas elle tient, parce qu'un écran
     * n'est pas une garde.
     */
    if (forme === 'TF') {
      if (remplies.filter((r) => r.correcte).length !== 1) {
        return 'Dites laquelle des deux est vraie.'
      }
    } else if (forme === 'ORDER') {
      if (remplies.some((r) => r.correcte)) {
        return 'Ici, c’est l’ordre de saisie qui fait la réponse : rien à cocher.'
      }
    } else if (forme === 'MATCH') {
      if (remplies.some((r) => r.paire.trim() === '')) {
        return 'Chaque mot attend son vis-à-vis.'
      }
      const mots = remplies.map((r) => r.paire.trim().toLowerCase())
      if (new Set(mots).size !== mots.length) {
        /*
         * La correction compare des mots, pas des identifiants — parce que
         * rendre l'identifiant du vis-à-vis donnerait l'appariement. Deux
         * « 1789 » à droite, et l'élève a raison des deux côtés.
         */
        return (
          'Deux vis-à-vis identiques : la correction ne saurait pas les '
          + 'départager.'
        )
      }
    } else if (!remplies.some((r) => r.correcte)) {
      return (
        'Marquez au moins une réponse comme vraie. Sans cela, personne ne '
        + 'peut réussir cette étape — et rien ne le montrerait.'
      )
    }
    const n = Number(secondes)
    if (!Number.isInteger(n) || n < 3 || n > 300) {
      return 'Le temps doit être un nombre entre 3 et 300 secondes.'
    }
    return null
  }

  async function enregistrer(): Promise<string | null> {
    const manque = cequiManque()
    if (manque) {
      setErreur(manque)
      return null
    }

    setOccupe(true)
    setErreur(null)
    try {
      const id =
        quizId ?? (await quizApi.creer({ titre: titre.trim(), kind: type })).quizId

      /*
       * L'image part AVANT l'étape, et sa clé n'est posée qu'une fois arrivée.
       *
       * L'inverse donnerait une étape qui pointe vers un fichier absent si
       * l'envoi échoue, et l'écran de passage montrerait le « ? » prévu pour
       * l'absence d'image : un envoi raté se lirait comme une étape sans
       * image.
       */
      const cle =
        imageCle ?? (image ? await quizApi.deposerImage(image) : undefined)

      await quizApi.etape(id, {
        position,
        secondes: Number(secondes),
        question: question.trim(),
        imagePath: cle,
        explication: explication.trim(),
        reponses: reponses
          .filter((r) => r.libelle.trim() !== '')
          .map<ReponseSaisie>((r) => ({
            libelle: r.libelle.trim(),
            correcte: r.correcte,
            ...(forme === 'MATCH' ? { paire: r.paire.trim() } : {}),
          })),
      })

      setQuizId(id)
      setImageCle(cle ?? null)
      setEnregistrees((n) => (position > n ? position : n))
      setOccupe(false)
      return id
    } catch (cause) {
      setOccupe(false)
      setErreur(
        cause instanceof Error
          ? `${cause.message} Ce que vous voyez n’est pas perdu, et les `
            + `étapes précédentes sont enregistrées.`
          : 'L’étape n’a pas pu être envoyée.',
      )
      return null
    }
  }

  async function continuer() {
    if (!(await enregistrer())) return
    setPosition((n) => n + 1)
    // Une étape neuve, pas la précédente réécrite : vider les champs est ce
    // qui distingue « j'en ajoute une » de « je corrige celle-là ».
    setQuestion('')
    setExplication('')
    setSecondes('10')
    setImage(null)
    setImageCle(null)
    setReponses(reponsesDeDepart(type))
  }

  async function terminer() {
    const id = await enregistrer()
    if (!id) return
    navigate(`/quiz/${id}/lancer?etapes=${Math.max(enregistrees, position)}`)
  }

  const manque = cequiManque()

  return (
    <div className="screen screen--narrow">
      <PageHead
        title={`Étape ${position}/${total}`}
      />

      <Steps
        labels={Array.from({ length: total }, (_, i) => `${i + 1}`)}
        current={position - 1}
      />

      <Card>
        {!quizId && (
          <Field label="Titre du quiz">
            <TextInput
              value={titre}
              maxLength={120}
              onChange={(e) => setTitre(e.target.value)}
            />
          </Field>
        )}

        <Field label="Temps de réponse (secondes)">
          <TextInput
            value={secondes}
            inputMode="numeric"
            onChange={(e) => setSecondes(e.target.value)}
          />
        </Field>

        {/*
          L'image est facultative, et son absence ne se montre plus (19/12).

          Le « ? » de repli et sa phrase prenaient la moitié de la carte pour
          dire qu'il n'y avait rien : le propriétaire les a retirés, des deux
          côtés. Sans image, l'élève voit la question seule ; ici, seulement
          le bouton pour en ajouter une, et l'aperçu une fois choisie.
        */}
        <Field label="Image (facultative)">
          <div className="quizimg">
            {apercu ? (
              <div className="quizimg__cadre">
                <img src={apercu} alt="" className="quizimg__apercu" />
              </div>
            ) : null}
            <div className="stack">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  setImage(e.target.files?.[0] ?? null)
                  setImageCle(null)
                  setErreur(null)
                }}
              />
            </div>
          </div>
        </Field>

        <Field label="Question ou contexte">
          <textarea
            className="field__input quizarea"
            rows={3}
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </Field>

        <Field
          label={
            forme === 'ORDER'
              ? 'Les éléments, dans le BON ordre'
              : forme === 'MATCH'
                ? 'Les couples'
                : 'Réponses'
          }
        >
          {/*
            Ce qu'on saisit dépend du type, et chacun dit sa règle en une
            phrase : un professeur qui ouvre « remettre dans l'ordre » ne doit
            pas chercher où cocher la bonne réponse — il n'y en a pas, l'ordre
            la porte.
          */}
          <p className="muted">
            {forme === 'TF'
              ? 'Dites laquelle des deux est vraie.'
              : forme === 'ORDER'
                ? 'Écrivez-les dans le bon ordre. Vos élèves les recevront mélangés.'
                : forme === 'MATCH'
                  ? 'Un mot, puis son vis-à-vis. Vos élèves recevront la colonne de droite mélangée.'
                  : 'Cochez les réponses vraies. Plusieurs peuvent l’être.'}
          </p>
          <div className="stack">
            {reponses.map((reponse, i) => {
              const maj = (champs: Partial<LigneReponse>) =>
                setReponses((liste) =>
                  liste.map((r, j) => (j === i ? { ...r, ...champs } : r)),
                )
              const deplacer = (vers: number) =>
                setReponses((liste) => {
                  const copie = [...liste]
                  const [pris] = copie.splice(i, 1)
                  copie.splice(vers, 0, pris!)
                  return copie
                })
              const retirer =
                reponses.length > 2 ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setReponses((liste) => liste.filter((_, j) => j !== i))
                    }
                  >
                    Retirer
                  </Button>
                ) : null

              if (forme === 'TF') {
                return (
                  <button
                    key={i}
                    type="button"
                    className="choice"
                    aria-pressed={reponse.correcte}
                    onClick={() =>
                      // Une seule des deux : choisir l'une défait l'autre,
                      // sinon « les deux sont vraies » serait saisissable.
                      setReponses((liste) =>
                        liste.map((r, j) => ({ ...r, correcte: j === i })),
                      )
                    }
                  >
                    {reponse.libelle}
                  </button>
                )
              }

              if (forme === 'ORDER') {
                return (
                  <div className="quizrep" key={i}>
                    {/* Le rang en chiffre : c'est lui qu'on lit, et c'est lui
                        la réponse. */}
                    <span className="quizrep__rang">{i + 1}</span>
                    <TextInput
                      value={reponse.libelle}
                      maxLength={200}
                      placeholder={`Élément ${i + 1}`}
                      aria-label={`Élément ${i + 1}`}
                      onChange={(e) => maj({ libelle: e.target.value })}
                    />
                    {/* Des flèches (22/12) : écrits, « Monter » et
                        « Descendre » ne laissaient plus de place au champ
                        sur un téléphone. */}
                    <button
                      type="button"
                      className="quizrep__geste"
                      aria-label={`Monter l’élément ${i + 1}`}
                      disabled={i === 0}
                      onClick={() => deplacer(i - 1)}
                    >
                      <ArrowUp size={20} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="quizrep__geste"
                      aria-label={`Descendre l’élément ${i + 1}`}
                      disabled={i === reponses.length - 1}
                      onClick={() => deplacer(i + 1)}
                    >
                      <ArrowDown size={20} weight="bold" aria-hidden="true" />
                    </button>
                    {retirer}
                  </div>
                )
              }

              if (forme === 'MATCH') {
                return (
                  <div className="quizrep" key={i}>
                    <TextInput
                      value={reponse.libelle}
                      maxLength={200}
                      placeholder="Le mot"
                      aria-label={`Mot ${i + 1}`}
                      onChange={(e) => maj({ libelle: e.target.value })}
                    />
                    <TextInput
                      value={reponse.paire}
                      maxLength={200}
                      placeholder="Son vis-à-vis"
                      aria-label={`Vis-à-vis ${i + 1}`}
                      onChange={(e) => maj({ paire: e.target.value })}
                    />
                    {retirer}
                  </div>
                )
              }

              return (
                <div className="quizrep" key={i}>
                  <label className="quizrep__marque">
                    <input
                      type="checkbox"
                      checked={reponse.correcte}
                      onChange={() => maj({ correcte: !reponse.correcte })}
                    />
                    {/* Le mot en clair, et pas qu'une case : sur un écran où
                        la question aussi se saisit, « vraie » évite
                        l'hésitation sur ce qu'on coche. */}
                    <span>{reponse.correcte ? 'Vraie' : 'Fausse'}</span>
                  </label>
                  <TextInput
                    value={reponse.libelle}
                    maxLength={200}
                    placeholder={`Réponse ${i + 1}`}
                    aria-label={`Réponse ${i + 1}`}
                    onChange={(e) => maj({ libelle: e.target.value })}
                  />
                  {retirer}
                </div>
              )
            })}
          </div>
          {/* Un vrai ou faux en a deux, et c'est sa définition. */}
          {forme !== 'TF' && reponses.length < 8 && (
            <Button
              variant="ghost"
              onClick={() =>
                setReponses((liste) => [
                  ...liste,
                  { libelle: '', correcte: false, paire: '' },
                ])
              }
            >
              {forme === 'ORDER'
                ? 'Ajouter un élément'
                : forme === 'MATCH'
                  ? 'Ajouter un couple'
                  : 'Ajouter une réponse'}
            </Button>
          )}
        </Field>

        <Field
          label="Explication (facultatif)"
          hint="Une ou deux phrases : pourquoi c’est la bonne réponse. L’élève la lit après avoir répondu."
        >
          <textarea
            className="field__input quizarea"
            rows={2}
            maxLength={600}
            value={explication}
            onChange={(e) => setExplication(e.target.value)}
          />
        </Field>

        {erreur && <Banner tone="ko">{erreur}</Banner>}
        {!erreur && manque && <p className="muted">{manque}</p>}

        {/*
          « Continuer » est l'action principale, et non « Terminer ».

          Sur un quiz de six étapes, « Continuer » est cliqué cinq fois et
          « Terminer » une. Mettre en avant le geste rare ferait terminer par
          mégarde des quiz d'une étape.
        */}
        <div className="row-actions">
          <Button onClick={continuer} disabled={occupe}>
            Continuer
          </Button>
          <Button variant="ghost" onClick={terminer} disabled={occupe}>
            Terminer
          </Button>
        </div>
      </Card>
    </div>
  )
}

/**
 * Après « Terminer » : tester, ou lancer.
 *
 * **« Lancer » veut dire publier.** La demande ne définissait pas le mot, et
 * deux lectures tenaient — publier, ou ouvrir une séance en direct à la
 * manière d'un Kahoot. C'est publier qui est fait, parce que la demande dit
 * aussi « le quiz apparaît dans le compte des élèves et au catalogue » : un
 * quiz en direct ne vit pas dans un catalogue, il vit pendant six minutes.
 *
 * Le bouton dit donc ce qu'il fait. Un mot qui peut vouloir dire deux choses
 * n'informe personne.
 */
export function LancerQuiz() {
  const { quizId = '' } = useParams()
  const navigate = useNavigate()
  const etapes = Number(
    new URLSearchParams(window.location.search).get('etapes') ?? '0',
  )

  const [occupe, setOccupe] = useState(false)
  const [publie, setPublie] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function lancer() {
    setOccupe(true)
    setErreur(null)
    try {
      await quizApi.publier(quizId)
      setPublie(true)
      void celebrer()
    } catch (cause) {
      setErreur(
        cause instanceof Error ? cause.message : 'La publication a échoué.',
      )
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div className="screen">
      <PageHead title="Votre quiz" />

      {/*
        Jamais de confettis sans phrase (21/12) : la chouette dit ce qui
        vient d'arriver. Avant le lancement, elle ne dit rien de ce que
        voient les élèves : l'écran ne lit pas le statut du quiz.
      */}
      <MotDeChouette pose={publie ? 'bravo' : 'lit'}>
        {publie
          ? 'Votre quiz est en ligne. Vos élèves le voient maintenant dans '
            + 'leurs quiz gratuits.'
          : etapes > 1
            ? `${etapes} étapes enregistrées. Testez votre quiz, puis lancez-le.`
            : 'Votre quiz est enregistré. Testez-le, puis lancez-le.'}
      </MotDeChouette>

      <div className="rows">
        <RowItem
          icon="play"
          tone="violette"
          title="Tester le quiz"
          onClick={() => navigate(`/quiz/${quizId}/essai`)}
        />
        <RowItem
          icon={publie ? 'search' : 'send'}
          tone="ok"
          title={publie ? 'Voir au catalogue' : 'Lancer le quiz'}
          onClick={
            occupe ? undefined : publie ? () => navigate('/quiz') : lancer
          }
        />
      </div>

      {erreur && <Banner tone="ko">{erreur}</Banner>}

      <p className="muted">
        Un quiz publié reste modifiable : vos élèves verront la nouvelle
        version la prochaine fois qu’ils l’ouvriront.
      </p>
    </div>
  )
}

/**
 * Passer un quiz.
 *
 * --- Ce que « le temps est écoulé » veut dire -------------------------
 *
 * À zéro, l'étape se ferme et compte comme **non répondue**, pas comme
 * fausse. « 3 sur 10 » et « 3 sur 10, dont 5 fois le temps a manqué » ne
 * disent pas la même chose : le premier dit qu'on ne sait pas, le second
 * qu'on est trop lent, et le remède n'est pas le même.
 *
 * Rien n'est enregistré : voir `corriger_etape`, qui est `stable`. Écrire des
 * notes avant que ce barème soit confirmé mettrait la décision dans des
 * données, et une donnée fausse est la chose la plus chère à corriger.
 */
/**
 * Ce qu-une etape laisse derriere elle.
 *
 * `manquee` n-est pas `fausse` : le chrono est tombe sans rien de coche,
 * et le serveur ne l-inscrit pas (voir `expire` dans `corriger`). Dix
 * absences disent que le temps est trop court ; dix erreurs disent que la
 * question est mal comprise. Les confondre efface la difference.
 */
// Le type `Passage` vit dans `lib/passage-quiz.ts` depuis le 25/12 : il se
// garde sur l'appareil, et gagne le statut « attente ».

/**
 * Un visiteur sur un quiz (22/12).
 *
 * Les adresses `/quiz` et `/quiz/:id` s'ouvrent sans compte, mais le serveur
 * ne rend un quiz qu'à un compte : le visiteur lisait « Connectez-vous pour
 * continuer. » dans un bandeau rouge, avec « Réessayer » qui échouait de
 * nouveau. On lui dit donc ce qu'il faut, et on le ramène ici après la
 * connexion.
 */
/**
 * Une question du résultat : son verdict, puis ce qu'il fallait répondre.
 *
 * « Votre réponse » ne paraît que sur une erreur, et seulement à la fin d'un
 * passage : le serveur ne garde pas les cases cochées. Une question sans
 * réponse ne montre pas sa correction : elle ne sort qu'après la réponse.
 */
function QuestionDuResultat({
  rang,
  question,
  statut,
  correctes,
  choisies,
  explication,
}: {
  rang: number
  question: string
  statut: StatutDeQuestion
  correctes: string[] | null
  choisies?: string[]
  /** Pourquoi, écrit par le professeur (lot 3, 25/12). */
  explication?: string | null
}) {
  return (
    <Card>
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong>
            {rang}. {question}
          </strong>
          <Statut
            ton={statut === 'juste' ? 'ok' : statut === 'fausse' ? 'ko' : 'attente'}
            icon={statut === 'juste' ? 'check' : statut === 'manquee' ? 'clock' : undefined}
          >
            {LIBELLE_DU_STATUT[statut]}
          </Statut>
        </div>

        {statut === 'attente' ? (
          <p className="muted">Votre réponse est gardée sur cet appareil. Sa correction s’affichera dès qu’elle sera envoyée.</p>
        ) : correctes ? (
          <RowItem icon="check" title="Bonne réponse" sub={correctes.join(' · ') || '—'} />
        ) : (
          <p className="muted">Refaites le quiz pour y répondre : sa correction s’affichera ici.</p>
        )}

        {(statut === 'fausse' || statut === 'attente') && choisies ? (
          <RowItem title="Votre réponse" sub={choisies.join(' · ') || '—'} />
        ) : null}

        {explication && statut !== 'attente' ? <p className="quiz-explication">{explication}</p> : null}
      </div>
    </Card>
  )
}

/**
 * Le résultat d'un quiz déjà fait (24/12) : `/quiz/:quizId/mon-resultat`.
 *
 * On y arrive par « Voir le résultat », en touchant un quiz « Fait ». Le
 * score est celui que le serveur a inscrit, et la croix ramène à la liste.
 */
export function MonResultatDeQuiz() {
  const { quizId = '' } = useParams()
  const { session } = useSession()
  const charger = useCallback(() => quizApi.monResultat(quizId), [quizId])
  const resultat = useAsync<ResultatDeMonQuiz>(charger)

  if (!session) return <InvitationAuxQuiz />
  if (resultat.loading) return <Skeleton />
  if (resultat.error || !resultat.data) {
    // Le serveur dit pourquoi (« Vous n'avez pas encore passé ce quiz. ») : on offre de le passer.
    return (
      <div className="screen screen--narrow stack">
        <MotDeChouette
          pose="oups"
          action={
            <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
              <Link className="btn btn--primary" to={`/quiz/${quizId}`}>Passer ce quiz</Link>
              <Link className="btn btn--ghost" to="/quiz">Voir les quiz</Link>
            </div>
          }
        >
          {resultat.error ?? 'Ce résultat n’a pas pu être chargé.'}
        </MotDeChouette>
      </div>
    )
  }

  const { title, etapes, steps } = resultat.data
  const compte = compterResultat(steps)
  return (
    <div className="screen screen--narrow stack stack--loose">
      <header className="quiz-tete">
        <h1 className="pagehead__title">{title}</h1>
        <Link className="fermer-page" to="/quiz" aria-label="Fermer le résultat">
          <Icon name="close" size={22} />
        </Link>
      </header>

      <Card>
        <div className="stack">
          <p className="quizscore">
            {compte.justes} sur {etapes}
          </p>
          <div className="rows">
            <RowItem title="Justes" end={`${compte.justes}`} />
            <RowItem title="Fausses" end={`${compte.fausses}`} />
            {compte.sans > 0 && <RowItem title="Sans réponse" end={`${compte.sans}`} />}
          </div>
        </div>
      </Card>

      <div className="stack stack--tight">
        {steps.map((etape) => (
          <QuestionDuResultat
            key={etape.position}
            rang={etape.position}
            question={etape.question}
            statut={statutDe(etape)}
            correctes={etape.correctes}
            explication={etape.explication}
          />
        ))}
      </div>

      <Link className="btn btn--ghost" to={`/quiz/${quizId}`}>
        Refaire le quiz
      </Link>
    </div>
  )
}

function InvitationAuxQuiz() {
  const ici = useLocation()
  return (
    <div className="screen screen--narrow stack">
      <MotDeChouette
        pose="salue"
        action={
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Link className="btn btn--primary" to="/inscription/eleve">
              Créer mon compte gratuit
            </Link>
            <Link className="btn btn--ghost" to="/connexion" state={{ from: ici }}>
              Me connecter
            </Link>
          </div>
        }
      >
        Les quiz se passent avec un compte. Il est gratuit, et il garde vos points.
      </MotDeChouette>
    </div>
  )
}

export function PasserQuiz({ essai = false }: { essai?: boolean }) {
  const { quizId = '' } = useParams()
  const { session } = useSession()

  const charger = useCallback(
    () => (essai ? quizApi.pourEssai(quizId) : quizApi.aPasser(quizId)),
    [essai, quizId],
  )
  const quiz = useAsync<QuizAPasser>(charger)

  const [index, setIndex] = useState(0)
  const [cochees, setCochees] = useState<string[]>([])
  /*
   * Deux types ne se cochent pas : ils s'arrangent (`ORDER`) ou s'apparient
   * (`MATCH`), et leur réponse est ordonnée.
   *
   * `ordre` porte les identifiants dans l'ordre où l'élève les a mis — le
   * serveur compare cette suite à celle des `position`. `couples` porte, pour
   * chaque mot, le vis-à-vis choisi : des mots et non des identifiants, parce
   * que c'est ce que le serveur a envoyé.
   */
  const [ordre, setOrdre] = useState<string[]>([])
  const [couples, setCouples] = useState<Record<string, string>>({})
  const [correction, setCorrection] = useState<{
    juste: boolean
    correctes: (string | { libelle: string; paire: string })[]
  } | null>(null)
  const [tempsEcoule, setTempsEcoule] = useState(false)
  const [restant, setRestant] = useState(0)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fini, setFini] = useState(false)
  const [pointsGagnes, setPointsGagnes] = useState(0)
  /*
   * Les bonnes réponses d'affilée (21/12, micro-action 6) : dites à partir
   * de trois, avec une vibration plus marquée. Une fausse remet à zéro, sans
   * un mot : on ne souligne que ce qui va bien. Une référence, parce que la
   * correction peut partir du chronomètre, hors du rendu courant.
   */
  const affileeRef = useRef(0)
  const [affilee, setAffilee] = useState(0)
  /*
   * La trace du passage, et non trois compteurs.
   *
   * L-ecran final montrait `justes / total` et trois nombres. Un eleve
   * qui lit « 4 / 7 » ne sait pas lesquelles, et c-est la seule chose
   * qu-il vienne chercher : la question ratee, et ce qu-il fallait
   * repondre. Les trois nombres se deduisent de la liste ; la liste ne
   * se deduit pas des trois nombres.
   *
   * Les libelles sont gardes, pas les identifiants : l-etape a disparu
   * de l-ecran quand on lit le resultat, et un `uuid` dans une colonne
   * « bonne reponse » n-apprend rien.
   */
  const [parcours, setParcours] = useState<Passage[]>([])
  /*
   * Une coupure en plein quiz (lot 2, 25/12) : la réponse est gardée sur
   * l'appareil (`attente`), l'élève passe à la suite (`gardee`), et tout
   * part au retour du réseau. Voir `lib/passage-quiz.ts`.
   */
  const [attente, setAttente] = useState<ReponseEnAttente[]>([])
  const [gardee, setGardee] = useState(false)
  // La question où le passage a repris, pour le dire une fois.
  const [reprise, setReprise] = useState<number | null>(null)
  const [restaure, setRestaure] = useState(false)
  // L'explication du professeur, rendue avec la correction (lot 3).
  const [explication, setExplication] = useState<string | null>(null)
  const compte = session?.userId ?? ''
  // Un passage réel se garde ; l'essai du professeur, jamais.
  const seGarde = !essai && compte !== ''

  const etape: EtapeAPasser | undefined = quiz.data?.steps[index]

  /*
   * Le quiz entier à l'ouverture (25/12) : les questions sont déjà là, les
   * images se chargent toutes maintenant. Une coupure à la question 6 ne
   * laisse pas un cadre vide.
   */
  useEffect(() => {
    for (const e of quiz.data?.steps ?? []) {
      if (e.imageUrl) new Image().src = e.imageUrl
    }
  }, [quiz.data])

  // La reprise : la question en cours, ce qui a été répondu, ce qui attend.
  useEffect(() => {
    if (!quiz.data || restaure) return
    setRestaure(true)
    if (!seGarde) return
    const garde = lirePassage(compte, quizId)
    if (!garde) return
    const total = quiz.data.steps.length
    setParcours(garde.parcours)
    setAttente(garde.attente)
    setPointsGagnes(garde.points)
    if (garde.index >= total || garde.parcours.length >= total) {
      setFini(true)
    } else {
      setIndex(garde.index)
      if (garde.parcours.length > 0) setReprise(garde.index)
    }
  }, [quiz.data, restaure, seGarde, compte, quizId])

  // Gardé à chaque pas ; oublié quand tout est envoyé et le résultat lu.
  useEffect(() => {
    if (!restaure || !seGarde || !quiz.data) return
    if (fini && attente.length === 0) {
      oublierPassage(compte, quizId)
      return
    }
    if (parcours.length === 0 && attente.length === 0) return
    garderPassage(compte, quizId, { index: gardee || correction ? index + 1 : index, parcours, attente, points: pointsGagnes })
  }, [restaure, seGarde, quiz.data, fini, attente, parcours, index, gardee, correction, pointsGagnes, compte, quizId])

  /*
   * L'envoi des réponses gardées : au retour du réseau, toutes les vingt
   * secondes, et une fois tout de suite. Une seule tournée à la fois.
   */
  const attenteRef = useRef(attente)
  attenteRef.current = attente
  const tournee = useRef(false)
  const synchroniser = useCallback(async () => {
    if (tournee.current || attenteRef.current.length === 0) return
    tournee.current = true
    try {
      const bilan = await envoyerLesReponses(attenteRef.current, (r) =>
        quizApi.corriger(r.etapeId, r.envoi, { essai: false, expire: r.expire }),
      )
      if (bilan.corrigees.length > 0) {
        setParcours((actuel) =>
          actuel.map((p, rang) => {
            const c = bilan.corrigees.find((x) => x.rang === rang)
            return c ? { ...p, statut: c.statut, correctes: c.correctes, explication: c.explication ?? null } : p
          }),
        )
        oublierQuizAFaire()
      }
      if (bilan.points) setPointsGagnes(bilan.points)
      setAttente(bilan.restent)
    } finally {
      tournee.current = false
    }
  }, [])

  useEffect(() => {
    if (attente.length === 0) return
    void synchroniser()
    const auRetour = () => void synchroniser()
    window.addEventListener('online', auRetour)
    const minuterie = window.setInterval(auRetour, 20_000)
    return () => {
      window.removeEventListener('online', auRetour)
      window.clearInterval(minuterie)
    }
  }, [attente.length, synchroniser])

  /*
   * La validation dans une ref, et appelée par l'horloge.
   *
   * Sans cela, l'effet qui porte le compte à rebours dépendrait de la
   * fonction, qui change à chaque frappe — et l'horloge redémarrerait à zéro
   * à chaque rendu. Le compte à rebours ne descendrait jamais.
   */
  const validerRef = useRef<(parLeTemps: boolean) => void>(() => {})

  const forme = formeDe(quiz.data?.kind ?? 'QA')

  /*
   * A-t-on répondu quelque chose ?
   *
   * Ce que « quelque chose » veut dire change avec le type : une case cochée,
   * un arrangement, ou TOUS les mots appariés. Un seul endroit le dit, pour
   * que le bouton « Valider » et le comptage des étapes manquées restent
   * d'accord — un appariement à moitié fait ne compte pas comme répondu.
   */
  const aRepondu =
    forme === 'ORDER'
      ? ordre.length > 0
      : forme === 'MATCH'
        ? etape !== undefined
          && etape.answers.length > 0
          && etape.answers.every((reponse) => couples[reponse.id])
        : cochees.length > 0

  /** Ce qui part au serveur : un ensemble, une suite, ou des vis-à-vis. */
  const aEnvoyer =
    forme === 'ORDER'
      ? ordre
      : forme === 'MATCH'
        ? // Les vis-à-vis dans l'ordre des mots : `corriger_etape` compare le
          // choix de rang i au vis-à-vis de la réponse de rang i.
          (etape?.answers ?? []).map((reponse) => couples[reponse.id] ?? '')
        : cochees

  const valider = useCallback(
    async (parLeTemps: boolean) => {
      if (!etape || correction || gardee || envoi) return
      setEnvoi(true)
      setTempsEcoule(parLeTemps)
      try {
        // `essai` passe au serveur : c'est lui qui décide d'inscrire ou non.
        // Sans ce troisième argument, la relecture de l'auteur comptait comme
        // un passage et il apparaissait dans ses propres résultats.
        // `expire` : le chrono est tombe sans rien de coche. On corrige —
        // l'eleve voit les bonnes reponses — mais rien ne s'inscrit, sinon
        // l'etape compterait comme fausse.
        const resultat = await quizApi.corriger(etape.id, aEnvoyer, {
          essai,
          expire: parLeTemps && !aRepondu,
        })
        setCorrection(resultat)
        setExplication(resultat.explication ?? null)
        if (resultat.pointsGagnes) setPointsGagnes(resultat.pointsGagnes)
        // Le serveur répond de nouveau : ce qui attendait part maintenant.
        if (attenteRef.current.length > 0) void synchroniser()
        // Le compteur des quiz à faire se relit au prochain passage.
        oublierQuizAFaire()
        // Le retour au doigt (20/12) : une vibration brève sur une bonne réponse.
        if (resultat.juste && !parLeTemps) vibrer(30)
        affileeRef.current = resultat.juste && !(parLeTemps && !aRepondu) ? affileeRef.current + 1 : 0
        setAffilee(affileeRef.current)
        if (affileeRef.current >= 3) vibrer(70)

        /*
         * Ce qu'on a répondu et ce qu'il fallait, en mots, tant que l'étape
         * est là. La forme suit le type : des libellés pour `QA` et `TF`, une
         * suite pour `ORDER`, des couples pour `MATCH`.
         */
        const nom = (id: string) =>
          etape.answers.find((reponse) => reponse.id === id)?.libelle ?? '?'
        const libelles = (
          valeurs: (string | { libelle: string; paire: string })[],
        ) =>
          valeurs.map((v) =>
            typeof v === 'string' ? nom(v) : `${v.libelle} → ${v.paire}`,
          )
        const choisies =
          forme === 'MATCH'
            ? etape.answers.map(
                (r) => `${r.libelle} → ${couples[r.id] ?? '—'}`,
              )
            : libelles(forme === 'ORDER' ? ordre : cochees)

        setParcours((liste) => [
          ...liste,
          {
            question: etape.question,
            statut:
              parLeTemps && !aRepondu
                ? 'manquee'
                : resultat.juste
                  ? 'juste'
                  : 'fausse',
            choisies,
            correctes: libelles(resultat.correctes),
            explication: resultat.explication ?? null,
          },
        ])
      } catch (cause) {
        /*
         * Une coupure, pendant un vrai passage (25/12) : la réponse est
         * gardée sur l'appareil, et l'élève continue. Elle partira au retour
         * du réseau ; sa correction s'affichera alors dans le résultat.
         */
        if (seGarde && estUneCoupure(cause)) {
          const noms = Object.fromEntries(etape.answers.map((r) => [r.id, r.libelle]))
          const choisies =
            forme === 'MATCH'
              ? etape.answers.map((r) => `${r.libelle} → ${couples[r.id] ?? '—'}`)
              : enMots(forme === 'ORDER' ? ordre : cochees, noms)
          const rang = parcours.length
          setParcours((liste) => [
            ...liste,
            { question: etape.question, statut: 'attente', choisies, correctes: [] },
          ])
          setAttente((liste) => [
            ...liste,
            { etapeId: etape.id, rang, envoi: aEnvoyer, expire: parLeTemps && !aRepondu, noms },
          ])
          setGardee(true)
          return
        }
        /*
         * On ne compte rien quand la correction n'aboutit pas : compter faux
         * donnerait une note qui dépend du réseau.
         */
        setErreur(
          cause instanceof Error
            ? cause.message
            : 'La correction n’a pas abouti. Réessayez.',
        )
      } finally {
        setEnvoi(false)
      }
    },
    [aEnvoyer, aRepondu, cochees, correction, couples, envoi, etape, forme, ordre, gardee, parcours.length, seGarde, synchroniser],
  )

  validerRef.current = (parLeTemps) => void valider(parLeTemps)

  useEffect(() => {
    if (!etape) return
    setRestant(etape.secondes)
    setCochees([])
    /*
     * L'arrangement part de ce que le serveur a envoyé — déjà mélangé par
     * lui. Il se pose ici, au changement d'étape, et non pendant le rendu :
     * recalculé à chaque rendu, il se déferait à chaque seconde du compte à
     * rebours, sous les doigts de l'élève.
     */
    setOrdre(etape.answers.map((reponse) => reponse.id))
    setCouples({})
    setCorrection(null)
    setGardee(false)
    setExplication(null)
    setTempsEcoule(false)

    const horloge = window.setInterval(() => {
      setRestant((n) => {
        if (n <= 1) {
          window.clearInterval(horloge)
          validerRef.current(true)
          return 0
        }
        return n - 1
      })
    }, 1000)

    return () => window.clearInterval(horloge)
  }, [etape])

  /*
   * Le nombre d-etapes, lu avant les retours anticipes.
   *
   * Il se lisait apres, ou il ne servait qu-a l-affichage. L-effet qui
   * suit en a besoin, et un crochet place sous un `return` conditionnel
   * casse l-ordre des crochets : c-est l-erreur React #310, celle qui a
   * blanchi `/inscription` le 08/11. Le `?? 0` tient la premiere passe,
   * ou les donnees ne sont pas encore la.
   */
  const total = quiz.data?.steps.length ?? 0

  /*
   * La correction vient à l'écran (22/12). Sur un téléphone, un quiz à ranger
   * ou à relier est plus haut que l'écran : la phrase qui nomme la bonne
   * réponse arrivait dessous, et l'élève passait à la suite sans l'avoir lue.
   */
  const verdict = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bloc = verdict.current
    if (!correction || !bloc) return
    const cadre = bloc.getBoundingClientRect()
    // Déjà visible, entre l'en-tête du quiz et le bouton du bas : on ne bouge rien.
    if (cadre.top >= 140 && cadre.bottom <= window.innerHeight - 170) return
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    bloc.scrollIntoView({ block: 'center', behavior: reduit ? 'auto' : 'smooth' })
  }, [correction])

  /*
   * Le temps ecoule passe a la suite tout seul.
   *
   * Demande du 15/11. Le chrono corrigeait l-etape et s-arretait la :
   * l-ecran attendait un clic sur « Suivant » qui ne venait pas, et un
   * quiz minute se terminait sur une etape figee.
   *
   * --- Pourquoi deux secondes et demie, et non zero ------------------
   *
   * Passer a l-instant ou le chrono tombe ferait disparaitre la bonne
   * reponse avant qu-on l-ait lue. Elle vient de s-afficher en vert, et
   * c-est ce qu-on vient apprendre — l-ecran des reponses le dit deja :
   * « la bonne reponse est verte qu-on l-ait cochee ou non ».
   *
   * Le delai ne s-applique qu-au temps ecoule. Une reponse donnee a la
   * main garde son bouton : on choisit alors quand on a fini de lire.
   */
  useEffect(() => {
    if (!tempsEcoule || (!correction && !gardee)) return

    const suite = window.setTimeout(() => {
      if (index + 1 >= total) setFini(true)
      else setIndex((n) => n + 1)
    }, 2500)

    return () => window.clearTimeout(suite)
  }, [tempsEcoule, correction, gardee, index, total])

  if (!session) return <InvitationAuxQuiz />
  if (quiz.loading) return <Skeleton />
  if (quiz.error || !quiz.data) {
    // Une sortie (21/12) : le bandeau seul était une impasse. La phrase du
    // serveur reste (« Cette épreuve se passe du lundi 11 au dimanche 17… »).
    return (
      <div className="screen screen--narrow stack">
        <MotDeChouette
          pose="oups"
          action={
            <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
              <Button onClick={quiz.reload}>Réessayer</Button>
              <Link className="btn btn--ghost" to="/quiz">Voir les quiz</Link>
            </div>
          }
        >
          {quiz.error ?? 'Ce quiz n’a pas pu être chargé.'}
        </MotDeChouette>
      </div>
    )
  }

  if (fini) {
    /*
     * Le score, puis chaque question avec son verdict.
     *
     * Les trois nombres se deduisent de la liste, et ne sont plus tenus a
     * part : deux sources pour la meme note finissent par se contredire —
     * une correction qui echoue n-etait comptee nulle part, et le total
     * des trois ne faisait alors plus le nombre d-etapes.
     */
    const compte = (statut: Passage['statut']) =>
      parcours.filter((passage) => passage.statut === statut).length

    /*
     * Le moment de réussite (20/12) : la fête, une fois, quand la moitié au
     * moins est juste. Le rang et les points se lisent ensuite sur l'accueil :
     * l'écran ne promet pas des points qu'un second passage ne donne pas.
     */
    const justes = compte('juste')
    const enAttente = compte('attente')
    return (
      <div className="screen screen--narrow stack stack--loose">
        {/* Fermer le résultat (21/12) : retour à la liste des quiz, où la
            carte porte maintenant « Fait » et le score. */}
        <header className="quiz-tete">
          <h1 className="pagehead__title">{quiz.data.title}</h1>
          <Link className="fermer-page" to={essai ? `/quiz/${quizId}/gerer` : '/quiz'} aria-label="Fermer le résultat">
            <Icon name="close" size={22} />
          </Link>
        </header>

        {!essai && (
          <MomentDeReussite
            titre="Quiz terminé"
            chiffre={{ valeur: justes, ecrire: (n) => `${Math.round(n)} sur ${total}` }}
            detail={
              justes * 2 >= total
                ? 'Bien joué. La correction de chaque question est juste en dessous.'
                : 'La correction est juste en dessous : relisez-la, puis tentez un autre quiz.'
            }
            fete={total > 0 && justes * 2 >= total}
            grand={total > 0 && justes === total}
            points={pointsGagnes}
          >
            <Link className="btn btn--ghost" to="/quiz">Faire un autre quiz</Link>
          </MomentDeReussite>
        )}

        <Card>
          {/* Le score est déjà dit en grand au-dessus (« 6 sur 8 ») : ici,
              seulement quand ce bloc manque, à l'essai du professeur. */}
          {essai ? (
            <p className="quizscore">
              {compte('juste')} / {total}
            </p>
          ) : null}
          <div className="rows">
            <RowItem title="Justes" end={`${compte('juste')}`} />
            <RowItem title="Fausses" end={`${compte('fausse')}`} />
            {compte('manquee') > 0 && (
              <RowItem title="Temps écoulé" end={`${compte('manquee')}`} />
            )}
            {enAttente > 0 && <RowItem title="En attente d’envoi" end={`${enAttente}`} />}
          </div>
        </Card>

        {/* Des réponses gardées pendant une coupure (25/12) : elles partent
            toutes seules au retour du réseau, et leur correction s'affiche ici. */}
        {enAttente > 0 ? (
          <Banner tone="attente">
            {enAttente > 1 ? `${enAttente} réponses attendent` : 'Une réponse attend'} le réseau. Elles
            partiront toutes seules, même si vous fermez cette page : rouvrez le quiz plus tard pour
            voir leur correction.
          </Banner>
        ) : null}

        {/*
          Chaque etape, dans l-ordre ou elle a ete passee.

          La bonne reponse est montree meme quand elle a ete trouvee : on
          relit un quiz pour reviser, et une ligne absente sur les bonnes
          reponses se lit comme une donnee manquante.

          « Votre reponse » ne parait que sur une erreur. Sur une etape juste
          elle repeterait la ligne du dessus ; sur une etape dont le temps
          est ecoule, il n-y a rien a montrer.
        */}
        <div className="stack stack--tight">
          {parcours.map((passage, rang) => (
            <QuestionDuResultat
              key={`${rang}-${passage.question}`}
              rang={rang + 1}
              question={passage.question}
              statut={passage.statut}
              correctes={passage.correctes}
              choisies={passage.choisies}
              explication={passage.explication}
            />
          ))}
        </div>

        {essai && <Banner>Essai : rien n’a été enregistré.</Banner>}
      </div>
    )
  }

  if (!etape) {
    return (
      <div className="screen screen--narrow">
        <Banner tone="attente">Ce quiz n’a encore aucune étape.</Banner>
      </div>
    )
  }

  const corrige = correction !== null
  // Corrigée, ou gardée pendant une coupure : l'étape est close, on passe à la suite.
  const ferme = corrige || gardee

  /*
   * Les bonnes réponses, en toutes lettres.
   *
   * `correction.correctes` ne porte que des identifiants, et l’étape
   * est encore à l’écran : c’est le seul endroit où on peut les
   * traduire en mots.
   */
  /*
   * Pour `ORDER`, `correctes` est la SUITE attendue, pas un sous-ensemble :
   * la lire comme une liste de bonnes réponses donnerait « A et B et C », ce
   * qui ne dit rien de l'ordre — le seul point de ce type. Pour `MATCH`, ce
   * sont des couples, et c'est le couple qu'il faut lire.
   */
  const nomDe = (id: string) =>
    etape.answers.find((reponse) => reponse.id === id)?.libelle ?? '?'
  const bonnes = !corrige
    ? ''
    : forme === 'ORDER'
      ? correction.correctes
          .map((v) => `« ${typeof v === 'string' ? nomDe(v) : v.libelle} »`)
          .join(', puis ')
      : forme === 'MATCH'
        ? correction.correctes
            .map((v) =>
              typeof v === 'string'
                ? `« ${nomDe(v)} »`
                : `« ${v.libelle} » va avec « ${v.paire} »`,
            )
            .join(', ')
        : etape.answers
            .filter((reponse) => correction.correctes.includes(reponse.id))
            .map((reponse) => `« ${reponse.libelle} »`)
            .join(' et ')

  return (
    <div className="screen screen--narrow">
      {/*
        L'en-tête du passage (22/12) : « Question 2 sur 8 », le chrono et sa
        barre, dans une bande qui reste en haut. Sur un téléphone, un quiz à
        relier poussait le chrono hors de l'écran pendant qu'on répondait, et
        « 1/2 » en grand titre ne disait pas de quoi on parlait. Le titre de
        la page reste, pour qui écoute la page.
      */}
      <h1 className="sr-only">
        {quiz.data.title} : question {index + 1} sur {total}
      </h1>

      {/* Un nombre ET une barre : sur six secondes, lire est déjà du temps
          perdu. */}
      {/*
        Les dernières secondes (20/12) : un tiers du temps, entre 3 et 10
        secondes. Sur une étape de dix secondes, les dix ne seraient pas une
        alerte mais tout le temps.
      */}
      <div
        className="quizclock"
        data-urgent={!ferme && restant <= Math.min(10, Math.max(3, Math.floor(etape.secondes / 3)))}
      >
        <div className="quizclock__tete">
          <span className="quizclock__rang" aria-hidden="true">
            Question {index + 1} sur {total}
          </span>
          <span className="quizclock__n">{ferme ? '—' : `${restant} s`}</span>
          {/* Fermer le quiz (24/12) : retour à la liste. Les réponses déjà
              données sont inscrites ; la carte du quiz ouvre leur résultat. */}
          <Link className="fermer-page quizclock__fermer" to={essai ? `/quiz/${quizId}/gerer` : '/quiz'} aria-label="Fermer le quiz">
            <Icon name="close" size={22} />
          </Link>
        </div>
        <progress value={ferme ? 0 : restant} max={etape.secondes} aria-label="Temps restant" />
      </div>

      {/* La reprise (25/12) : dite une fois, à la question où l'on revient. */}
      {reprise === index && !ferme ? (
        <Banner tone="violette">
          Reprise à la question {index + 1} sur {total}. Vos réponses précédentes sont gardées.
        </Banner>
      ) : null}

      {/* Sans image, pas de cadre : la question seule (19/12). */}
      {etape.imageUrl ? (
        <div className="quizimg__cadre quizimg__cadre--grand">
          <img src={etape.imageUrl} alt="" className="quizimg__apercu" />
        </div>
      ) : null}

      <h2 className="quizq">{etape.question}</h2>

      {/*
        La consigne, parce qu'elle change avec le type : un élève qui voit des
        flèches sans savoir pourquoi les touche au hasard.
      */}
      {forme === 'ORDER' || forme === 'MATCH' ? (
        <p className="muted">
          {forme === 'ORDER'
            ? 'Remettez-les dans le bon ordre.'
            : 'Choisissez le vis-à-vis de chaque mot.'}
        </p>
      ) : null}

      {forme === 'ORDER' ? (
        <div className="stack">
          {ordre.map((id, i) => (
            <div className="quizrep" key={id}>
              <span className="quizrep__rang">{i + 1}</span>
              <span className="quizrep__mot">{nomDe(id)}</span>
              {/* Deux boutons, et non un glisser-déposer : un glissement se
                  rate au doigt sur une liste serrée, et il ne dit pas où
                  l'élément ira. Des flèches, et non les mots (22/12) :
                  « Monter » et « Descendre » écrits prenaient toute la
                  largeur d'un téléphone, et le mot à ranger s'écrivait une
                  lettre par ligne. Le mot reste dit à qui écoute la page. */}
              <button
                type="button"
                className="quizrep__geste"
                aria-label={`Monter « ${nomDe(id)} »`}
                disabled={ferme || envoi || i === 0}
                onClick={() =>
                  setOrdre((liste) => {
                    const copie = [...liste]
                    const [pris] = copie.splice(i, 1)
                    copie.splice(i - 1, 0, pris!)
                    return copie
                  })
                }
              >
                <ArrowUp size={20} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="quizrep__geste"
                aria-label={`Descendre « ${nomDe(id)} »`}
                disabled={ferme || envoi || i === ordre.length - 1}
                onClick={() =>
                  setOrdre((liste) => {
                    const copie = [...liste]
                    const [pris] = copie.splice(i, 1)
                    copie.splice(i + 1, 0, pris!)
                    return copie
                  })
                }
              >
                <ArrowDown size={20} weight="bold" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : forme === 'MATCH' ? (
        <div className="stack">
          {etape.answers.map((reponse) => {
            const prises = new Set(Object.values(couples))
            return (
              <div className="quizcouple" key={reponse.id}>
                <strong>{reponse.libelle}</strong>
                {/* Les mots encore libres se touchent ici. Un menu
                    déroulant tiendrait moins de place ; il cache les choix
                    restants, et c'est précisément ce qu'on veut voir pour
                    apparier — on procède par élimination. */}
                <div className="tags">
                  {/* Relié, le mot ne garde que son vis-à-vis (22/12) : la
                      carte rétrécit à mesure qu'on avance, et « Valider »
                      remonte. On le touche de nouveau pour le libérer. */}
                  {(etape.droites ?? [])
                    .filter((mot) =>
                      couples[reponse.id] ? couples[reponse.id] === mot : !prises.has(mot),
                    )
                    .map((mot) => (
                      <button
                        type="button"
                        key={mot}
                        className="tag"
                        aria-pressed={couples[reponse.id] === mot}
                        disabled={ferme || envoi}
                        onClick={() =>
                          setCouples((avant) => {
                            const apres = { ...avant }
                            // Le retoucher le défait : sans cela, un mot
                            // posé par erreur est définitif.
                            if (apres[reponse.id] === mot) {
                              delete apres[reponse.id]
                            } else {
                              apres[reponse.id] = mot
                            }
                            return apres
                          })
                        }
                      >
                        {mot}
                      </button>
                    ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
      <div className="stack">
        {etape.answers.map((reponse) => {
          // Trois états après correction, et non deux : la bonne réponse est
          // verte qu'on l'ait cochée ou non — c'est ce qu'on vient apprendre.
          const vraie = corrige && correction.correctes.includes(reponse.id)
          const choisie = cochees.includes(reponse.id)
          const etat = !corrige
            ? choisie
              ? 'choisie'
              : 'libre'
            : vraie
              ? 'vraie'
              : choisie
                ? 'fausse'
                : 'neutre'

          return (
            <button
              type="button"
              key={reponse.id}
              className="quizans"
              data-etat={etat}
              aria-pressed={choisie}
              disabled={ferme || envoi}
              onClick={() =>
                setCochees((liste) =>
                  /*
                   * Un vrai ou faux est exclusif : choisir l'une défait
                   * l'autre. Sans cela « les deux sont vraies » serait
                   * répondable, et la correction — qui exige l'ensemble
                   * exact — rendrait toujours faux sans dire pourquoi.
                   */
                  forme === 'TF'
                    ? [reponse.id]
                    : liste.includes(reponse.id)
                      ? liste.filter((id) => id !== reponse.id)
                      : [...liste, reponse.id],
                )
              }
            >
              {reponse.libelle}
              {/*
                Le verdict en toutes lettres, et pas seulement en couleur.

                Entre « vraie » et une réponse non corrigée il y a 1,13
                contre 1 de contraste : l’indice n’est pas faible, il est
                absent pour qui ne distingue pas ces deux teintes — et les
                boutons passent `disabled`, donc on ne peut pas non plus
                les parcourir au clavier pour s’en sortir.

                C’est le moment où le quiz enseigne quelque chose.
              */}
              {corrige && etat !== 'neutre' ? (
                <span className="quizans__verdict">
                  {etat === 'vraie' ? 'Bonne réponse' : 'Votre choix — faux'}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
      )}

      <div className="quiz-verdict" ref={verdict}>
      {corrige && (
        <Banner
          tone={
            tempsEcoule && !aRepondu
              ? 'attente'
              : correction.juste
                ? 'violette'
                : 'attente'
          }
        >
          {/*
            On NOMME la bonne réponse.

            Ces phrases disaient « la bonne réponse est en vert ». Elle
            est en `--bon-point-pale`, un jaune pâle : le texte envoyait
            chercher une couleur absente de l’écran.
          */}
          {tempsEcoule && !aRepondu
            ? `Le temps est écoulé. Cette étape compte comme non répondue. La bonne réponse : ${bonnes}.`
            : correction.juste
              ? affilee >= 3
                ? `Juste. ${affilee} bonnes réponses d’affilée.`
                : 'Juste.'
              : `Ce n’est pas ça. La bonne réponse : ${bonnes}.`}
        </Banner>
      )}

      {/* L'explication du professeur (lot 3, 25/12) : le pourquoi, sous le verdict. */}
      {corrige && explication ? <p className="quiz-explication">{explication}</p> : null}

      {gardee ? (
        <Banner tone="attente">
          Pas de réseau : votre réponse est gardée sur cet appareil. Sa correction
          s’affichera dès que le réseau revient. Vous pouvez continuer.
        </Banner>
      ) : null}

      {erreur && !ferme && <Banner tone="ko">{erreur}</Banner>}
      </div>

      {/* Le bouton reste au bas de l'écran (22/12) : sur un quiz plus haut
          que le téléphone, « Valider » était à trois écrans de la question. */}
      <div className="row-actions quiz-actions">
        {ferme ? (
          <Button
            onClick={() =>
              index + 1 >= total ? setFini(true) : setIndex((n) => n + 1)
            }
          >
            {index + 1 >= total ? 'Voir le résultat' : 'Suivant'}
          </Button>
        ) : (
          <Button
            onClick={() => void valider(false)}
            // Pour un appariement, « avoir répondu » veut dire TOUS les
            // mots : en valider la moitié donnerait faux sans que l'élève
            // sache qu'il n'avait pas fini.
            disabled={envoi || !aRepondu}
          >
            Valider
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * Les quiz du professeur, brouillons compris.
 *
 * C'est la conséquence d'une décision prise ailleurs : la saisie est
 * enregistrée dès la première étape. Sans chemin de retour, la précaution
 * serait une fuite — le brouillon en sécurité dans une table que personne ne
 * peut ouvrir.
 *
 * Une reprise continue **à l'étape suivante** ; revenir corriger l'étape 2
 * n'est pas possible par ce chemin, et c'est dit à l'écran.
 */
export function MesQuiz() {
  const navigate = useNavigate()
  const liste = useAsync(() => quizApi.miens())

  if (liste.loading) return <Skeleton />
  if (liste.error) {
    return (
      <div className="screen">
        <Banner tone="ko">
{liste.error ?? 'Vos quiz n’ont pas pu être chargés.'}
        </Banner>
      </div>
    )
  }

  const quizzes = liste.data?.quizzes ?? []

  return (
    <div className="screen">
      <PageHead
        title="Mes quiz"
        action={
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button onClick={() => navigate('/quiz/types')}>Nouveau quiz</Button>
            {/* Les examens blancs du BEPC et du BAC (20/12). */}
            <Button variant="ghost" onClick={() => navigate('/examens/nouveau')}>
              Préparer un examen blanc
            </Button>
          </div>
        }
      />

      {quizzes.length === 0 ? (
        <EmptyState
          title="Aucun quiz"
          description="Créez un quiz : vos élèves le passent, et vous voyez leurs réponses question par question."
          action={<Actions><AllerA vers="/quiz/nouveau">Créer un quiz</AllerA><PreparerAvecLAssistant /></Actions>}
        />
      ) : (
        <div className="rows">
          {quizzes.map((q) => (
            <RowItem
              key={q.id}
              icon="clipboard"
              tone={
                q.status === 'DRAFT'
                  ? 'attente'
                  : q.status === 'PUBLISHED'
                    ? 'ok'
                    : 'neutre'
              }
              title={q.title}
              sub={
                q.status === 'DRAFT'
                  ? q.etapes === 0
                    ? 'Commencé, aucune étape enregistrée'
                    : `${q.etapes} ${q.etapes === 1 ? 'étape' : 'étapes'} enregistrées — reprendra à la ${q.etapes + 1}e`
                  : `${q.etapes} ${q.etapes === 1 ? 'question' : 'questions'}`
              }
              end={
                /*
                  Trois états, parce qu'il y en a trois.

                  Ce libellé ne regardait que `DRAFT` : tout le reste
                  s’annonçait « En ligne ». C’était exact tant que
                  `HIDDEN` n’était écrit par personne — aucune fonction
                  ne l’y mettait. `retirer_quiz` (0068) le rend
                  atteignable, et un quiz retiré se serait donc présenté
                  comme publié dans sa propre liste.
                */
                <Chip>
                  {q.status === 'DRAFT'
                    ? 'Brouillon'
                    : q.status === 'PUBLISHED'
                      ? 'En ligne'
                      : 'Retiré'}
                </Chip>
              }
              /*
               * Vers l'écran qui tient le quiz, et non vers un geste.
               *
               * Un clic menait droit dans l'éditeur d'étapes pour un
               * brouillon, et droit dans les résultats pour un quiz en
               * ligne. Les deux sont des gestes, choisis à la place de
               * l'auteur par la seule lecture de `status` — et celui du
               * brouillon était le plus engageant des deux : ouvrir un
               * quiz pour le regarder ajoutait une étape.
               *
               * Demande du 15/11 : « he should not go directly to the
               * steps (editing it) when clicking on one ».
               */
              onClick={() => navigate(`/quiz/${q.id}/gerer`)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Un quiz et ce qu'on peut en faire.
 *
 * =======================================================================
 * Pourquoi un clic n'ouvre plus la saisie
 * =======================================================================
 *
 * Demande du 15/11 : « he should not go directly to the steps (editing it)
 * when clicking on one ».
 *
 * La liste menait droit dans l'editeur d'etapes, a la position suivante.
 * C'etait le seul chemin de retour vers un brouillon interrompu, et a ce
 * titre il fallait bien qu’il existe — mais il faisait du geste le plus
 * banal, ouvrir un quiz pour le regarder, le geste le plus engageant :
 * ajouter une etape.
 *
 * Un auteur qui touche son quiz veut d'abord savoir ou il en est. Les
 * quatre choses qu’il peut en faire sont donc posees cote a cote, et
 * aucune ne part sans etre nommee.
 *
 * --- Pourquoi la liste de ses quiz, et non une route par quiz ---------
 *
 * `GET /quiz/:id` ne rend que les quiz **publies** : un brouillon y est
 * invisible, et c’est voulu — sans ce filtre, connaitre un identifiant
 * suffirait a lire le quiz de quelqu’un avant qu’il le publie. Lire
 * `miens()` et y chercher celui-la demande un appel de plus mais aucune
 * porte de plus, et une porte est ce qui coute cher.
 */
export function GererQuiz() {
  const { quizId = '' } = useParams()
  const navigate = useNavigate()
  const liste = useAsync(() => quizApi.miens())

  const [envoi, setEnvoi] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  /*
   * La suppression se confirme sur place, et non dans un `confirm()`.
   *
   * Une fenetre du navigateur se clique sans la lire. Le bouton qui change
   * de mot oblige a viser deux fois le meme endroit, et la phrase dit ce
   * qui part.
   */
  const [confirme, setConfirme] = useState(false)

  const quiz = liste.data?.quizzes.find((q) => q.id === quizId)

  const agir = async (quoi: "publier" | "retirer" | "supprimer") => {
    setEnvoi(quoi)
    setErreur(null)
    try {
      if (quoi === 'publier') await quizApi.publier(quizId)
      else if (quoi === 'retirer') await quizApi.retirer(quizId)
      else {
        await quizApi.supprimer(quizId)
        navigate('/quiz/mes-quiz', { replace: true })
        return
      }
      liste.reload()
      setConfirme(false)
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La demande n’a pas abouti.',
      )
    } finally {
      setEnvoi(null)
    }
  }

  if (liste.loading) return <Skeleton />

  if (liste.error || !quiz) {
    return (
      <div className="screen screen--narrow">
        <Banner tone="ko">
          {liste.error ?? 'Ce quiz n’est pas dans vos quiz.'}
        </Banner>
      </div>
    )
  }

  const enLigne = quiz.status === 'PUBLISHED'
  const brouillon = quiz.status === 'DRAFT'

  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead
        title={quiz.title}
        stats={[
          {
            value: quiz.etapes,
            label: quiz.etapes === 1 ? 'étape' : 'étapes',
          },
        ]}
      />

      <div className="row row--between">
        <Statut
          ton={enLigne ? 'ok' : brouillon ? 'attente' : 'point'}
          icon="clipboard"
        >
          {enLigne ? 'En ligne' : brouillon ? 'Brouillon' : 'Retiré'}
        </Statut>
      </div>

      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <div className="rows">
        <RowItem
          icon="plus"
          title="Modifier les étapes"
          sub={`Reprend à la ${quiz.etapes + 1}e`}
          onClick={() =>
            navigate(
              `/quiz/${quizId}/saisie?depart=${quiz.etapes + 1}`,
            )
          }
        />

        {/*
          L'essai avant la mise en ligne, et apres : c'est le seul moyen de
          relire ses propres etapes, puisque le quiz publie ne se lit que
          par la porte des eleves — et qu’un auteur qui la passe
          apparaitrait dans ses propres resultats.
        */}
        <RowItem
          icon="play"
          title="Essayer"
          onClick={() => navigate(`/quiz/${quizId}/essai`)}
        />

        {brouillon ? null : (
          <RowItem
            icon="gauge"
            title="Résultats"
            onClick={() => navigate(`/quiz/${quizId}/resultats`)}
          />
        )}
      </div>

      <div className="row-actions">
        {enLigne ? (
          <Button
            variant="ghost"
            disabled={envoi !== null}
            onClick={() => void agir('retirer')}
          >
            {envoi === 'retirer' ? 'Retrait…' : 'Retirer du catalogue'}
          </Button>
        ) : (
          <Button
            disabled={envoi !== null}
            onClick={() => void agir('publier')}
          >
            {envoi === 'publier' ? 'Mise en ligne…' : 'Mettre en ligne'}
          </Button>
        )}
      </div>

      {/*
        La suppression en dernier, et seule sur sa ligne.

        Le serveur la refuse des qu'un eleve a passe le quiz : la cascade
        effacerait sa note. Le message rendu dit combien, et propose le
        retrait — on n’essaie donc pas de le devenir ici, ou ce compte
        vivrait a deux endroits.
      */}
      <div className="row-actions">
        {/*
          Le bouton de confirmation reste `primary` : le jeu ne compte que
          primary, ghost et quiet, et inventer une variante « danger » pour
          un seul bouton donnerait une couleur qui ne vit nulle part
          ailleurs. Ce qui porte le poids ici, c’est le second geste et le
          titre du quiz ecrit dans le libelle.
        */}
        {confirme ? (
          <>
            <Button
              variant="ghost"
              disabled={envoi !== null}
              onClick={() => setConfirme(false)}
            >
              Annuler
            </Button>
            <Button
              disabled={envoi !== null}
              onClick={() => void agir('supprimer')}
            >
              {envoi === 'supprimer'
                ? 'Suppression…'
                : `Supprimer « ${quiz.title} »`}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setConfirme(true)}>
            Supprimer
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * Qui a passé ce quiz, et comment.
 *
 * =======================================================================
 * Pourquoi cet écran n'existait pas
 * =======================================================================
 *
 * Rien n'était inscrit. `corriger_etape` est `stable` : elle disait juste ou
 * faux à l'élève et n'en gardait rien. Un professeur publiait un quiz et ne
 * savait jamais s'il avait été passé.
 *
 * Son commentaire posait la question qui bloquait : « conserver une tentative
 * demande d'abord de trancher ce que vaut une étape dont le temps est
 * écoulé ». La réponse retenue (0066) : une étape sans réponse **n'a pas de
 * ligne**. Elle n'est ni juste ni fausse, elle est absente.
 *
 * C'est pourquoi cet écran affiche trois nombres et non deux. Dix fausses à
 * l'étape 9 disent que la classe a une lacune ; dix absences à la même étape
 * disent que son chrono est trop court. Les confondre ferait corriger le
 * mauvais défaut.
 */
export function ResultatsQuiz() {
  const navigate = useNavigate()
  const { quizId = '' } = useParams()
  const resultats = useAsync(() => quizApi.resultats(quizId), [quizId])

  // Jamais d'état vide pendant le chargement : « personne ne l'a passé »
  // s'afficherait à un professeur dont la classe entière l'a passé.
  if (resultats.loading) {
    return (
      <div className="screen">
        <Skeleton height={96} count={3} />
      </div>
    )
  }

  if (resultats.error || !resultats.data) {
    return (
      <div className="screen stack">
        <Banner tone="attente">
          Les résultats n’ont pas pu être lus. Réessayez dans un instant.
        </Banner>
        <Button variant="ghost" onClick={() => navigate('/quiz/mes-quiz')}>
          Retour à mes quiz
        </Button>
      </div>
    )
  }

  const { titre, etapes, eleves } = resultats.data

  // On compare pour féliciter, jamais pour reprocher : sous la moitié, la
  // chouette se tait. « Tout juste » pèse peu sur un quiz d'une ou deux
  // étapes : elle parle à partir de trois.
  const toutJuste = eleves.filter((e) => e.justes === etapes).length
  const moitie = Math.ceil(etapes / 2)
  const felicitation =
    etapes < 3 || eleves.length === 0
      ? null
      : toutJuste > 0
        ? `${toutJuste} ${
            toutJuste === 1 ? 'élève a' : 'élèves ont'
          } tout juste : ${etapes} sur ${etapes}.`
        : eleves.length > 1 && eleves.every((e) => e.justes >= moitie)
          ? `Vos ${eleves.length} élèves ont tous au moins ${moitie} réponses justes sur ${etapes}.`
          : null

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title={titre}
        stats={[
          { value: eleves.length, label: eleves.length === 1 ? 'élève' : 'élèves' },
        ]}
      />

      {felicitation ? (
        <MotDeChouette pose="bravo">{felicitation}</MotDeChouette>
      ) : null}

      {eleves.length === 0 ? (
        <EmptyState
          icon="clipboard"
          title="Personne ne l’a passé"
          description="Les réponses apparaîtront ici dès le premier élève."
          action={<AllerA vers={`/quiz/${quizId}/lancer`}>Lancer le quiz</AllerA>}
        />
      ) : (
        <div className="rows">
          {eleves.map((e) => {
            const sans = etapes - e.repondues
            return (
              <RowItem
                key={e.userId}
                icon="user"
                title={e.nom ?? 'Élève'}
                /*
                 * Le compté plutôt que le pourcentage : « 6 sur 8 » se compare
                 * d'un coup d'œil, « 75 % » demande de savoir sur combien.
                 *
                 * Les sans-réponse ne sont dites que s'il y en a : « 0 sans
                 * réponse » occupe la ligne sans rien apprendre.
                 */
                sub={
                  sans > 0
                    ? `${e.justes} juste${e.justes === 1 ? '' : 's'} sur ${etapes}`
                      + ` · ${sans} sans réponse`
                    : `${e.justes} juste${e.justes === 1 ? '' : 's'} sur ${etapes}`
                }
                end={<Chip>{`${e.justes}/${etapes}`}</Chip>}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}


/**
 * La marche au bon moment (21/12, micro-action 8) : en ouvrant les quiz,
 * la chouette dit combien il en reste pour le niveau suivant du badge.
 * Rien au platine, rien sans réseau.
 */
const AVEC_ARTICLE: Record<NiveauDeBadge, string> = {
  bronze: 'le badge de bronze',
  argent: 'le badge d’argent',
  or: 'le badge d’or',
  platine: 'le badge de platine',
}

function MarcheDuBadgeQuiz({ quizzes }: { quizzes: { passe?: unknown }[] }) {
  const lecture = useAsync(() => progression.lire(), [])
  const badge = lecture.data?.badges.find((b) => b.id === 'quiz')
  const suivant = badge?.paliers?.find((p) => !p.atteint)
  // Tous les quiz de la liste sont faits : « plus que 6 quiz » serait faux,
  // il n'en reste aucun à passer. On le dit, et on ouvre la suite.
  if (quizzes.length > 0 && quizzes.every((q) => q.passe)) {
    return (
      <MotDeChouette
        pose="bravo"
        action={
          <Link className="btn btn--ghost" to="/examens">
            Passer un examen blanc
          </Link>
        }
      >
        {quizzes.length === 1 ? 'Vous avez fait le quiz de la liste.' : `Vous avez fait les ${quizzes.length} quiz de la liste.`}
      </MotDeChouette>
    )
  }
  if (!badge || !suivant) return null
  const reste = Math.max(1, suivant.seuil - (badge.valeur ?? 0))
  return (
    <MotDeChouette pose="lit">
      {reste === 1 ? 'Plus qu’un quiz' : `Plus que ${reste} quiz`} pour {AVEC_ARTICLE[suivant.niveau]}.
    </MotDeChouette>
  )
}

/**
 * La section « Quiz gratuits » du catalogue.
 *
 * *« Gratuits » est écrit bien que tous le soient : au milieu de choses
 * payantes, une liste non étiquetée se lit comme payante, et on ne clique
 * pas. Le mot ne promet pas qu'il existe une version payante — il dit qu'on
 * n'a pas à sortir sa carte.*
 */
export function QuizGratuits() {
  const { session } = useSession()
  const liste = useAsync(() => quizApi.catalogue())
  const { matieres, charge } = useMatieres()
  // Rangés (23/12) : une section par matière ; à faire d'abord, puis faits.
  const groupes = ranger(
    liste.data?.quizzes ?? [],
    (q) => ({ titre: q.title, matiere: q.subjectId, etat: q.passe ? 'fait' : 'afaire' }),
    matieres,
  )
  const { matiere, choisir, visibles } = useMatiereChoisie(groupes)

  if (!session) return <InvitationAuxQuiz />
  if (liste.loading || charge) return <Skeleton />
  if (liste.error) {
    return (
      <div className="screen">
        <Banner tone="ko">
{liste.error ?? 'Les quiz n’ont pas pu être chargés.'}
        </Banner>
      </div>
    )
  }

  const quizzes = liste.data?.quizzes ?? []

  return (
    <div className="screen">
      {/* L'élève : « Quiz » et « Concours » dans une rubrique (19/12). Un
          visiteur garde le titre seul. */}
      {session?.role === 'STUDENT' ? (
        <>
          <EnteteQuizEleve />
          {/* Une seule chouette par vue : sans quiz, c'est celle de l'écran vide. */}
          {quizzes.length > 0 ? <MarcheDuBadgeQuiz quizzes={quizzes} /> : null}
        </>
      ) : (
        <PageHead title="Quiz gratuits" />
      )}

      {quizzes.length === 0 ? (
        <EmptyState
          chouette={session?.role === 'STUDENT' ? 'dort' : undefined}
          title="Aucun quiz pour l’instant"
          description="Vos professeurs en proposeront après leurs séances. En attendant, entraînez-vous avec l’assistant."
          action={<Actions><SEntrainerAvecLAssistant /><AllerA vers="/professeurs" second>Demander un quiz à un professeur</AllerA></Actions>}
        />
      ) : (
        /*
         * Des cartes (20/12) : un quiz déjà passé porte en tête une pastille
         * verte et son score, à la demande du propriétaire. On voit d'un coup
         * d'œil ce qui reste à faire.
         */
        <div className="stack stack--loose">
          <FiltreMatiere groupes={groupes} matiere={matiere} onChoisir={choisir} />
          <Sections
            groupes={visibles}
            compte={(g) => compteDe(g, { fait: 'fait', faits: 'faits' })}
            className="quiz-cartes"
          >
            {(q) => (
              <OuvrirUnQuiz key={q.id} quiz={q} className="card card-link quiz-carte">
                {q.passe ? (
                  <span className="quiz-carte__fait">
                    <Icon name="check" size={16} /> Fait · {q.passe.justes} sur {q.etapes}
                  </span>
                ) : null}
                <strong className="quiz-carte__titre">{q.title}</strong>
                {/* Le nombre de questions ET la durée : c'est la durée qui
                    décide si l'on commence maintenant. */}
                <span className="faint micro">
                  {q.etapes} {q.etapes === 1 ? 'question' : 'questions'}
                  {q.secondes > 0 ? ` · ${duree(q.secondes)}` : ''}
                </span>
              </OuvrirUnQuiz>
            )}
          </Sections>
        </div>
      )}
    </div>
  )
}

function duree(secondes: number): string {
  if (secondes < 60) return `${secondes} s`
  return `${Math.ceil(secondes / 60)} min`
}
