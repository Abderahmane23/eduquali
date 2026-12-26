import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import {
  ecole,
  serveurDisponible,
  type FenetreEcole,
  type PresenceDUnEleve,
  type TableauEcole as Tableau,
} from '../api/server'
import { CarteSecours } from '../components/AdresseDeSecours'
import { Anneau } from '../components/Anneau'
import { PageHead, RowItem, SegmentedToggle } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Progress,
  Select,
  Skeleton,
} from '../components/ui'
import {
  aFaire,
  aSuivreDAbord,
  semainesAffichees,
  part,
  pluriel,
  presenceEnMots,
  quandEnMots,
  semaineEnMots,
  surCombien,
} from '../lib/ecole'
import { useAsync } from '../lib/useAsync'
import { Demarrage } from '../components/Demarrage'
import { DocumentsDeLEcole } from '../components/DocumentsDeLEcole'
import { AvisDeLEcole, LienDInscription } from '../components/CroissanceEcole'
import { AllerA } from '../components/ActionVide'
import { MotDeChouette } from '../components/Chouette'
import { useSession } from '../app/session'
import { useGainDepuis } from '../lib/gainDepuis'

/*
 * L'espace d'une école : son tableau de bord, et la présence de ses élèves.
 *
 * --- Ce que ces deux écrans remplacent ----------------------------------
 *
 * Une liste d'offres d'emploi. C'était la page d'arrivée d'un directeur : il
 * ouvrait son compte et lisait les annonces des autres écoles, avec une
 * invitation à postuler. Ses classes existaient, ses élèves aussi, la
 * présence était comptée à la minute — et rien de tout cela ne lui était
 * montré.
 *
 * --- Une question par écran ---------------------------------------------
 *
 *   `/tableau`   — mes classes tournent-elles ?
 *   `/presence`  — qui était là, et qui dois-je appeler ?
 *
 * --- Des comptes, pas des pourcentages ----------------------------------
 *
 * « 18 sur 20 » se lit sans calcul et se vérifie. Un pourcentage sur quatre
 * places annonce « 75 % » pour une seule absence. L'anneau et les barres
 * montrent la part ; le chiffre écrit à côté est toujours un compte.
 */

const FENETRES: FenetreEcole[] = [7, 30, 90]
const MOTS_DES_FENETRES = ['7 jours', '30 jours', '90 jours']

/** La période, dite une fois, sous les chiffres qu'elle borne. */
function periodeEnMots(jours: number): string {
  return `sur les ${jours} derniers jours`
}

function SansServeur({ titre }: { titre: string }) {
  return (
    <div className="screen stack stack--loose">
      <h1 className="page-title">{titre}</h1>
      <Banner tone="attente">
        Cette page est indisponible pour le moment. Réessayez plus tard.
      </Banner>
    </div>
  )
}

/* ===========================================================================
 * Le tableau de bord
 * ===========================================================================*/

export function TableauEcole() {
  const navigate = useNavigate()
  const [choix, setChoix] = useState(1)
  const jours = FENETRES[choix]
  const lecture = useAsync(() => ecole.tableau(jours), [jours])
  /*
   * Les élèves inscrits en plus (21/12). Le compte ne dépend pas de la
   * période choisie : le serveur compte toutes les places actives. La chouette
   * se tait tant que « Pour bien commencer » parle : une seule par vue.
   */
  const { session } = useSession()
  const lue = lecture.data?.ecole
  const demarrageFini = lue !== undefined && lue.classes > 0 && lue.elevesSaisis > 0
  const inscritsEnPlus = useGainDepuis(
    `eleves-inscrits:${session?.userId ?? ''}`,
    demarrageFini ? lue?.elevesInscrits : undefined,
  )

  if (!serveurDisponible) return <SansServeur titre="Tableau de bord" />

  /*
   * Le tableau entier, même sans donnée (20/12) : une école qui commence voit
   * l'anneau, les chiffres et les graphiques à zéro, et ce qui les remplira.
   * Il n'apparaissait qu'après la première classe.
   */
  const tableau = lecture.data
  const ouverte = tableau !== undefined

  return (
    <div className="screen stack stack--loose">
      <Arrivee
        // Le nom de l'établissement (20/12), et non celui du compte : l'en-tête
        // affichait le nom du responsable.
        ecole={tableau?.ecole.nom ?? undefined}
        tableau={tableau}
        choix={choix}
        onChoix={setChoix}
        onDetail={() => navigate('/presence')}
      />

      {/* La santé de l'école, en tête (lot 4) : la présence est l'anneau du bandeau ;
          ici les séances tenues et les quiz terminés, chacun mène à son
          détail. Les séances à venir sont listées plus bas (« Prochaines »). */}
      {tableau ? (
        <div className="ecole-chiffres">
          <Indicateur
            valeur={tableau.seances.tenues}
            libelle={tableau.seances.tenues > 1 ? 'séances tenues' : 'séance tenue'}
            vers="/presence?vue=seances"
          />
          <Indicateur
            valeur={tableau.quiz?.termines ?? null}
            libelle={(tableau.quiz?.termines ?? 0) > 1 ? 'quiz terminés par vos élèves' : 'quiz terminé par vos élèves'}
            vers="/presence"
          />
          <Indicateur
            valeur={tableau.ecole.elevesInscrits}
            libelle={tableau.ecole.elevesInscrits > 1 ? 'élèves inscrits' : 'élève inscrit'}
            vers="/configuration"
          />
          <Indicateur
            valeur={tableau.ecole.professeurs}
            libelle={tableau.ecole.professeurs > 1 ? 'professeurs' : 'professeur'}
            vers="/configuration"
          />
        </div>
      ) : null}

      {tableau && demarrageFini && inscritsEnPlus > 0 ? (
        <MotDeChouette pose="bravo">
          {inscritsEnPlus > 1
            ? `${inscritsEnPlus} élèves de plus sont inscrits.`
            : '1 élève de plus est inscrit.'}
          {/* Le total seulement s'il dit autre chose que le gain. */}
          {tableau.ecole.elevesInscrits > inscritsEnPlus
            ? ` Ils sont ${tableau.ecole.elevesInscrits} au total.`
            : ''}
        </MotDeChouette>
      ) : null}

      <CarteSecours />

      {/* Les documents de vérification (25/12) : l'équipe les lit avant de vérifier. */}
      <DocumentsDeLEcole />

      {/* Les Olympiades EduQuali (20/12) : vos classes contre les autres. */}
      <Card>
        <RowItem
          title="Olympiades EduQuali"
          end={<Link className="btn btn--ghost" to="/olympiades/equipe">Choisir nos dix élèves</Link>}
        />
      </Card>

      {/* Les laboratoires (21/12) : ce que vos élèves et vos professeurs y font. */}
      <Card>
        <RowItem
          title="Laboratoires"
          end={<Link className="btn btn--ghost" to="/labo">Voir les labos</Link>}
        />
      </Card>

      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}

      {!tableau && lecture.loading ? <Skeleton count={4} /> : null}

      {tableau ? (
        <Demarrage
          etapes={[
            { titre: 'Créer votre compte', fait: true },
            {
              titre: 'Créer votre première classe',
              fait: tableau.ecole.classes > 0,
              vers: '/configuration',
              action: 'Créer une classe',
              precision:
                tableau.ecole.professeurs === 0
                  ? 'Ajoutez d’abord vos professeurs : chaque matière d’une classe a le sien.'
                  : undefined,
            },
            {
              titre: 'Ajouter vos élèves',
              fait: tableau.ecole.elevesSaisis > 0,
              vers: '/configuration',
              action: 'Ajouter mes élèves',
            },
          ]}
          bravo={(i) =>
            i === 2 ? 'Votre première classe est prête. Ajoutez maintenant vos élèves.' : undefined
          }
        />
      ) : null}

      {ouverte ? (
        <div className="ecole-grille">
          {/* Ce qui attend une réponse, avant tout chiffre : c'est la seule
              carte de la page qui demande un geste. */}
          <ATraiter tableau={tableau} />


          <ParClasse tableau={tableau} />
          <ParSemaine tableau={tableau} />
          <Prochaines tableau={tableau} />
          <Visibilite tableau={tableau} />
          {/* Le lien d'inscription, le rapport et l'avis (19/12). */}
          <LienDInscription />
          <AvisDeLEcole />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Le bandeau d'arrivée : à qui est l'écran, la période, et LA mesure.
 *
 * « Mes classes tournent-elles ? » est la question qu'un directeur se pose en
 * ouvrant. La réponse est dans le bandeau, en grand : l'anneau montre la part
 * de places suivies, et le compte est écrit dedans. Elle vivait dans une
 * carte sous un bandeau qui ne portait qu'un titre.
 *
 * Sans séance tenue, l'anneau reste vide et la phrase le dit — « 0 sur 0 »
 * se lirait comme une classe absente.
 */
function Arrivee({
  ecole: nom,
  tableau,
  choix,
  onChoix,
  onDetail,
}: {
  ecole?: string
  tableau?: Tableau
  choix: number
  onChoix: (index: number) => void
  onDetail: () => void
}) {
  const places = tableau?.presence.places ?? 0
  const presences = tableau?.presence.presences ?? 0
  const minutes = tableau?.presence.minutesSuivies ?? 0

  return (
    <header className="arrivee">
      <div className="stack stack--tight">
        {nom ? <p className="pagehead__sur">{nom}</p> : null}
        <h1 className="pagehead__title">Tableau de bord</h1>
        {tableau ? (
          <SegmentedToggle
            label="Période"
            labels={MOTS_DES_FENETRES}
            selected={choix}
            onSelect={onChoix}
          />
        ) : null}
      </div>

      {tableau ? (
        <div className="arrivee__corps">
          <Anneau
            valeur={part(presences, places)}
            description={
              places === 0
                ? 'Aucune séance tenue sur la période'
                : `${presences} présences sur ${places} places`
            }
          >
            <span className="anneau__nombre">{places === 0 ? '—' : presences}</span>
            <span className="anneau__sur">
              {places === 0 ? 'séance' : `sur ${places}`}
            </span>
          </Anneau>
          <div className="arrivee__texte">
            <p className="arrivee__fait">
              {places === 0 ? 'Aucune séance tenue' : 'Présence de vos élèves'}
            </p>
            <p className="arrivee__note">
              {places === 0
                ? periodeEnMots(tableau.jours)
                : `${minutes.toLocaleString('fr-FR')} minutes suivies`}
            </p>
            <div>
              <button
                type="button"
                className="btn btn--inverse"
                onClick={onDetail}
              >
                Voir par élève
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  )
}

/**
 * Les trois premiers gestes d'une école qui arrive.
 *
 * Un tableau de zéros ne dit pas « rien ne va », il dit « rien n'est fait ».
 * On le dit donc autrement : par ce qu'il reste à faire, dans l'ordre où le
 * serveur l'accepte — une classe ne peut pas désigner un professeur qui n'est
 * pas encore dans l'établissement.
 */
function Indicateur({
  valeur,
  libelle,
  sous,
  vers,
}: {
  /** Nul : la lecture a échoué, on écrit « — » plutôt qu'un zéro qui mentirait. */
  valeur: number | null
  libelle: string
  sous?: string
  /** Le détail de ce chiffre (lot 4) : la carte entière y mène. */
  vers?: string
}) {
  const contenu = (
    <>
      <span className="indicateur__valeur">
        {valeur === null ? '—' : valeur.toLocaleString('fr-FR')}
      </span>
      <span className="indicateur__libelle">{libelle}</span>
      {sous ? <span className="indicateur__sous">{sous}</span> : null}
    </>
  )
  return vers ? (
    <Link className="indicateur indicateur--lien" to={vers}>
      {contenu}
    </Link>
  ) : (
    <div className="indicateur">{contenu}</div>
  )
}

/** Une barre par classe : une seule teinte, et le compte écrit à droite. */
function ParClasse({ tableau }: { tableau: Tableau }) {
  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Présence par classe</h2>
        <ul className="barres">
          {tableau.parClasse.length === 0 ? (
            <li className="barres__ligne">
              <div className="barres__tete">
                <strong>Aucune classe pour l’instant</strong>
                <span>—</span>
              </div>
              <Progress value={0} label="Aucune classe" />
              <span className="small">Chaque classe créée s’affiche ici, avec sa présence.</span>
            </li>
          ) : null}
          {tableau.parClasse.map((classe) => (
            <li className="barres__ligne" key={classe.id}>
              <div className="barres__tete">
                <strong>{classe.nom}</strong>
                <span>
                  {classe.places > 0
                    ? surCombien(classe.presences, classe.places)
                    : 'Aucune séance'}
                </span>
              </div>
              <Progress value={part(classe.presences, classe.places)} label={`Présence, ${classe.nom}`} />
              <span className="small">
                {pluriel(classe.inscrits, 'élève inscrit', 'élèves inscrits')}
                {classe.eleves > classe.inscrits
                  ? ` · ${pluriel(classe.eleves - classe.inscrits, 'invité', 'invités')}`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  )
}

/**
 * La présence, semaine après semaine.
 *
 * Une colonne par semaine : la piste est la semaine entière, le plein est la
 * part suivie. Un seul axe, une seule teinte. Chaque colonne porte sa phrase
 * pour qui ne voit pas le dessin, et la date ne s'écrit que sous la première
 * et la dernière — à treize colonnes sur un téléphone, treize dates ne
 * tiennent pas, et deux suffisent à situer les autres.
 */
function ParSemaine({ tableau }: { tableau: Tableau }) {
  // Des semaines vides plutôt qu'une carte absente (20/12).
  const semaines = semainesAffichees(tableau)
  const vide = semaines.every((s) => s.places === 0)

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Présence par semaine</h2>
        {vide ? <p className="small">Aucune séance tenue sur la période.</p> : null}
        <ol className="colonnes">
          {semaines.map((semaine, index) => {
            const bord = index === 0 || index === semaines.length - 1
            return (
              <li
                className="colonnes__col"
                key={semaine.semaine}
                title={`Semaine du ${semaineEnMots(semaine.semaine)} : ${surCombien(semaine.presences, semaine.places)}`}
              >
                <span className="sr-only">
                  Semaine du {semaineEnMots(semaine.semaine)} :{' '}
                  {semaine.presences} présences sur {semaine.places} places.
                </span>
                <span className="colonnes__piste" aria-hidden="true">
                  <span
                    className="colonnes__plein"
                    style={{
                      height: `${Math.round(part(semaine.presences, semaine.places) * 100)}%`,
                    }}
                  />
                </span>
                <span className="colonnes__mot" aria-hidden="true">
                  {bord ? semaineEnMots(semaine.semaine) : ''}
                </span>
              </li>
            )
          })}
        </ol>
      </div>
    </Card>
  )
}

/** Ce qui attend une réponse. Rien à traiter, pas de carte. */
function ATraiter({ tableau }: { tableau: Tableau }) {
  const navigate = useNavigate()
  const liste = aFaire(tableau)

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">À traiter</h2>
        {liste.length === 0 ? <p className="small">Rien à traiter pour l’instant.</p> : null}
        <div className="lignes">
          {liste.map((chose) => (
            <RowItem
              key={chose.cle}
              icon="bell"
              tone="attente"
              title={chose.titre}
              onClick={() => navigate(chose.vers)}
            />
          ))}
        </div>
      </div>
    </Card>
  )
}

function Prochaines({ tableau }: { tableau: Tableau }) {
  const prochaines = tableau.seances.prochaines

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Prochaines séances</h2>
        {prochaines.length === 0 ? (
          <p className="small">Aucune séance programmée par vos professeurs.</p>
        ) : null}
        <div className="lignes">
          {prochaines.map((seance) => (
            <RowItem
              key={seance.id}
              icon="clock"
              title={seance.titre}
              sub={[quandEnMots(seance.debut), seance.professeur]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </div>
      </div>
    </Card>
  )
}

/**
 * Ce que l'école publie : ses offres, et ses annonces aux familles.
 *
 * Les candidatures n'y sont plus : elles attendent une réponse, et elles ont
 * déjà leur ligne dans « À traiter ».
 */
function Visibilite({ tableau }: { tableau: Tableau }) {
  const navigate = useNavigate()
  const { recrutement, visibilite } = tableau

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Ce que vous publiez</h2>
        <div className="lignes">
          <RowItem
            icon="briefcase"
            title={pluriel(recrutement.offresEnLigne, 'offre en ligne', 'offres en ligne')}
            onClick={() => navigate('/offres')}
          />
          <RowItem
            icon="gift"
            title={pluriel(visibilite.misesEnAvant, 'annonce en ligne', 'annonces en ligne')}
            sub={pluriel(
              visibilite.famillesAtteintes,
              'famille atteinte',
              'familles atteintes',
            )}
            onClick={() => navigate('/mises-en-avant')}
          />
        </div>
      </div>
    </Card>
  )
}

/* ===========================================================================
 * La présence
 * ===========================================================================*/

/**
 * La présence, élève par élève et séance par séance.
 *
 * Le tableau donne les totaux ; cet écran donne les noms. « Quatre absences
 * en Terminale » ne permet d'appeler personne.
 *
 * Les élèves qui ont le moins suivi viennent en tête : c'est pour eux que
 * l'écran existe. Et il dit des faits — « 1 séance suivie sur 4 » —, jamais
 * un jugement.
 */
export function PresenceEcole() {
  const navigate = useNavigate()
  const [choix, setChoix] = useState(1)
  // « Séances tenues », au tableau, ouvre la vue par séance (lot 4).
  const [parametres] = useSearchParams()
  const [vue, setVue] = useState(parametres.get('vue') === 'seances' ? 1 : 0)
  const [classe, setClasse] = useState('')
  const jours = FENETRES[choix]
  const lecture = useAsync(() => ecole.presence(jours), [jours])

  const eleves = useMemo(() => {
    const tous = lecture.data?.eleves ?? []
    return aSuivreDAbord(classe ? tous.filter((e) => e.classeId === classe) : tous)
  }, [lecture.data, classe])

  if (!serveurDisponible) return <SansServeur titre="Présence" />

  const donnees = lecture.data
  const sansClasse = donnees !== undefined && donnees.classes.length === 0

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Présence"
        action={
          <SegmentedToggle
            label="Période"
            labels={MOTS_DES_FENETRES}
            selected={choix}
            onSelect={setChoix}
          />
        }
      />

      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {!donnees && lecture.loading ? <Skeleton count={4} /> : null}

      {sansClasse ? (
        <EmptyState
          icon="clipboard"
          title="Aucune classe pour l’instant"
          action={
            <Button onClick={() => navigate('/configuration')}>
              Créer mes classes
            </Button>
          }
        />
      ) : null}

      {donnees && !sansClasse ? (
        <>
          <div className="presence-filtres">
            <SegmentedToggle
              label="Vue"
              labels={['Par élève', 'Par séance']}
              selected={vue}
              onSelect={setVue}
            />
            {vue === 0 ? (
              <Select
                aria-label="Classe"
                value={classe}
                onChange={(e) => setClasse(e.target.value)}
              >
                <option value="">Toutes les classes</option>
                {donnees.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>

          {vue === 0 ? (
            eleves.length === 0 ? (
              <EmptyState icon="user" title="Aucun élève dans cette classe" action={<AllerA vers="/configuration">Ajouter des élèves</AllerA>} />
            ) : (
              <ul className="presence-liste">
                {eleves.map((eleve) => (
                  <LigneEleve
                    key={eleve.id}
                    eleve={eleve}
                    avecClasse={classe === ''}
                  />
                ))}
              </ul>
            )
          ) : donnees.seances.length === 0 ? (
            <EmptyState
              icon="clock"
              title={`Aucune séance tenue ${periodeEnMots(donnees.jours)}`}
              action={<AllerA vers="/configuration">Voir mes classes</AllerA>}
            />
          ) : (
            <div className="stack stack--tight">
              {donnees.seances.map((seance) => (
                <Card key={seance.id}>
                  <RowItem
                    icon="clock"
                    title={seance.titre}
                    sub={[quandEnMots(seance.debut), seance.professeur]
                      .filter(Boolean)
                      .join(' · ')}
                    end={
                      <strong>
                        {surCombien(seance.presents, seance.inscrits)}
                      </strong>
                    }
                  />
                </Card>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}

function LigneEleve({
  eleve,
  avecClasse,
}: {
  eleve: PresenceDUnEleve
  avecClasse: boolean
}) {
  const compte = eleve.statut === 'ACTIVE' && eleve.places > 0

  return (
    <li className="presence-ligne">
      {/* La classe sous le nom, et non en pastille à côté : « 11e année
          Sciences mathématiques » écrasait le nom en une colonne d'une
          lettre. */}
      <strong>{eleve.nom}</strong>
      <span className="muted small">
        {[
          avecClasse ? eleve.classe : '',
          presenceEnMots(eleve),
          // Ses quiz terminés sur la période (lot 4), quand il y en a.
          eleve.quizTermines ? `${eleve.quizTermines} quiz terminé${eleve.quizTermines > 1 ? 's' : ''}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {compte ? (
        <Progress value={part(eleve.presences, eleve.places)} label={`Présence de ${eleve.nom}`} />
      ) : null}
    </li>
  )
}
