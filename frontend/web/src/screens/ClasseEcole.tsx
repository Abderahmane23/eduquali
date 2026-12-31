import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ecole, serveurDisponible, type DemandeDInscription, type SeanceDeClasse } from '../api/server'
import { PageHead, RowItem } from '../components/kit'
import { Banner, Button, Card, Chip, Progress, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { differer, useEnAttente } from '../lib/annuler'
import { AllerA } from '../components/ActionVide'
import { dureeEnMots } from '../lib/format'
import { quandEnMots } from '../lib/ecole'

/**
 * La fiche d'une classe, pour l'école (17/12).
 *
 * Qui enseigne quelle matière, qui est inscrit et qui n'a pas encore ouvert
 * son compte, et « Retirer » pour l'élève parti : sans lui, il restait dans la
 * classe, dans ses groupes, et dans la facture.
 *
 * Le 28/12 : « en cliquant sur une classe, on obtient tous les détails des
 * séances tenues ». En tête, le résumé (élèves, professeur principal, séances,
 * présence, temps suivi) ; puis les demandes arrivées par le lien ; puis les
 * séances tenues ces 90 jours, chacune avec ses présents et ses minutes.
 */
export function ClasseEcole() {
  const { id = '' } = useParams()
  const fiche = useAsync(
    () => (serveurDisponible ? ecole.classe(id) : Promise.resolve(undefined)),
    [id],
  )
  /*
   * Retirer : l'élève disparaît tout de suite, et « Annuler » reste cinq
   * secondes (lot 6) avant que le retrait parte. Il remplace « Confirmer /
   * Garder » : un clic de moins, et l'erreur se rattrape.
   */
  const enAttente = useEnAttente()
  const retirer = (eleve: { id: string; nom: string }) =>
    differer({
      cle: `eleve:${id}:${eleve.id}`,
      texte: `${eleve.nom} ne fait plus partie de la classe.`,
      faire: () => ecole.retirerEleve(id, eleve.id),
      apres: () => fiche.reload(),
    })

  if (fiche.loading) {
    return (
      <div className="screen">
        <Skeleton height={96} count={3} />
      </div>
    )
  }
  if (fiche.error || !fiche.data) {
    return (
      <div className="screen stack">
        <Banner tone="ko">{fiche.error ?? 'Classe introuvable.'}</Banner>
        <Link className="btn btn--ghost" to="/configuration">
          Revenir aux classes
        </Link>
      </div>
    )
  }

  const classe = fiche.data
  const inscrits = classe.eleves.filter((e) => e.inscrit).length
  const seances = classe.seances ?? []
  const places = seances.reduce((n, s) => n + s.inscrits, 0)
  const presents = seances.reduce((n, s) => n + s.presents, 0)
  const suivies = seances.reduce((n, s) => n + s.suivies, 0)

  return (
    <div className="screen stack stack--loose">
      <PageHead title={classe.nom} sur={classe.niveau ?? undefined} onBack />

      <div className="resume-classe resume-classe--cinq">
        <span>
          <span className="carte-classe__libelle">Élèves</span>
          <b>{classe.eleves.length}</b>
          <span className="carte-classe__libelle">{inscrits} inscrits</span>
        </span>
        <span>
          <span className="carte-classe__libelle">Professeur principal</span>
          <b className="resume-classe__mot">{classe.professeurPrincipal?.nom ?? '—'}</b>
        </span>
        <span>
          <span className="carte-classe__libelle">Séances tenues</span>
          <b>{classe.seances ? seances.length : '—'}</b>
          <span className="carte-classe__libelle">90 derniers jours</span>
        </span>
        <span>
          <span className="carte-classe__libelle">Présence</span>
          <b>{places > 0 ? `${presents} sur ${places}` : '—'}</b>
        </span>
        <span>
          <span className="carte-classe__libelle">Temps suivi</span>
          <b>{places > 0 ? dureeEnMots(suivies) : '—'}</b>
        </span>
      </div>

      <DemandesDeLaClasse demandes={classe.demandes ?? []} onRepondu={fiche.reload} />

      <section className="stack stack--tight" aria-labelledby="seances-tenues">
        <h2 id="seances-tenues" className="tb-section__titre">Séances tenues</h2>
        {classe.seances === null ? (
          <Banner tone="attente">Les séances n’ont pas pu être lues. Rechargez la page dans un instant.</Banner>
        ) : seances.length === 0 ? (
          <div className="card vide-court">
            <p className="muted small">
              Aucune séance tenue par les élèves de cette classe ces 90 derniers jours.
            </p>
            <AllerA vers="/presence?vue=seances" second>Voir toutes les séances</AllerA>
          </div>
        ) : (
          <div className="cartes-eleves">
            {seances.map((s) => (
              <CarteSeance key={s.id} seance={s} />
            ))}
          </div>
        )}
      </section>

      <section className="stack stack--tight" aria-labelledby="matieres">
        <h2 id="matieres" className="tb-section__titre">Matières</h2>
        {classe.matieres.length === 0 ? (
          <div className="card vide-court">
            <p className="muted small">Aucune matière pour l’instant.</p>
            <AllerA vers="/configuration" second>Gérer les classes</AllerA>
          </div>
        ) : (
          classe.matieres.map((m) => (
            <RowItem key={m.id} icon="file" title={m.matiere} sub={m.professeur || 'Professeur'} />
          ))
        )}
      </section>

      <section className="stack stack--tight" aria-labelledby="eleves-de-la-classe">
        <div className="row row--between">
          <h2 id="eleves-de-la-classe" className="tb-section__titre">Élèves</h2>
          <Link className="small" to="/configuration">
            Ajouter des élèves
          </Link>
        </div>
        {classe.eleves.length === 0 ? (
          <div className="card vide-court">
            <p className="muted small">Aucun élève pour l’instant. Partagez le lien de la classe, ou ajoutez-les.</p>
            <AllerA vers="/configuration">Ajouter des élèves</AllerA>
          </div>
        ) : (
          classe.eleves.filter((e) => !enAttente(`eleve:${id}:${e.id}`)).map((e) => (
            <Card key={e.id}>
              <div className="row row--between">
                <span className="stack stack--tight" style={{ gap: 0 }}>
                  {/* Le nom mène à sa fiche (27/12) : ses cours, son temps suivi. */}
                  <Link className="small" to={`/presence/eleves/${e.id}`}>
                    <strong>{e.nom}</strong>
                  </Link>
                  <span className="faint micro">
                    {e.numero ?? ''}
                    {e.matricule ? ` · Matricule ${e.matricule}` : ''}
                  </span>
                </span>
                <span className="row" style={{ gap: 'var(--espace-2)' }}>
                  <Chip tone={e.inscrit ? 'ok' : 'attente'}>
                    {e.inscrit ? 'Inscrit' : 'Invité'}
                  </Chip>
                  <Button variant="quiet" onClick={() => retirer(e)}>
                    Retirer
                  </Button>
                </span>
              </div>
            </Card>
          ))
        )}
        <p className="faint micro">
          Un élève retiré quitte la classe et ses groupes. Il n’est plus compté
          dans la facture des mois suivants.
        </p>
      </section>
    </div>
  )
}

/** Une séance tenue : quand, qui, combien étaient là, combien de minutes. */
function CarteSeance({ seance }: { seance: SeanceDeClasse }) {
  return (
    <article className="carte-eleve-presence">
      <span className="carte-eleve-presence__tete">
        <strong className="carte-eleve-presence__nom">{seance.matiere ?? seance.titre}</strong>
        <Chip tone={seance.presents >= seance.inscrits ? 'ok' : undefined}>
          {seance.presents} sur {seance.inscrits}
        </Chip>
      </span>
      <dl className="carte-eleve-presence__donnees">
        <div>
          <dt>Date</dt>
          <dd>{quandEnMots(seance.debut)}</dd>
        </div>
        <div>
          <dt>Professeur</dt>
          <dd>{seance.professeur || '—'}</dd>
        </div>
        <div>
          <dt>Durée</dt>
          <dd>{dureeEnMots(seance.duree)}</dd>
        </div>
        <div>
          <dt>Temps suivi</dt>
          <dd>{`${dureeEnMots(seance.suivies)} sur ${dureeEnMots(seance.dues)}`}</dd>
        </div>
      </dl>
      {seance.dues > 0 ? <Progress value={seance.suivies / seance.dues} label={`Temps suivi, ${seance.titre}`} /> : null}
      {seance.titre && seance.matiere && seance.titre !== seance.matiere ? (
        <span className="muted small">{seance.titre}</span>
      ) : null}
    </article>
  )
}

/**
 * Les demandes arrivées par le lien de la classe (28/12) : accepter fait
 * entrer l'élève, refuser le prévient. Rien ne s'affiche sans demande.
 */
export function DemandesDeLaClasse({
  demandes,
  onRepondu,
  avecClasse = false,
}: {
  demandes: DemandeDInscription[]
  onRepondu: () => void
  avecClasse?: boolean
}) {
  const [envoi, setEnvoi] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string>()
  if (demandes.length === 0) return null

  const repondre = async (id: string, accepte: boolean) => {
    setEnvoi(id)
    setErreur(undefined)
    try {
      await ecole.repondreALaDemande(id, accepte)
      onRepondu()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'La réponse n’est pas partie. Réessayez dans un instant.')
    } finally {
      setEnvoi(null)
    }
  }

  return (
    <section className="card tb-carte" aria-labelledby="demandes-inscription">
      <div className="tb-carte__tete">
        <h2 id="demandes-inscription" className="tb-carte__titre">
          Demandes d’inscription
        </h2>
        <Chip tone="attente">{demandes.length}</Chip>
      </div>
      <ul className="tb-lignes">
        {demandes.map((d) => (
          <li key={d.id} className="demande">
            <span className="demande__qui">
              <strong>{d.nom}</strong>
              <span className="muted small">
                {[avecClasse ? d.classe : null, d.numero, quandEnMots(d.creeLe)].filter(Boolean).join(' · ')}
              </span>
              {d.message ? <span className="small">« {d.message} »</span> : null}
            </span>
            <span className="demande__gestes">
              <Button variant="ghost" disabled={envoi !== null} onClick={() => void repondre(d.id, false)}>
                Refuser
              </Button>
              <Button disabled={envoi !== null} occupe={envoi === d.id} libelleOccupe="…" onClick={() => void repondre(d.id, true)}>
                Accepter
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
    </section>
  )
}
