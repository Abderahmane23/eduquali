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
import { PageHead, RowItem, SegmentedToggle } from '../components/kit'
import {
  Banner,
  Button,
  EmptyState,
  Icon,
  Progress,
  Skeleton,
} from '../components/ui'
import {
  aFaire,
  aSuivreDAbord,
  semainesAffichees,
  part,
  pluriel,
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
import { dureeEnMots } from '../lib/format'
import { Etat, Kpi, Kpis, MiniBarres, TuileIcone } from '../components/Kpi'
import { Creneau, SeptJours, jourCourt } from '../components/Agenda'
import { MotifDeMatiere } from '../components/Motif'
import { timeLabel } from '../lib/slots'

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

  // La présence, pour le quatrième chiffre (28/12).
  const places = tableau?.presence.places ?? 0
  const presences = tableau?.presence.presences ?? 0

  return (
    <div className="screen tb">
      {/*
        L'en-tête, fin (27/12) : le grand bandeau violet prenait la moitié de
        l'écran pour un anneau souvent vide. Le nom de l'établissement, le
        titre, et la période à droite.
      */}
      <header className="tdb-tete">
        <div>
          {tableau?.ecole.nom ? <p className="tdb-tete__sur">{tableau.ecole.nom}</p> : null}
          <h1 className="tdb-tete__titre">Tableau de bord</h1>
        </div>
        {tableau ? (
          <div className="tdb-tete__actions">
            {/* L'action principale de l'école, en haut (30/12, revue) : le seul
                bouton plein du tableau était « Ajouter une adresse », en bas. */}
            <Link className="btn btn--primary" to="/configuration" state={{ ouvrir: 'classe' }}>
              Créer une classe
            </Link>
            <SegmentedToggle label="Période" labels={MOTS_DES_FENETRES} selected={choix} onSelect={setChoix} />
          </div>
        ) : null}
      </header>

      {lecture.error ? <Banner tone="ko" onReessayer={lecture.reload}>{lecture.error}</Banner> : null}
      {!tableau && lecture.loading ? <Skeleton count={3} /> : null}

      {/*
        --- Au premier coup d'œil (27/12) -------------------------------------

        Le temps suivi par les élèves (obligatoire), la présence, les séances
        tenues, les quiz terminés. Chaque tuile mène à son détail : la
        présence par élève, ou par séance.
      */}
      {tableau ? (
        // Les quatre chiffres de l'établissement (28/12, demande du
        // propriétaire) : ses professeurs, ses classes, ses élèves, et la
        // présence par séance, semaine après semaine. Les heures suivies
        // restent sur chaque classe et à la Présence.
        <Kpis libelle="L’établissement en chiffres">
          <Kpi
            libelle="Professeurs"
            icone="diploma"
            valeur={String(tableau.ecole.professeurs)}
            sous={
              typeof tableau.ecole.professeursAvecClasse === 'number'
                ? `${tableau.ecole.professeursAvecClasse} avec classe · ${Math.max(0, tableau.ecole.professeurs - tableau.ecole.professeursAvecClasse)} sans classe`
                : 'Voir les professeurs'
            }
            vers="/configuration"
          />
          <Kpi
            libelle="Classes"
            icone="users"
            valeur={String(tableau.ecole.classes)}
            sous={
              tableau.ecole.demandes
                ? `${tableau.ecole.demandes} demande${tableau.ecole.demandes > 1 ? 's' : ''} d’inscription`
                : 'Voir les classes'
            }
            vers="/configuration"
          />
          <Kpi
            libelle="Élèves"
            icone="user"
            valeur={String(tableau.ecole.elevesSaisis)}
            sous={`${tableau.ecole.elevesInscrits} comptes ouverts · ${tableau.ecole.elevesInvites} invités`}
            vers="/configuration"
          />
          <Kpi
            libelle="Présence"
            icone="check"
            valeur={places > 0 ? `${presences} sur ${places}` : '—'}
            sous={places > 0 ? `présences · ${tableau.seances.tenues} séances tenues` : 'Aucune séance tenue'}
            extra={<MiniBarres valeurs={semainesAffichees(tableau).map((s) => Math.round(part(s.presences, s.places) * 100))} />}
            vers="/presence?vue=seances"
          />
        </Kpis>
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

      {/*
        La grille des tableaux (27/12, soir), la même que chez le professeur et
        l'élève : ce qu'on parcourt à gauche, ce sur quoi on agit à droite. Sur
        un téléphone, une colonne, dans l'ordre de l'urgence : les classes, ce
        qui attend une réponse, les prochaines séances, les heures par cours.
      */}
      {ouverte ? (
        <div className="tb-grille">
          <div className="tb-principale">
            {/* L'état de chaque classe, tout de suite (27/12) ; une classe mène à ses élèves. */}
            <EtatDesClasses tableau={tableau} />
            {/* Les heures suivies, cours par cours (27/12). */}
            <HeuresParCours tableau={tableau} />
            <ParSemaine tableau={tableau} />
          </div>
          <aside className="tb-cote">
            {/* Ce qui attend une réponse. */}
            <ATraiter tableau={tableau} />
            <Prochaines tableau={tableau} />
            <div className="tb-pile tb-o8">
              <Visibilite tableau={tableau} />
              {/* Le lien d'inscription, le rapport et l'avis (19/12). */}
              <LienDInscription />
              <AvisDeLEcole />
              <PourVosEleves />
            </div>
          </aside>
        </div>
      ) : null}

      {/* Les documents de vérification (25/12) : l'équipe les lit avant de vérifier. */}
      <DocumentsDeLEcole />

      <CarteSecours />
    </div>
  )
}

/**
 * L'état des classes (27/12) : « les écoles doivent voir tout de suite
 * l'état des classes ». Une ligne par classe, le badge dit l'état en un mot
 * (et en couleur), le détail dit les inscrits, le temps suivi et la présence ;
 * la ligne mène à la classe et à ses élèves.
 */
function EtatDesClasses({ tableau }: { tableau: Tableau }) {
  return (
    <section className="card tb-carte tb-o1" aria-labelledby="etat-des-classes">
      <div className="tb-carte__tete">
        <h2 id="etat-des-classes" className="tb-carte__titre">État des classes</h2>
        <Link className="small" to="/configuration">Gérer les classes</Link>
      </div>
      {tableau.parClasse.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">Aucune classe pour l’instant. Chaque classe affichera ici ses inscrits et sa présence.</p>
          <AllerA vers="/configuration" second>Créer une classe</AllerA>
        </div>
      ) : (
        <ul className="tdb-lignes">
          {tableau.parClasse.map((classe) => {
            const p = part(classe.presences, classe.places)
            const etat = etatDeLaClasse(classe.places, p)
            return (
              <li key={classe.id}>
                <Link className="tdb-ligne" to={`/classes/${classe.id}`}>
                  <span className="tdb-ligne__nom">{classe.nom}</span>
                  <Etat ton={etat.ton}>{etat.mot}</Etat>
                  <span className="tdb-ligne__detail">
                    {[
                      `${classe.inscrits} inscrit${classe.inscrits > 1 ? 's' : ''} sur ${classe.eleves}`,
                      typeof classe.minutesSuivies === 'number' ? `${dureeEnMots(classe.minutesSuivies)} suivies` : '',
                      classe.places > 0 ? `${classe.presences} présences sur ${classe.places}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <Progress value={p} label={`Présence, ${classe.nom}`} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** L'état d'une classe en un mot : la présence décide, sans séance on le dit. */
export function etatDeLaClasse(places: number, presence: number): { ton: 'ok' | 'attention' | 'ko' | 'neutre'; mot: string } {
  if (places === 0) return { ton: 'neutre', mot: 'Aucune séance' }
  if (presence >= 0.75) return { ton: 'ok', mot: 'Bonne présence' }
  if (presence >= 0.5) return { ton: 'attention', mot: 'À surveiller' }
  return { ton: 'ko', mot: 'Présence faible' }
}

/**
 * Les heures suivies, cours par cours (27/12) : le cours, son professeur, le
 * temps suivi par les élèves de l'école sur le temps dû.
 */
function HeuresParCours({ tableau }: { tableau: Tableau }) {
  const cours = tableau.minutes?.parCours
  if (!cours) return null
  return (
    <section className="card tb-carte tb-o4" aria-labelledby="heures-par-cours">
      <div className="tb-carte__tete">
        <h2 id="heures-par-cours" className="tb-carte__titre">Heures suivies par cours</h2>
        <span className="muted small">{periodeEnMots(tableau.jours)}</span>
      </div>
      {cours.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">Aucune séance tenue sur la période. Le temps suivi par vos élèves s’affichera ici, cours par cours.</p>
          <AllerA vers="/configuration" second>Gérer les professeurs</AllerA>
        </div>
      ) : (
        <ul className="tb-lignes">
          {cours.map((c) => {
            const p = c.dues > 0 ? c.suivies / c.dues : 0
            return (
              <li key={c.coursId} className="minutes-cours">
                <span className="minutes-cours__image">
                  <MotifDeMatiere sujet={c.titre} className="minutes-cours__motif" />
                </span>
                <span className="minutes-cours__haut">
                  <strong>{c.titre}</strong>
                  <Etat ton={c.dues === 0 ? 'neutre' : p >= 0.75 ? 'ok' : p >= 0.5 ? 'attention' : 'ko'}>
                    {c.dues === 0 ? 'Sans inscrit' : p >= 0.75 ? 'Bien suivi' : p >= 0.5 ? 'À surveiller' : 'Peu suivi'}
                  </Etat>
                </span>
                <span className="minutes-cours__detail">
                  {[c.professeur, `${dureeEnMots(c.suivies)} suivies${c.dues > 0 ? ` sur ${dureeEnMots(c.dues)}` : ''}`, `${c.seances} séance${c.seances > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}
                </span>
                <Progress value={p} label={`Temps suivi, ${c.titre}`} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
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
    <section className="card tb-carte tb-o6" aria-labelledby="presence-par-semaine">
      <div className="stack">
        <div className="tb-carte__tete">
          <h2 id="presence-par-semaine" className="tb-carte__titre">Présence par semaine</h2>
          <Link className="small" to="/presence">Détail par élève</Link>
        </div>
        {vide ? (
          <div className="vide-court">
            <p className="muted small">Aucune séance tenue sur la période. Chaque semaine aura sa colonne.</p>
            <AllerA vers="/presence?vue=seances" second>Voir les séances</AllerA>
          </div>
        ) : null}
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
    </section>
  )
}

/** Ce qui attend une réponse. Rien à traiter, pas de carte. */
function ATraiter({ tableau }: { tableau: Tableau }) {
  const navigate = useNavigate()
  const liste = aFaire(tableau)

  return (
    <section className="card tb-carte tb-o2" aria-labelledby="a-traiter">
      <div className="tb-carte__tete">
        <h2 id="a-traiter" className="tb-carte__titre">À traiter</h2>
      </div>
      {liste.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">Rien à traiter pour l’instant : aucune candidature ni invitation en attente.</p>
          <AllerA vers="/presence" second>Voir la présence</AllerA>
        </div>
      ) : (
        <ul className="tb-lignes">
          {liste.map((chose) => (
            <li key={chose.cle}>
              <button type="button" className="tb-ligne" onClick={() => navigate(chose.vers)}>
                <TuileIcone icone="bell" ton="jaune" />
                <span className="tb-ligne__corps">
                  <span className="tb-ligne__titre">{chose.titre}</span>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Prochaines({ tableau }: { tableau: Tableau }) {
  const prochaines = tableau.seances.prochaines
  const maintenant = Date.now()

  // L'agenda des tableaux (27/12, soir) : la bande des sept jours, puis les séances.
  return (
    <section className="card tb-carte tb-o3" aria-labelledby="prochaines-seances">
      <div className="tb-carte__tete">
        <h2 id="prochaines-seances" className="tb-carte__titre">Prochaines séances</h2>
        <Link className="small" to="/presence?vue=seances">Toutes</Link>
      </div>
      <SeptJours instants={prochaines.map((s) => Date.parse(s.debut))} maintenant={maintenant} />
      {prochaines.length === 0 ? (
        <div className="vide-court">
          <p className="muted small">Aucune séance programmée par vos professeurs.</p>
          <AllerA vers="/configuration" second>Gérer les professeurs</AllerA>
        </div>
      ) : (
        <ul className="agenda">
          {prochaines.slice(0, 4).map((seance) => (
            <Creneau
              key={seance.id}
              jour={jourCourt(seance.debut, maintenant)}
              heure={timeLabel(new Date(seance.debut))}
              matiere={seance.titre}
            >
              <strong>{seance.titre}</strong>
              <span className="agenda-ligne__detail">
                {seance.professeur ?? 'Professeur à confirmer'}
              </span>
            </Creneau>
          ))}
        </ul>
      )}
    </section>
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
    <section className="card tb-carte" aria-labelledby="ce-que-vous-publiez">
      <div className="stack">
        <h2 id="ce-que-vous-publiez" className="tb-carte__titre">Ce que vous publiez</h2>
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
              // La somme des vues de ses annonces (0080) : des vues, pas des familles.
              visibilite.famillesAtteintes,
              'vue',
              'vues',
            )}
            onClick={() => navigate('/mises-en-avant')}
          />
        </div>
      </div>
    </section>
  )
}

/**
 * Pour vos élèves (27/12, soir) : les Olympiades et les laboratoires, deux
 * cartes d'une ligne qui n'en font plus qu'une, avec une ligne par porte.
 */
function PourVosEleves() {
  return (
    <section className="card tb-carte" aria-labelledby="pour-vos-eleves">
      <h2 id="pour-vos-eleves" className="tb-carte__titre">Pour vos élèves</h2>
      <ul className="tb-lignes">
        <li>
          <Link className="tb-ligne" to="/olympiades/equipe">
            <TuileIcone icone="gift" ton="jaune" />
            <span className="tb-ligne__corps">
              <span className="tb-ligne__titre">Olympiades EduQuali</span>
              <span className="tb-ligne__sous">Choisir nos dix élèves</span>
            </span>
            <Icon name="chevron" size={18} />
          </Link>
        </li>
        <li>
          <Link className="tb-ligne" to="/labo">
            <TuileIcone icone="flask" ton="vert" />
            <span className="tb-ligne__corps">
              <span className="tb-ligne__titre">Laboratoires</span>
              <span className="tb-ligne__sous">Ce que vos élèves et vos professeurs y font</span>
            </span>
            <Icon name="chevron" size={18} />
          </Link>
        </li>
      </ul>
    </section>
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
  // « Séances tenues » mène à la vue par séance (lot 4) ; `?classe=` montre une classe.
  const [parametres, setParametres] = useSearchParams()
  const [vue, setVue] = useState(parametres.get('vue') === 'seances' ? 1 : 0)
  const classeChoisie = parametres.get('classe') ?? ''
  const jours = FENETRES[choix]
  const lecture = useAsync(() => ecole.presence(jours), [jours])

  /*
   * Les classes, chacune avec son temps (27/12, soir) : le temps total suivi
   * par ses élèves et la moyenne par élève qui a ouvert son compte. Sans
   * séance ou sans compte ouvert, la moyenne s'écrit « — » : zéro dirait que
   * les élèves n'ont rien suivi, alors qu'il n'y avait rien à suivre.
   */
  const parClasse = useMemo(() => {
    const d = lecture.data
    if (!d) return []
    return d.classes.map((c) => {
      const eleves = d.eleves.filter((e) => e.classeId === c.id)
      const somme = (cle: 'minutesSuivies' | 'minutesDues' | 'places' | 'presences') =>
        eleves.reduce((total, e) => total + e[cle], 0)
      const actifs = eleves.filter((e) => e.statut === 'ACTIVE').length
      const suivies = somme('minutesSuivies')
      const dues = somme('minutesDues')
      return {
        ...c,
        eleves,
        actifs,
        suivies,
        dues,
        places: somme('places'),
        presences: somme('presences'),
        moyenne: actifs > 0 && dues > 0 ? suivies / actifs : null,
      }
    })
  }, [lecture.data])
  const choisie = parClasse.find((c) => c.id === classeChoisie)

  const ouvrir = (id: string) =>
    setParametres((avant) => {
      const suite = new URLSearchParams(avant)
      if (id) suite.set('classe', id)
      else suite.delete('classe')
      return suite
    })

  if (!serveurDisponible) return <SansServeur titre="Présence" />

  const donnees = lecture.data
  const sansClasse = donnees !== undefined && donnees.classes.length === 0

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title={choisie ? choisie.nom : 'Présence'}
        onBack={choisie ? () => ouvrir('') : undefined}
        action={
          <SegmentedToggle
            label="Période"
            labels={MOTS_DES_FENETRES}
            selected={choix}
            onSelect={setChoix}
          />
        }
      />

      {lecture.error ? <Banner tone="ko" onReessayer={lecture.reload}>{lecture.error}</Banner> : null}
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

      {donnees && !sansClasse && !choisie ? (
        <div className="presence-filtres">
          <SegmentedToggle
            label="Vue"
            labels={['Par classe', 'Par séance']}
            selected={vue}
            onSelect={setVue}
          />
        </div>
      ) : null}

      {donnees && !sansClasse && vue === 0 && !choisie ? (
        <div className="cartes-classes">
          {parClasse.map((c) => (
            <button key={c.id} type="button" className="carte-classe" onClick={() => ouvrir(c.id)}>
              <span className="carte-classe__tete">
                <TuileIcone icone="users" />
                <strong className="carte-classe__nom">{c.nom}</strong>
                <Icon name="chevron" size={18} />
              </span>
              <span className="carte-classe__chiffres">
                <span>
                  <span className="carte-classe__libelle">Temps total</span>
                  <b>{c.dues > 0 ? dureeEnMots(c.suivies) : '—'}</b>
                </span>
                <span>
                  <span className="carte-classe__libelle">Moyenne par élève</span>
                  <b>{c.moyenne === null ? '—' : dureeEnMots(c.moyenne)}</b>
                </span>
              </span>
              {c.dues > 0 ? <Progress value={c.suivies / c.dues} label={`Temps suivi, ${c.nom}`} /> : null}
              <span className="carte-classe__pied">
                {[
                  `${c.eleves.length} élève${c.eleves.length > 1 ? 's' : ''}`,
                  c.places > 0 ? `${c.presences} présences sur ${c.places}` : 'Aucune séance sur la période',
                ].join(' · ')}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {donnees && choisie ? (
        <>
          <div className="resume-classe">
            <span>
              <span className="carte-classe__libelle">Temps total</span>
              <b>{choisie.dues > 0 ? dureeEnMots(choisie.suivies) : '—'}</b>
            </span>
            <span>
              <span className="carte-classe__libelle">Moyenne par élève</span>
              <b>{choisie.moyenne === null ? '—' : dureeEnMots(choisie.moyenne)}</b>
            </span>
            <span>
              <span className="carte-classe__libelle">Élèves</span>
              <b>{choisie.eleves.length}</b>
            </span>
          </div>
          {choisie.eleves.length === 0 ? (
            <div className="card vide-court">
              <p className="muted small">Aucun élève dans cette classe pour l’instant.</p>
              <AllerA vers="/configuration" second>Ajouter des élèves</AllerA>
            </div>
          ) : (
            <div className="cartes-eleves">
              {aSuivreDAbord(choisie.eleves).map((eleve) => (
                <CarteEleve key={eleve.id} eleve={eleve} />
              ))}
            </div>
          )}
        </>
      ) : null}

      {donnees && !sansClasse && vue === 1 && !choisie ? (
        donnees.seances.length === 0 ? (
          <div className="card vide-court">
            <p className="muted small">Aucune séance tenue {periodeEnMots(donnees.jours)}.</p>
            <AllerA vers="/configuration" second>Voir mes classes</AllerA>
          </div>
        ) : (
          <ul className="tdb-lignes card tb-carte">
            {donnees.seances.map((seance) => (
              <li key={seance.id} className="tdb-ligne">
                <span className="tdb-ligne__nom">{seance.titre}</span>
                <strong className="small">{surCombien(seance.presents, seance.inscrits)}</strong>
                <span className="tdb-ligne__detail">
                  {[
                    quandEnMots(seance.debut),
                    seance.professeur,
                    // Le temps suivi pendant la séance (27/12), compté par le serveur.
                    typeof seance.minutesSuivies === 'number'
                      ? `${dureeEnMots(seance.minutesSuivies)} suivies sur ${dureeEnMots(seance.minutesDues ?? 0)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  )
}

/**
 * Un élève d'une classe, en carte (27/12, soir) : son temps suivi sur les
 * cours de la classe, ses présences, sa dernière présence, ses quiz. La carte
 * mène à sa fiche, cours par cours. Un élève invité qui n'a pas ouvert son
 * compte le dit, sans chiffres.
 */
function CarteEleve({ eleve }: { eleve: PresenceDUnEleve }) {
  const invite = eleve.statut !== 'ACTIVE'
  const etat = invite
    ? { ton: 'attention' as const, mot: 'Invité' }
    : etatDeLaClasse(eleve.places, part(eleve.presences, eleve.places))
  return (
    <Link className="carte-eleve-presence" to={`/presence/eleves/${eleve.id}`}>
      <span className="carte-eleve-presence__tete">
        <span className="carte-eleve-presence__initiales" aria-hidden="true">
          {eleve.nom
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((m) => m[0]?.toUpperCase())
            .join('')}
        </span>
        <strong className="carte-eleve-presence__nom">{eleve.nom}</strong>
        <Etat ton={etat.ton}>{etat.mot}</Etat>
      </span>
      {invite ? (
        <span className="muted small">N’a pas encore ouvert son compte.</span>
      ) : (
        <dl className="carte-eleve-presence__donnees">
          <div>
            <dt>Temps suivi</dt>
            <dd>{eleve.minutesDues > 0 ? `${dureeEnMots(eleve.minutesSuivies)} sur ${dureeEnMots(eleve.minutesDues)}` : '—'}</dd>
          </div>
          <div>
            <dt>Présences</dt>
            <dd>{eleve.places > 0 ? `${eleve.presences} sur ${eleve.places}` : '—'}</dd>
          </div>
          <div>
            <dt>Dernière présence</dt>
            <dd>{eleve.dernierePresence ? quandEnMots(eleve.dernierePresence) : '—'}</dd>
          </div>
          <div>
            <dt>Quiz terminés</dt>
            <dd>{typeof eleve.quizTermines === 'number' ? eleve.quizTermines : '—'}</dd>
          </div>
        </dl>
      )}
      {!invite && eleve.minutesDues > 0 ? (
        <Progress value={eleve.minutesSuivies / eleve.minutesDues} label={`Temps suivi de ${eleve.nom}`} />
      ) : null}
      <span className="carte-eleve-presence__lien">Voir ses cours</span>
    </Link>
  )
}
