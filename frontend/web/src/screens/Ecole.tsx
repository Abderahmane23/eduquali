import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  ecole,
  serveurDisponible,
  type FenetreEcole,
  type PresenceDUnEleve,
  type TableauEcole as Tableau,
} from '../api/server'
import { PageHead, RowItem, SegmentedToggle } from '../components/kit'
import {
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Progress,
  Select,
  Skeleton,
} from '../components/ui'
import {
  aFaire,
  aSuivreDAbord,
  estVide,
  part,
  pluriel,
  presenceEnMots,
  quandEnMots,
  semaineEnMots,
  surCombien,
} from '../lib/ecole'
import { useAsync } from '../lib/useAsync'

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
        Cette page lit vos classes sur le serveur EduQuali, qui n’est pas
        relié à ce site.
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

  if (!serveurDisponible) return <SansServeur titre="Tableau de bord" />

  const tableau = lecture.data

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Tableau de bord"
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

      {!tableau && lecture.loading ? <Skeleton count={4} /> : null}

      {tableau && estVide(tableau) ? (
        <PremiersPas onCommencer={() => navigate('/configuration')} />
      ) : null}

      {tableau && !estVide(tableau) ? (
        <div className="ecole-grille">
          <CartePresence
            tableau={tableau}
            onDetail={() => navigate('/presence')}
          />

          <div className="ecole-chiffres">
            <Indicateur
              valeur={tableau.ecole.elevesInscrits}
              libelle={tableau.ecole.elevesInscrits > 1 ? 'élèves inscrits' : 'élève inscrit'}
              sous={`sur ${tableau.ecole.elevesSaisis} saisis`}
            />
            <Indicateur
              valeur={tableau.ecole.professeurs}
              libelle={tableau.ecole.professeurs > 1 ? 'professeurs' : 'professeur'}
            />
            <Indicateur
              valeur={tableau.seances.tenues}
              libelle={tableau.seances.tenues > 1 ? 'séances tenues' : 'séance tenue'}
            />
            <Indicateur
              valeur={tableau.seances.aVenir}
              libelle="à venir"
            />
          </div>

          <ParClasse tableau={tableau} />
          <ParSemaine tableau={tableau} />
          <ATraiter tableau={tableau} />
          <Prochaines tableau={tableau} />
          <RecrutementEtVisibilite tableau={tableau} />
        </div>
      ) : null}
    </div>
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
function PremiersPas({ onCommencer }: { onCommencer: () => void }) {
  return (
    <Card accent>
      <div className="stack">
        <h2 className="carte-titre">Trois étapes pour ouvrir vos classes</h2>
        <ol className="etapes">
          <li>Ajoutez vos professeurs.</li>
          <li>Créez vos classes.</li>
          <li>Inscrivez vos élèves, en collant votre liste.</li>
        </ol>
        <Button onClick={onCommencer}>Configurer mon établissement</Button>
      </div>
    </Card>
  )
}

/**
 * La présence : l'anneau, et le compte écrit dedans.
 *
 * C'est la carte qu'on vient lire. L'anneau montre la part ; le nombre au
 * centre est un compte de présences, et la ligne dessous dit sur combien de
 * places. Sans séance tenue, l'anneau reste vide et la carte le dit — un
 * « 0 sur 0 » se lirait comme une classe absente.
 */
function CartePresence({
  tableau,
  onDetail,
}: {
  tableau: Tableau
  onDetail: () => void
}) {
  const { places, presences, minutesDues, minutesSuivies } = tableau.presence
  const sansSeance = places === 0

  return (
    <Card accent>
      <div className="ecole-presence">
        <Anneau
          valeur={part(presences, places)}
          description={
            sansSeance
              ? 'Aucune séance tenue sur la période'
              : `${presences} présences sur ${places} places`
          }
        >
          <span className="anneau__nombre">{sansSeance ? '—' : presences}</span>
          <span className="anneau__sur">
            {sansSeance ? 'aucune séance' : `sur ${places}`}
          </span>
        </Anneau>

        <div className="stack stack--tight">
          <h2 className="carte-titre">Présence de vos élèves</h2>
          <p>
            {sansSeance
              ? `Aucune séance n’a été tenue ${periodeEnMots(tableau.jours)}.`
              : `${pluriel(presences, 'place suivie', 'places suivies')} sur ${places}, ${periodeEnMots(tableau.jours)}.`}
          </p>
          {sansSeance ? null : (
            <p className="small">
              {minutesSuivies.toLocaleString('fr-FR')} minutes suivies sur{' '}
              {minutesDues.toLocaleString('fr-FR')}. Compté par EduQuali, pas
              déclaré par l’élève.
            </p>
          )}
          <div>
            <Button onClick={onDetail}>Voir la présence par élève</Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

/**
 * Un anneau de part, de 0 à 1.
 *
 * Dessiné en SVG, sans bibliothèque : un cercle de piste et un arc. Le texte
 * est dans la page, pas dans le dessin — il se lit, se traduit et se copie.
 * Le dessin porte un nom pour qui ne le voit pas.
 */
function Anneau({
  valeur,
  description,
  children,
}: {
  valeur: number
  description: string
  children: React.ReactNode
}) {
  const rayon = 52
  const tour = 2 * Math.PI * rayon
  const plein = Math.min(1, Math.max(0, valeur)) * tour

  return (
    <div className="anneau" role="img" aria-label={description}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="anneau__piste" cx="60" cy="60" r={rayon} />
        <circle
          className="anneau__valeur"
          cx="60"
          cy="60"
          r={rayon}
          strokeDasharray={`${plein} ${tour}`}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="anneau__centre" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

function Indicateur({
  valeur,
  libelle,
  sous,
}: {
  valeur: number
  libelle: string
  sous?: string
}) {
  return (
    <div className="indicateur">
      <span className="indicateur__valeur">
        {valeur.toLocaleString('fr-FR')}
      </span>
      <span className="indicateur__libelle">{libelle}</span>
      {sous ? <span className="indicateur__sous">{sous}</span> : null}
    </div>
  )
}

/** Une barre par classe : une seule teinte, et le compte écrit à droite. */
function ParClasse({ tableau }: { tableau: Tableau }) {
  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Présence par classe</h2>
        <ul className="barres">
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
              <Progress value={part(classe.presences, classe.places)} />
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
  const semaines = tableau.parSemaine
  if (semaines.length < 2) return null

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Présence par semaine</h2>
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
  if (liste.length === 0) return null

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">À traiter</h2>
        <div className="stack stack--tight">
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
  if (prochaines.length === 0) return null

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Prochaines séances</h2>
        <div className="stack stack--tight">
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

/** Le recrutement et la visibilité : un chiffre par ligne, et sa porte. */
function RecrutementEtVisibilite({ tableau }: { tableau: Tableau }) {
  const navigate = useNavigate()
  const { recrutement, visibilite } = tableau

  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Recrutement et visibilité</h2>
        <div className="stack stack--tight">
          <RowItem
            icon="briefcase"
            title={pluriel(recrutement.offresEnLigne, 'offre en ligne', 'offres en ligne')}
            onClick={() => navigate('/offres')}
          />
          <RowItem
            icon="clipboard"
            title={pluriel(
              recrutement.candidaturesATraiter,
              'candidature à traiter',
              'candidatures à traiter',
            )}
            onClick={() => navigate('/candidatures')}
          />
          <RowItem
            icon="gift"
            title={pluriel(
              visibilite.famillesAtteintes,
              'famille a vu vos mises en avant',
              'familles ont vu vos mises en avant',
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
  const [vue, setVue] = useState(0)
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
              <EmptyState icon="user" title="Aucun élève dans cette classe" />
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
      <div className="presence-ligne__tete">
        <strong>{eleve.nom}</strong>
        {avecClasse ? <Chip>{eleve.classe}</Chip> : null}
      </div>
      <span className="small">{presenceEnMots(eleve)}</span>
      {compte ? (
        <Progress value={part(eleve.presences, eleve.places)} />
      ) : null}
    </li>
  )
}
