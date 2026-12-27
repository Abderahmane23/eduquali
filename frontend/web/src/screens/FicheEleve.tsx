import { Link, useParams } from 'react-router-dom'

import { ecole, serveurDisponible } from '../api/server'
import { Etat, Kpi, Kpis } from '../components/Kpi'
import { Banner, Progress, Skeleton } from '../components/ui'
import { dureeEnMots } from '../lib/format'
import { useAsync } from '../lib/useAsync'

const leJour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const leJourEtLHeure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/**
 * La fiche d'un élève, pour son école (27/12).
 *
 * Demande du propriétaire : « au clic, voir le détail de chaque élève : les
 * cours qu'il suit, les heures et les minutes qu'il y passe, et les autres
 * informations ». Sur les 90 derniers jours, dans les cours des professeurs
 * de l'école : le temps suivi est compté par le serveur, à la minute,
 * plafonné à la durée de chaque séance.
 *
 * Un élève seulement invité n'a pas encore ouvert son compte : la fiche le
 * dit, et ne montre que ce que l'école a saisi.
 */
export function FicheEleve() {
  const { id = '' } = useParams()
  const lecture = useAsync(() => (serveurDisponible ? ecole.eleve(id) : Promise.resolve(undefined)), [id])
  const f = lecture.data

  return (
    <div className="screen stack">
      <Link className="small" to="/presence">← Présence</Link>
      {lecture.loading ? <Skeleton count={4} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {f ? (
        <>
          <header className="tdb-tete">
            <div>
              <p className="tdb-tete__sur">
                <Link to={`/classes/${f.eleve.classeId}`}>{f.eleve.classe}</Link>
              </p>
              <h1 className="tdb-tete__titre">{f.eleve.nom}</h1>
            </div>
            <Etat ton={f.eleve.statut === 'ACTIVE' ? 'ok' : 'attention'}>
              {f.eleve.statut === 'ACTIVE' ? 'Inscrit' : 'Invité'}
            </Etat>
          </header>

          {f.compte === null ? (
            <Banner tone="attente">
              Compte pas encore ouvert. Son temps suivi s’affichera ici dès qu’il aura ouvert son compte et accepté la classe.
            </Banner>
          ) : null}

          <Kpis libelle="Ses chiffres">
            <Kpi
              libelle="Temps suivi"
              valeur={dureeEnMots(f.total.suivies)}
              sous={f.total.dues > 0 ? `sur ${dureeEnMots(f.total.dues)} dues · 90 jours` : '90 derniers jours'}
            />
            <Kpi
              libelle="Présence"
              valeur={f.total.places > 0 ? `${Math.round((f.total.presences / f.total.places) * 100)} %` : '—'}
              sous={f.total.places > 0 ? `${f.total.presences} séances suivies sur ${f.total.places}` : 'Aucune séance'}
            />
            <Kpi libelle="Cours suivis" valeur={String(f.cours.length)} sous="chez vos professeurs" />
            <Kpi libelle="Quiz terminés" valeur={String(f.quiz.termines)} sous="90 derniers jours" />
          </Kpis>

          <div className="fiche-eleve">
            <section className="tdb-carte fiche-eleve__large" aria-label="Cours suivis">
              <div className="tdb-carte__tete">
                <h2 className="tdb-carte__titre">Cours suivis</h2>
              </div>
              {f.cours.length === 0 ? (
                <p className="muted small">Aucune séance chez vos professeurs ces 90 derniers jours.</p>
              ) : (
                <ul className="tdb-lignes">
                  {f.cours.map((c) => {
                    const p = c.dues > 0 ? c.suivies / c.dues : 0
                    return (
                      <li key={c.id} className="tdb-ligne">
                        <span className="tdb-ligne__nom">{c.titre}</span>
                        <strong className="small">{dureeEnMots(c.suivies)}</strong>
                        <span className="tdb-ligne__detail">
                          {[
                            c.professeur,
                            `${c.presences} séance${c.presences > 1 ? 's' : ''} suivie${c.presences > 1 ? 's' : ''} sur ${c.places}`,
                            `sur ${dureeEnMots(c.dues)}`,
                            c.derniere ? `dernière le ${leJour(c.derniere)}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <Progress value={p} label={`Temps suivi, ${c.titre}`} />
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="tdb-carte" aria-label="Dernières séances">
              <div className="tdb-carte__tete">
                <h2 className="tdb-carte__titre">Dernières séances</h2>
              </div>
              {f.seances.length === 0 ? (
                <p className="muted small">Aucune séance terminée.</p>
              ) : (
                <ul className="tdb-lignes">
                  {f.seances.map((s) => (
                    <li key={s.id} className="tdb-ligne">
                      <span className="tdb-ligne__nom">{s.titre}</span>
                      <Etat ton={s.suivies === 0 ? 'ko' : s.suivies * 4 < s.dues * 3 ? 'attention' : 'ok'}>
                        {s.suivies === 0 ? 'Absence' : `${s.suivies} min sur ${s.dues}`}
                      </Etat>
                      <span className="tdb-ligne__detail">{leJourEtLHeure(s.debut)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="tdb-carte" aria-label="Quiz et informations">
              <div className="tdb-carte__tete">
                <h2 className="tdb-carte__titre">Quiz terminés</h2>
              </div>
              {f.quiz.derniers.length === 0 ? (
                <p className="muted small">Aucun quiz de vos professeurs terminé ces 90 derniers jours.</p>
              ) : (
                <ul className="tdb-lignes">
                  {f.quiz.derniers.map((q) => (
                    <li key={`${q.titre}-${q.le}`} className="tdb-ligne">
                      <span className="tdb-ligne__nom">{q.titre}</span>
                      <span className="muted small">{leJour(q.le)}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="tdb-carte__tete">
                <h2 className="tdb-carte__titre">Informations</h2>
              </div>
              <dl className="fiche-eleve__infos">
                {f.eleve.numero ? (
                  <>
                    <dt>Numéro</dt>
                    <dd>
                      <a href={`tel:+224${f.eleve.numero}`}>{f.eleve.numero.replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4')}</a>
                    </dd>
                  </>
                ) : null}
                <dt>Dans la classe depuis</dt>
                <dd>{leJour(f.eleve.ajouteLe)}</dd>
                {f.compte ? (
                  <>
                    {f.compte.ville ? (
                      <>
                        <dt>Ville</dt>
                        <dd>{f.compte.ville}</dd>
                      </>
                    ) : null}
                    <dt>Compte ouvert le</dt>
                    <dd>{leJour(f.compte.creeLe)}</dd>
                    <dt>Dernière connexion</dt>
                    <dd>{f.compte.derniereConnexion ? leJourEtLHeure(f.compte.derniereConnexion) : '—'}</dd>
                  </>
                ) : null}
              </dl>
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}
