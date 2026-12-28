import { Link } from 'react-router-dom'

import { rattachement, serveurDisponible } from '../api/server'
import { AllerA } from '../components/ActionVide'
import { InvitationsEcole } from '../components/Invitations'
import { PageHead } from '../components/kit'
import { TuileIcone } from '../components/Kpi'
import { Banner, Chip, Skeleton } from '../components/ui'
import { quandEnMots } from '../lib/ecole'
import { useAsync } from '../lib/useAsync'

/**
 * « Mon école » (28/12), pour l'élève.
 *
 * Demande du propriétaire : « un écran qui regroupe toutes les informations
 * relatives à l'école de l'étudiant, ses classes, professeurs et groupes de
 * discussion ; séparer clairement le profil créé en solo du profil affilié à
 * un établissement ».
 *
 * Affilié : chaque école, ses classes, le professeur principal et ceux des
 * matières, et le groupe de la classe. En solo : une carte « Compte
 * personnel » qui le dit, et comment rejoindre son école.
 */
export function MonEcole() {
  const lecture = useAsync(
    () => (serveurDisponible ? rattachement.monEcole() : Promise.resolve({ ecoles: [], demandes: [] })),
    [],
  )

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Mon école" />
      {/* Une invitation de l'école attend une réponse : en tête. */}
      <InvitationsEcole role="STUDENT" />
      {lecture.loading ? <Skeleton height={120} count={2} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}

      {(lecture.data?.demandes ?? []).map((d) => (
        <div key={d.id} className="card rattache-ligne">
          <TuileIcone icone="clock" ton="jaune" />
          <span className="rattache-ligne__texte">
            <strong>Demande en attente · {d.classe}</strong>
            <span className="muted small">
              {d.ecole} · envoyée {quandEnMots(d.creeLe)}
            </span>
          </span>
        </div>
      ))}

      {lecture.data && lecture.data.ecoles.length === 0 ? (
        <section className="card compte-solo" aria-labelledby="compte-solo">
          <Chip>Compte personnel</Chip>
          <h2 id="compte-solo" className="tb-carte__titre">
            Vous n’êtes rattaché à aucune école
          </h2>
          <p className="muted small">
            Vos séances, vos cours et vos quiz sont à vous. Pour rejoindre votre classe, ouvrez le lien que votre
            école vous envoie.
          </p>
          <AllerA vers="/etablissements" second>
            Voir les établissements
          </AllerA>
        </section>
      ) : null}

      {(lecture.data?.ecoles ?? []).map((ecole) => (
        <section key={ecole.id} className="stack" aria-labelledby={`ecole-${ecole.id}`}>
          <div className="ecole-entete">
            <TuileIcone icone="briefcase" />
            <span>
              <h2 id={`ecole-${ecole.id}`} className="tb-section__titre">
                {ecole.nom}
              </h2>
              <span className="muted small">{ecole.ville}</span>
            </span>
            <Link className="small" to={`/etablissements/${ecole.id}`}>
              Sa page
            </Link>
          </div>
          <div className="cartes-classes">
            {ecole.classes.map((classe) => (
              <article key={classe.id} className="carte-classe carte-classe--fixe">
                <span className="carte-classe__tete">
                  <TuileIcone icone="users" />
                  <strong className="carte-classe__nom">{classe.nom}</strong>
                </span>
                {classe.niveau ? <span className="muted small">{classe.niveau}</span> : null}
                <span className="carte-classe__chiffres">
                  <span>
                    <span className="carte-classe__libelle">Professeur principal</span>
                    <b className="carte-classe__mot">{classe.professeurPrincipal ?? '—'}</b>
                  </span>
                </span>
                {classe.matieres.length > 0 ? (
                  <ul className="matieres-classe">
                    {classe.matieres.map((m) => (
                      <li key={m.matiere}>
                        <span>{m.matiere}</span>
                        <span className="muted small">{m.professeur || '—'}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted small">Les matières de la classe s’afficheront ici.</span>
                )}
                <AllerA vers="/messages" second>
                  Ouvrir le groupe de la classe
                </AllerA>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/**
 * « Mon établissement » (28/12), pour le professeur : la même logique. Les
 * établissements où il enseigne, ses classes (matières, professeur
 * principal, élèves), et l'accès aux groupes. En solo : « Compte personnel ».
 */
export function MonEtablissement() {
  const lecture = useAsync(
    () => (serveurDisponible ? rattachement.monEtablissement() : Promise.resolve({ etablissements: [] })),
    [],
  )
  const etablissements = lecture.data?.etablissements ?? []

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Mon établissement" />
      <InvitationsEcole role="TEACHER" />
      {lecture.loading ? <Skeleton height={120} count={2} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}

      {lecture.data && etablissements.length === 0 ? (
        <section className="card compte-solo" aria-labelledby="compte-solo-prof">
          <Chip>Compte personnel</Chip>
          <h2 id="compte-solo-prof" className="tb-carte__titre">
            Vous enseignez à votre compte
          </h2>
          <p className="muted small">
            Vos séances, vos cours et vos élèves sont à vous. Un établissement peut vous inviter : l’invitation
            s’affichera ici.
          </p>
          <AllerA vers="/offres" second>
            Voir les offres des écoles
          </AllerA>
        </section>
      ) : null}

      {etablissements.map((e) => (
        <section key={e.id} className="stack" aria-labelledby={`etab-${e.id}`}>
          <div className="ecole-entete">
            <TuileIcone icone="briefcase" />
            <span>
              <h2 id={`etab-${e.id}`} className="tb-section__titre">
                {e.nom}
              </h2>
              <span className="muted small">{e.ville}</span>
            </span>
            <Chip tone={e.statut === 'ACTIVE' ? 'ok' : 'attente'}>{e.statut === 'ACTIVE' ? 'Membre' : 'Invitation'}</Chip>
          </div>
          {e.classes.length === 0 ? (
            <div className="card vide-court">
              <p className="muted small">Aucune classe ne vous est confiée pour l’instant.</p>
              <AllerA vers="/messages" second>
                Écrire à l’établissement
              </AllerA>
            </div>
          ) : (
            <div className="cartes-classes">
              {e.classes.map((classe) => (
                <article key={classe.id} className="carte-classe carte-classe--fixe">
                  <span className="carte-classe__tete">
                    <TuileIcone icone="users" />
                    <strong className="carte-classe__nom">{classe.nom}</strong>
                    {classe.principal ? <Chip tone="violette">Principal</Chip> : null}
                  </span>
                  <span className="carte-classe__chiffres">
                    <span>
                      <span className="carte-classe__libelle">Élèves</span>
                      <b>{classe.eleves}</b>
                    </span>
                    <span>
                      <span className="carte-classe__libelle">Matières</span>
                      <b className="carte-classe__mot">{classe.matieres.join(', ') || '—'}</b>
                    </span>
                  </span>
                  {classe.niveau ? <span className="muted small">{classe.niveau}</span> : null}
                  <AllerA vers="/messages" second>
                    Ouvrir le groupe de la classe
                  </AllerA>
                </article>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
