import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UsersThree } from '@phosphor-icons/react/dist/csr/UsersThree'

import { olympiades as olympiadesApi, type Olympiades, type OlympiadesMoi } from '../api/server'
import { AllerA, SEntrainerAvecLAssistant } from '../components/ActionVide'
import { EnteteQuizEleve } from '../components/EnteteEleve'
import { TableauDesMedailles, TourDeGuinee, dateEnMots } from '../components/Olympiades'
import { PageHead, RowItem, Statut } from '../components/kit'
import { Banner, Button, Card, Skeleton } from '../components/ui'
import { MotDeChouette } from '../components/Chouette'
import { useAsync } from '../lib/useAsync'
import { celebrer } from '../components/Reussite'
import { useSession } from '../app/session'

/**
 * Les Olympiades EduQuali, dans l'app (20/12).
 *
 * L'élève voit son équipe, l'épreuve de la semaine, son relais et la ville
 * atteinte sur le tour de Guinée. L'école inscrit ses classes.
 */
export function MesOlympiades() {
  const { session } = useSession()
  const moi = useAsync<OlympiadesMoi>(() => olympiadesApi.moi(), [])
  const saison = useAsync<Olympiades>(() => olympiadesApi.saison(), [])
  const ecole = session?.role === 'INSTITUTION'

  return (
    <div className="screen stack stack--loose">
      {ecole ? <PageHead title="Olympiades EduQuali" /> : <EnteteQuizEleve />}
      {(moi.loading || saison.loading) && <Skeleton />}
      {moi.error && <Banner tone="ko">{moi.error}</Banner>}
      {moi.data && saison.data && (
        ecole
          ? <PourLEcole moi={moi.data} saison={saison.data} />
          : <PourLEleve moi={moi.data} saison={saison.data} />
      )}
    </div>
  )
}

function Calendrier({ saison }: { saison: Olympiades }) {
  if (!saison.saison) return null
  const avant = saison.semaine === null && saison.saison.debut > new Date().toISOString().slice(0, 10)
  return (
    <Card>
      <RowItem
        title={saison.saison.titre}
        sub={
          avant
            ? `Elle commence le ${dateEnMots(saison.saison.debut)} : une épreuve par semaine, jusqu’au ${dateEnMots(saison.saison.fin)}.`
            : saison.semaine
              ? `Semaine ${saison.semaine} sur 20`
              : `Terminée le ${dateEnMots(saison.saison.fin)}`
        }
        end={<Statut ton={avant ? 'attente' : 'ok'}>{avant ? 'Bientôt' : 'En cours'}</Statut>}
      />
    </Card>
  )
}

function PourLEleve({ moi, saison }: { moi: OlympiadesMoi; saison: Olympiades }) {
  const equipe = moi.equipe
  // Lue et notée une seule fois, au premier rendu : relue ensuite, elle
  // vaudrait déjà la ville atteinte, et la pastille n'avancerait plus.
  const [depuis] = useState(() => villeDejaVue(saison.saison?.id, equipe?.etapes ?? 0))
  const relais = moi.relais ?? saison.relais
  // La ville a changé depuis la dernière lecture sur cet appareil (21/12) :
  // la chouette le dit une fois, pendant que la pastille du tour avance.
  const avance = Boolean(equipe) && depuis !== undefined && (equipe?.etapes ?? 0) > depuis
  return (
    <>
      <Calendrier saison={saison} />

      {equipe && avance && (
        <MotDeChouette pose="bravo">Votre équipe avance : elle est maintenant à {equipe.ville}.</MotDeChouette>
      )}

      {!moi.examen && (
        <Banner>
          Les Olympiades préparent le BEPC et le BAC. Indiquez votre classe dans votre profil pour
          courir avec votre équipe.
        </Banner>
      )}

      {equipe && (
        <Card>
          <div className="stack">
            <div className="equipe">
              <UsersThree className="equipe__icone" weight="duotone" aria-hidden="true" />
              <div>
                <p className="equipe__nom">{equipe.nom}</p>
                {/* La bulle vient de dire la ville : on ne la répète pas. */}
                {avance ? null : <p className="equipe__ville">À {equipe.ville} sur le tour de Guinée</p>}
              </div>
            </div>
            <p className="equipe__relais">
              {equipe.participants} sur {equipe.membres} ont passé l’épreuve de la semaine.
              {' '}Votre équipe marque si {relais.au_moins} élèves sur {relais.sur} la passent.
            </p>
            {moi.epreuve && !moi.epreuve.faite && (
              <Link className="btn btn--primary" to={`/quiz/${encodeURIComponent(moi.epreuve.quizId)}`}>
                Passer l’épreuve de la semaine
              </Link>
            )}
            {moi.epreuve?.faite && (
              <Statut ton="ok" icon="check">
                Épreuve passée{moi.epreuve.note !== null ? ` : ${String(moi.epreuve.note).replace('.', ',')} sur 20` : ''}
              </Statut>
            )}
            {!moi.epreuve && moi.examen && (
              <p className="equipe__relais">
                L’épreuve de la semaine n’est pas encore publiée. Entraînez-vous en attendant.
              </p>
            )}
          </div>
        </Card>
      )}

      <TourDeGuinee
        villes={saison.tour}
        etapes={equipe?.etapes ?? 0}
        equipe={equipe?.nom}
        depuis={depuis}
      />

      <TableauDesMedailles
        titre="Le tableau des médailles"
        lignes={saison.tableau}
        vide="Les premières médailles tombent à la fin de la première semaine."
      />

      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        <AllerA vers="/examens">Passer un examen blanc</AllerA>
        <SEntrainerAvecLAssistant sujet={moi.examen ? `préparation au ${moi.examen}` : undefined} second />
      </div>
    </>
  )
}

function PourLEcole({ moi, saison }: { moi: OlympiadesMoi; saison: Olympiades }) {
  const [inscrite, setInscrite] = useState(Boolean(moi.ecole?.inscrite))
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  // L'effet immédiat (20/12) : inscrite au toucher, et la fête ; refusée,
  // le bouton revient avec la raison.
  async function inscrire() {
    setOccupe(true)
    setErreur(null)
    setInscrite(true)
    void celebrer()
    try {
      await olympiadesApi.inscrire()
    } catch (cause) {
      setInscrite(false)
      setErreur(cause instanceof Error ? cause.message : 'L’inscription n’a pas abouti.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <>
      <Calendrier saison={saison} />
      <Card>
        <div className="stack">
          <p>
            Chaque classe de 10e année et de terminale devient une équipe. Elle marque si
            {' '}{saison.relais.au_moins} élèves sur {saison.relais.sur} passent l’épreuve de la semaine.
          </p>
          {inscrite ? (
            <Statut ton="ok" icon="check">Votre école est inscrite</Statut>
          ) : (
            <Button onClick={() => void inscrire()} occupe={occupe} libelleOccupe="Inscription…">
              Inscrire mes classes
            </Button>
          )}
          {erreur && <Banner tone="ko">{erreur}</Banner>}
        </div>
      </Card>
      <TableauDesMedailles
        titre="Le tableau des écoles"
        lignes={saison.ecoles}
        vide={`${saison.ecolesInscrites} école${saison.ecolesInscrites > 1 ? 's' : ''} inscrite${saison.ecolesInscrites > 1 ? 's' : ''}. Les médailles tombent à la fin de la première semaine.`}
      />
      <TourDeGuinee villes={saison.tour} />
    </>
  )
}

/**
 * La ville vue à la dernière visite, et on note la nouvelle (20/12) : la
 * pastille du tour n'avance en image qu'une fois. Sans stockage, pas
 * d'animation, la ville atteinte s'affiche directement.
 */
function villeDejaVue(saisonId: string | undefined, etapes: number): number | undefined {
  if (!saisonId) return undefined
  const cle = `tour-vu:${saisonId}`
  try {
    const avant = window.localStorage.getItem(cle)
    window.localStorage.setItem(cle, String(etapes))
    return avant === null ? undefined : Number(avant)
  } catch {
    return undefined
  }
}
