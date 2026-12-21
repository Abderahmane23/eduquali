import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { classe as maClasse, prof, serveurDisponible } from '../api/server'
import { useSession } from '../app/session'
import { StatStrip, Tile } from '../components/kit'
import {
  AppBar,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Skeleton,
} from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { AllerA } from '../components/ActionVide'
import { MotDeChouette } from '../components/Chouette'

/**
 * Qui est attendu, et qui est là.
 *
 * --- Ce que cette page remplace -----------------------------------------
 *
 * Rien : un professeur sur le site entrait dans sa salle sans savoir combien
 * de personnes l'attendaient, ni si quelqu'un l'attendait. Les routes
 * existaient — `/roster`, `/notify` — et le téléphone les appelait déjà.
 *
 * --- Deux listes en une -------------------------------------------------
 *
 * Les places vendues et la présence constatée. Le professeur a besoin des
 * deux ensemble : « douze inscrits, sept présents » est la seule phrase qui
 * lui dise s'il doit attendre ou commencer.
 *
 * --- Ce qui ne s'affiche pas -------------------------------------------
 *
 * Le prénom de l'élève, et rien d'autre. Pas de téléphone, pas de courriel,
 * pas d'identifiant de compte : le professeur n'en a pas besoin pour faire
 * son cours, et le serveur ne les envoie pas.
 */
export function Roster() {
  const { id = '' } = useParams<{ id: string }>()
  const { session } = useSession()
  const classe = useAsync(() => prof.inscrits(id), [id])

  /*
   * --- Promouvoir : à qui en parler (14/12) -----------------------------
   *
   * Une séance ouverte ne se remplit pas d'elle-même, et la liste des
   * inscrits ne dit que qui est déjà là. Ce bouton montre l'autre moitié :
   * les élèves du professeur, ceux qu'il a lui-même ajoutés à sa classe, avec
   * de quoi les joindre.
   *
   * Chargée à la demande, et non à l'ouverture de la page : c'est une liste
   * de noms et de numéros, et on ne la lit que si on a décidé de s'en servir.
   */
  const [promouvoir, setPromouvoir] = useState(false)
  const eleves = useAsync(
    () =>
      promouvoir && session?.teacherId
        ? maClasse.eleves(session.teacherId)
        : Promise.resolve(null),
    [promouvoir, session?.teacherId],
  )

  const [envoi, setEnvoi] = useState<string>()
  const [fait, setFait] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const prevenir = async (
    cible: { enrolmentIds?: string[]; all?: boolean },
    marqueur: string,
    reussite: (n: number) => string,
  ) => {
    setEnvoi(marqueur)
    setErreur(undefined)
    setFait(undefined)
    try {
      const corps = await prof.prevenir(id, cible)
      setFait(reussite(corps.notified))
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'L’envoi n’a pas abouti. Réessayez.',
      )
    } finally {
      setEnvoi(undefined)
    }
  }

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Les inscrits" onBack />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  if (classe.loading) {
    return (
      <>
        <AppBar title="Les inscrits" onBack />
        <div className="screen">
          <Skeleton height={64} count={4} />
        </div>
      </>
    )
  }

  if (classe.error) {
    return (
      <>
        <AppBar title="Les inscrits" onBack />
        <div className="screen">
          <Banner tone="ko">{classe.error}</Banner>
        </div>
      </>
    )
  }

  const liste = classe.data?.roster ?? []
  const attendus = classe.data?.expected ?? 0
  const presents = classe.data?.present ?? 0

  return (
    <>
      <AppBar title="Les inscrits" onBack />
      <div className="screen screen--narrow stack stack--loose">
        <StatStrip
          plain
          stats={[
            { value: attendus, label: 'places vendues' },
            { value: presents, label: 'en salle' },
            { value: attendus - presents, label: 'pas encore là' },
          ]}
        />

        {/* Des élèves sont entrés : la chouette porte le bouton de la salle (21/12).
            `present` compte les présences encore ouvertes : le serveur les
            ferme au départ de chaque élève et à la fin de la salle, donc une
            séance terminée rend zéro et la bulle ne s'affiche pas. */}
        {presents > 0 ? (
          <MotDeChouette
            pose="ecoute"
            action={
              <Link className="btn btn--primary" to={`/direct/${id}/salle`}>
                Entrer dans la salle
              </Link>
            }
          >
            {presents > 1
              ? `${presents} élèves sont déjà en salle.`
              : '1 élève est déjà en salle.'}
          </MotDeChouette>
        ) : null}

        <PromouvoirLaSeance
          ouvert={promouvoir}
          onOuvrir={() => setPromouvoir(true)}
          chargement={eleves.loading}
          erreur={eleves.error}
          eleves={eleves.data?.students ?? []}
        />

        {attendus === 0 ? (
          <EmptyState
            icon="user"
            title="Personne d’inscrit"
            description="Les élèves qui réservent une place apparaîtront ici, avec leurs minutes de présence."
            action={<AllerA vers="/tableau">Faire connaître la séance</AllerA>}
          />
        ) : (
          <>
            {/*
              Prévenir tout le monde d'abord : c'est le geste de la minute
              avant le cours, et aller le chercher au bout de douze lignes
              serait le geste le plus long de la page.

              Pas de SMS. Chaque message coûte, et un professeur qui prévient
              quinze personnes trois fois par semaine ferait une facture. Ce
              sont des notifications dans l'application.
            */}
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <Button
                onClick={() =>
                  prevenir(
                    { all: true },
                    'tous',
                    (n) => `${n} personne${n > 1 ? 's' : ''} prévenue${n > 1 ? 's' : ''}.`,
                  )
                }
                disabled={envoi !== undefined}
              >
                <Icon name="bell" size={18} />
                {envoi === 'tous' ? 'Envoi…' : 'Prévenir tout le monde'}
              </Button>
              <span className="faint micro">
                Une notification dans l’application, pas un SMS.
              </span>
            </div>

            {fait ? <Banner>{fait}</Banner> : null}
            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

            <section className="stack stack--tight">
              <h2 className="section-title">La classe</h2>
              {liste.map((inscrit) => (
                <div className="rowitem" key={inscrit.enrolmentId}>
                  <Tile
                    icon="user"
                    tone={inscrit.present ? 'ok' : 'neutre'}
                  />
                  <span className="rowitem__body">
                    <span className="rowitem__title">{inscrit.name}</span>
                    <span className="rowitem__sub">
                      {inscrit.present
                        ? `en salle depuis ${inscrit.minutes} min`
                        : 'pas encore entré'}
                    </span>
                  </span>
                  <span className="rowitem__end">
                    {inscrit.present ? (
                      <Chip tone="ok">Présent</Chip>
                    ) : (
                      <Button
                        variant="quiet"
                        onClick={() =>
                          prevenir(
                            { enrolmentIds: [inscrit.enrolmentId] },
                            inscrit.enrolmentId,
                            () => `${inscrit.name} a été prévenu.`,
                          )
                        }
                        disabled={envoi !== undefined}
                      >
                        {envoi === inscrit.enrolmentId ? 'Envoi…' : 'Prévenir'}
                      </Button>
                    )}
                  </span>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </>
  )
}

/**
 * « Promouvoir » : les élèves à prévenir de cette séance.
 *
 * Un numéro s'appelle, ou s'écrit sur WhatsApp — c'est par là que ce public
 * se joint, et le message est préparé pour ne pas avoir à le retaper vingt
 * fois. Il ne promet rien que la page ne tienne : un cours en direct, et où
 * réserver.
 *
 * Un élève sans numéro reste dans la liste, dit comme tel : le retirer ferait
 * croire que la classe est plus petite qu'elle ne l'est.
 */
function PromouvoirLaSeance({
  ouvert,
  onOuvrir,
  chargement,
  erreur,
  eleves,
}: {
  ouvert: boolean
  onOuvrir: () => void
  chargement: boolean
  erreur?: string
  eleves: { id: string; name: string; phone: string | null }[]
}) {
  if (!ouvert) {
    return (
      <Button variant="ghost" block onClick={onOuvrir}>
        Promouvoir cette séance
      </Button>
    )
  }

  const message = (prenom: string) =>
    encodeURIComponent(
      `Bonjour ${prenom}, je donne un cours en direct sur EduQuali. `
        + `Vous pouvez réserver votre place ici : ${window.location.origin}/direct`,
    )

  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Vos élèves à prévenir</h2>

      {chargement ? (
        <Skeleton height={56} count={3} />
      ) : erreur ? (
        <Banner tone="ko">{erreur}</Banner>
      ) : eleves.length === 0 ? (
        <EmptyState
          icon="user"
          title="Aucun élève dans votre classe"
          description="Les élèves inscrits à vos séances, et ceux que votre école vous confie, apparaîtront ici, prêts à être prévenus."
          action={<AllerA vers="/direct/nouveau">Programmer une séance</AllerA>}
        />
      ) : (
        eleves.map((eleve) => {
          const chiffres = (eleve.phone ?? '').replace(/\D/g, '')
          // Le numéro national à neuf chiffres, précédé de l'indicatif.
          const international = chiffres.length === 9 ? `224${chiffres}` : chiffres
          const prenom = eleve.name.split(' ')[0] || eleve.name

          return (
            <Card key={eleve.id}>
              <div className="row row--between">
                <strong>{eleve.name}</strong>
                {international ? (
                  <span className="row">
                    <a className="btn btn--ghost" href={`tel:+${international}`}>
                      Appeler
                    </a>
                    <a
                      className="btn btn--primary"
                      href={`https://wa.me/${international}?text=${message(prenom)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp
                    </a>
                  </span>
                ) : (
                  <span className="muted small">Pas de numéro</span>
                )}
              </div>
            </Card>
          )
        })
      )}
    </section>
  )
}
