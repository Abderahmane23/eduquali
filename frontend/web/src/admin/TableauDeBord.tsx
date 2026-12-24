import { Link } from 'react-router-dom'

import { equipe, serveurDisponible, type TableauDeLEquipe } from '../api/server'
import { PageHead } from '../components/kit'
import { Banner, Button, Card, Skeleton } from '../components/ui'
import { pluriel } from '../lib/ecole'
import { useAsync } from '../lib/useAsync'

/**
 * Le tableau de bord de l'équipe (23/12) : le premier écran du panneau.
 *
 * Dans l'ordre où l'on en a besoin en arrivant : ce qui attend une décision,
 * puis où en est la plateforme (établissements, professeurs, élèves), puis ce
 * qui s'est passé sur trente jours et les inscriptions semaine après
 * semaine.
 *
 * Chaque chiffre mène à l'écran où il se traite. Un comptage qui n'a pas
 * abouti s'écrit « — », jamais « 0 » : zéro élève ressemblerait à une
 * plateforme vide.
 */
const ecrire = (n: number | null) => (n === null ? '—' : n.toLocaleString('fr-FR'))

/** « Semaine du 21 décembre ». */
const semaineEnMots = (lundi: string) =>
  new Date(`${lundi}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })

export function TableauDeBord() {
  const lecture = useAsync(() => equipe.tableau(), [])

  if (!serveurDisponible) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Tableau de bord</h1>
        <Banner tone="attente">Cette page est indisponible pour le moment. Réessayez plus tard.</Banner>
      </div>
    )
  }
  if (lecture.loading) return <Skeleton />
  if (lecture.error || !lecture.data) {
    return (
      <div className="screen stack stack--loose">
        <h1 className="page-title">Tableau de bord</h1>
        <Banner tone="ko">{lecture.error ?? 'Les chiffres n’ont pas pu être lus.'}</Banner>
        <div className="row-actions">
          <Button onClick={lecture.reload}>Réessayer</Button>
        </div>
      </div>
    )
  }

  const t = lecture.data
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Tableau de bord" />

      <section className="stack stack--tight" aria-labelledby="equipe-a-traiter">
        <h2 id="equipe-a-traiter" className="etiquette">À traiter</h2>
        <div className="equipe__chiffres">
          <Chiffre libelle="Dossiers de professeurs" valeur={t.aTraiter.dossiers} vers="/dossiers" action="Vérifier les pièces" />
          <Chiffre libelle="Établissements" valeur={t.aTraiter.ecoles} vers="/ecoles" action="Vérifier les établissements" />
          <Chiffre libelle="Retraits demandés" valeur={t.aTraiter.retraits} vers="/exploitation" action="Régler les retraits" />
          <Chiffre libelle="Lots à remettre" valeur={t.aTraiter.lots} vers="/exploitation" action="Remettre les lots" />
        </div>
      </section>

      <section className="stack stack--tight" aria-labelledby="equipe-plateforme">
        <h2 id="equipe-plateforme" className="etiquette">La plateforme</h2>
        <div className="equipe__chiffres equipe__chiffres--trois">
          <Chiffre libelle="Établissements" valeur={t.totaux.ecoles} plus={t.nouveaux7.ecoles} vers="/comptes" action="Voir les comptes" />
          <Chiffre libelle="Professeurs" valeur={t.totaux.professeurs} plus={t.nouveaux7.professeurs} vers="/comptes" action="Voir les comptes" />
          <Chiffre libelle="Élèves" valeur={t.totaux.eleves} plus={t.nouveaux7.eleves} vers="/comptes" action="Voir les comptes" />
        </div>
      </section>

      <section className="stack stack--tight" aria-labelledby="equipe-activite">
        <h2 id="equipe-activite" className="etiquette">Sur trente jours</h2>
        <div className="equipe__chiffres equipe__chiffres--trois">
          <Chiffre libelle="Séances tenues" valeur={t.activite30.seances} />
          <Chiffre libelle="Places réservées" valeur={t.activite30.places} />
          <Chiffre libelle="Cours vidéo achetés" valeur={t.activite30.achats} />
        </div>
      </section>

      <Inscriptions semaines={t.inscriptions} />
    </div>
  )
}

/** Un chiffre, ce qu'il compte, et l'écran où il se traite. */
function Chiffre({
  libelle,
  valeur,
  plus,
  vers,
  action,
}: {
  libelle: string
  valeur: number | null
  /** Les arrivées des sept derniers jours. */
  plus?: number | null
  vers?: string
  action?: string
}) {
  const corps = (
    <>
      <span className="chiffre-carte__libelle">{libelle}</span>
      <span className="chiffre-carte__valeur" title={valeur === null ? 'Ce chiffre n’a pas pu être lu.' : undefined}>
        {ecrire(valeur)}
      </span>
      {plus !== undefined && plus !== null && plus > 0 ? (
        <span className="equipe__plus">+{ecrire(plus)} en sept jours</span>
      ) : null}
      {action ? <span className="equipe__action">{action}</span> : null}
    </>
  )
  return (
    <div className="chiffre-carte">
      {vers ? (
        <Link className="chiffre-carte__corps" to={vers}>
          {corps}
        </Link>
      ) : (
        <div className="chiffre-carte__corps equipe__fixe">{corps}</div>
      )}
    </div>
  )
}

/** Les inscriptions, semaine après semaine : une colonne par semaine. */
function Inscriptions({ semaines }: { semaines: TableauDeLEquipe['inscriptions'] }) {
  const total = (s: TableauDeLEquipe['inscriptions'][number]) => s.eleves + s.professeurs + s.ecoles
  const plusHaut = Math.max(1, ...semaines.map(total))
  const vide = semaines.every((s) => total(s) === 0)
  return (
    <Card>
      <div className="stack">
        <h2 className="etiquette">Inscriptions par semaine</h2>
        {vide ? <p className="small">Aucune inscription sur les huit dernières semaines.</p> : null}
        <ol className="colonnes">
          {semaines.map((semaine, index) => {
            const bord = index === 0 || index === semaines.length - 1
            // Accordé : « 1 élève », et non « 1 élèves ».
            const detail = `${pluriel(semaine.eleves, 'élève', 'élèves')}, ${pluriel(semaine.professeurs, 'professeur', 'professeurs')}, ${pluriel(semaine.ecoles, 'établissement', 'établissements')}`
            return (
              <li
                className="colonnes__col"
                key={semaine.semaine}
                title={`Semaine du ${semaineEnMots(semaine.semaine)} : ${detail}`}
              >
                <span className="sr-only">
                  Semaine du {semaineEnMots(semaine.semaine)} : {detail}.
                </span>
                <span className="equipe__sommet" aria-hidden="true">{total(semaine) > 0 ? total(semaine) : ''}</span>
                <span className="colonnes__piste" aria-hidden="true">
                  <span className="colonnes__plein" style={{ height: `${Math.round((total(semaine) / plusHaut) * 100)}%` }} />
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
