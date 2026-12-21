import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { WhatsappLogo } from '@phosphor-icons/react/dist/csr/WhatsappLogo'

import { rapport as rapportApi, type RapportDeLaSemaine } from '../api/server'
import { MotDeChouette } from '../components/Chouette'
import { PageHead } from '../components/kit'
import { Banner, Button, Card, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'

/**
 * Le rapport de la semaine aux parents (20/12), façon uLesson.
 *
 * Le parent n'a pas de compte : l'élève lui envoie un lien privé, par
 * WhatsApp, en un geste. Le SMS viendra quand Nimba sera branché.
 */

function quand(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })
}

function Lignes({ donnees }: { donnees: RapportDeLaSemaine }) {
  const r = donnees.rapport
  return (
    <Card>
      <div className="stack">
        <p className="rapport__periode">Semaine {donnees.periode}</p>
        <ul className="rapport__lignes">
          {donnees.lignes.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {r.prochaineSeance && (
          <p className="rapport__prochaine">
            Prochaine séance : {r.prochaineSeance.titre}, {quand(r.prochaineSeance.debut)}.
          </p>
        )}
      </div>
    </Card>
  )
}

/** L'élève : voir son rapport et l'envoyer. */
export function RapportEleve() {
  const etat = useAsync(() => rapportApi.mien(), [])
  const [copie, setCopie] = useState(false)
  const [lien, setLien] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)

  if (etat.loading) return <Skeleton />
  if (etat.error || !etat.data) {
    return (
      <div className="screen screen--narrow">
        <Banner tone="ko">{etat.error ?? 'Le rapport n’a pas pu être préparé.'}</Banner>
      </div>
    )
  }
  const d = etat.data
  const lienActuel = lien ?? d.lien
  const message = lien ? d.message.replace(d.lien, lien) : d.message

  async function copier() {
    try {
      await navigator.clipboard.writeText(lienActuel)
      setCopie(true)
    } catch {
      setCopie(false)
    }
  }

  async function changer() {
    setOccupe(true)
    try {
      setLien((await rapportApi.nouveauLien()).lien)
      setCopie(false)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title="Le rapport de votre semaine" onBack />
      {/* Une semaine encore vide (21/12) : avant d'envoyer « 0 quiz » à ses
          parents, l'élève peut en faire un. */}
      {d.rapport.minutes === 0 && d.rapport.quiz === 0 && d.rapport.examens.length === 0 ? (
        <MotDeChouette
          pose="montre"
          action={
            <Link className="btn btn--ghost" to="/quiz">
              Faire un quiz
            </Link>
          }
        >
          Le rapport de cette semaine est encore vide. Un quiz terminé s’y inscrit tout de suite.
        </MotDeChouette>
      ) : null}
      <Lignes donnees={d} />
      <a
        className="btn btn--primary rapport__whatsapp"
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer"
      >
        <WhatsappLogo weight="duotone" aria-hidden="true" />
        Envoyer à mes parents sur WhatsApp
      </a>
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <Button variant="ghost" onClick={() => void copier()}>
          {copie ? 'Lien copié' : 'Copier le lien'}
        </Button>
        <Button variant="quiet" onClick={() => void changer()} occupe={occupe} libelleOccupe="Changement…">
          Changer de lien
        </Button>
      </div>
      <p className="rapport__aide">
        Vos parents voient ce rapport sans compte. Changer de lien coupe l’ancien.
      </p>
    </div>
  )
}

/** Le parent : le rapport, sans compte, par le lien reçu. */
export function RapportParent() {
  const { jeton = '' } = useParams()
  const etat = useAsync(() => rapportApi.parJeton(jeton), [jeton])

  return (
    <div className="rapport-parent">
      <div className="screen screen--narrow stack stack--loose">
        <p className="rapport-parent__marque">EduQuali</p>
        {etat.loading && <Skeleton />}
        {etat.error && <Banner tone="ko">{etat.error}</Banner>}
        {etat.data && (
          <>
            <h1 className="rapport-parent__titre">La semaine de {etat.data.rapport.prenom}</h1>
            <Lignes donnees={etat.data} />
            <p className="rapport__aide">
              Les minutes et les notes sont comptées par EduQuali, pas déclarées par l’élève.
            </p>
          </>
        )}
        <Link className="btn btn--ghost" to="/eleves">Découvrir EduQuali</Link>
      </div>
    </div>
  )
}
