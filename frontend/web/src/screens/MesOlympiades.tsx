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

      {/* Pas dans les dix de son école (25/12) : il s'entraîne, sans marquer. */}
      {!equipe && moi.examen ? (
        <Banner>
          Pour la saison 1, chaque école de Conakry inscrit dix élèves. Si la vôtre vous choisit, votre équipe
          s’affichera ici ; en attendant, les épreuves de la semaine restent ouvertes pour vous entraîner.
        </Banner>
      ) : null}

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

/**
 * L'école choisit ses dix élèves (25/12, 0113).
 *
 * Décision du propriétaire : la saison 1 ne couvre que Conakry, et chaque
 * établissement précise les dix élèves qu'il inscrit. La liste montre les
 * élèves de ses classes ; ceux qui n'ont pas encore de compte ne se cochent
 * pas : sans compte, on ne passe pas l'épreuve, et le relais serait perdu.
 */
function PourLEcole({ moi, saison }: { moi: OlympiadesMoi; saison: Olympiades }) {
  const ecole = moi.ecole
  const aChoisir = ecole?.aChoisir ?? 10
  const [inscrite, setInscrite] = useState(Boolean(ecole?.inscrite))
  const [choix, setChoix] = useState<Set<string>>(() => new Set((ecole?.eleves ?? []).filter((e) => e.choisi).map((e) => e.id)))
  const [modifier, setModifier] = useState(!ecole?.inscrite)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const eleves = ecole?.eleves ?? []

  const basculer = (id: string) =>
    setChoix((avant) => {
      const apres = new Set(avant)
      if (apres.has(id)) apres.delete(id)
      else if (apres.size < aChoisir) apres.add(id)
      return apres
    })

  async function inscrire() {
    setOccupe(true)
    setErreur(null)
    try {
      await olympiadesApi.inscrire([...choix])
      if (!inscrite) void celebrer()
      setInscrite(true)
      setModifier(false)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'L’inscription n’a pas abouti.')
    } finally {
      setOccupe(false)
    }
  }

  // Hors de Conakry : la saison 1 ne se court pas encore chez elle.
  if (ecole && ecole.aConakry === false) {
    return (
      <>
        <Calendrier saison={saison} />
        <Card>
          <p>
            La saison 1 des Olympiades se court à Conakry. Votre école{ecole.ville ? `, à ${ecole.ville},` : ''} pourra
            s’inscrire à une prochaine saison.
          </p>
        </Card>
        <TableauDesMedailles titre="Le tableau des écoles" lignes={saison.ecoles} vide="Les médailles tombent à la fin de la première semaine." />
      </>
    )
  }

  const choisis = eleves.filter((e) => choix.has(e.id))

  return (
    <>
      <Calendrier saison={saison} />
      <Card>
        <div className="stack">
          <p>
            Votre école court avec dix élèves de 10e année ou de terminale, que vous choisissez. L’équipe marque si
            {' '}{saison.relais.au_moins} sur {saison.relais.sur} passent l’épreuve de la semaine.
          </p>
          {inscrite && !modifier ? (
            <>
              <Statut ton="ok" icon="check">Votre école est inscrite avec ses dix élèves</Statut>
              <ul className="olympiades-dix">
                {choisis.map((e) => (
                  <li key={e.id}>
                    <strong>{e.nom}</strong> <span className="muted small">{e.classe}</span>
                  </li>
                ))}
              </ul>
              <div>
                <Button variant="ghost" onClick={() => setModifier(true)}>Changer les élèves</Button>
              </div>
            </>
          ) : eleves.length === 0 ? (
            <p className="muted">
              Aucun élève dans vos classes pour l’instant. Ajoutez-les depuis « Classes », puis revenez les choisir.
            </p>
          ) : (
            <>
              <p className="olympiades-compte" aria-live="polite">
                <strong>{choix.size} sur {aChoisir}</strong> élèves choisis
              </p>
              <ul className="olympiades-choix">
                {eleves.map((e) => (
                  <li key={e.id}>
                    <label className={`olympiades-eleve${e.compte ? '' : ' olympiades-eleve--sans-compte'}`}>
                      <input
                        type="checkbox"
                        checked={choix.has(e.id)}
                        disabled={!e.compte || (!choix.has(e.id) && choix.size >= aChoisir)}
                        onChange={() => basculer(e.id)}
                      />
                      <span>
                        <strong>{e.nom}</strong>
                        <span className="muted small">
                          {' '}{e.classe}
                          {e.compte ? '' : ' · pas encore de compte'}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <Button
                onClick={() => void inscrire()}
                disabled={choix.size !== aChoisir}
                occupe={occupe}
                libelleOccupe="Inscription…"
              >
                {choix.size === aChoisir ? 'Inscrire ces dix élèves' : `Choisissez encore ${aChoisir - choix.size} élève${aChoisir - choix.size > 1 ? 's' : ''}`}
              </Button>
            </>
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
