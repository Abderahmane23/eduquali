import { Link } from 'react-router-dom'

import { ecole, serveurDisponible } from '../api/server'
import { AllerA } from '../components/ActionVide'
import { PageHead } from '../components/kit'
import { Banner, Chip, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { DemandesDeLaClasse } from './ClasseEcole'

/**
 * Les élèves de l'établissement, rangés par classes (28/12).
 *
 * « Ses élèves sont clairement visibles dans un onglet dédié et rangés par
 * classes. » En tête, les demandes arrivées par le lien des classes, à
 * accepter ou refuser ; puis une carte par classe, avec ses élèves.
 */
export function ElevesEcole() {
  const presence = useAsync(
    () => (serveurDisponible ? ecole.presence(30) : Promise.resolve(undefined)),
    [],
  )
  const demandes = useAsync(
    () => (serveurDisponible ? ecole.demandesDInscription() : Promise.resolve({ demandes: [] })),
    [],
  )

  if (presence.loading && !presence.data) {
    return (
      <div className="screen">
        <Skeleton height={120} count={3} />
      </div>
    )
  }

  const donnees = presence.data
  const eleves = donnees?.eleves ?? []

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Élèves" sur={donnees ? `${eleves.length} élève${eleves.length > 1 ? 's' : ''}` : undefined} />

      {presence.error ? <Banner tone="ko">{presence.error}</Banner> : null}

      <DemandesDeLaClasse
        demandes={demandes.data?.demandes ?? []}
        avecClasse
        onRepondu={() => {
          demandes.reload()
          presence.reload()
        }}
      />

      {donnees && donnees.classes.length === 0 ? (
        <div className="card vide-court">
          <p className="muted small">Aucune classe pour l’instant. Créez une classe, puis partagez son lien à vos élèves.</p>
          <AllerA vers="/configuration">Créer une classe</AllerA>
        </div>
      ) : null}

      {(donnees?.classes ?? []).map((classe) => {
        const siens = eleves.filter((e) => e.classeId === classe.id)
        return (
          <section key={classe.id} className="card tb-carte" aria-labelledby={`classe-${classe.id}`}>
            <div className="tb-carte__tete">
              <h2 id={`classe-${classe.id}`} className="tb-carte__titre">
                {classe.nom}
              </h2>
              <Link className="small" to={`/classes/${classe.id}`}>
                {siens.length} élève{siens.length > 1 ? 's' : ''}
              </Link>
            </div>
            {siens.length === 0 ? (
              <div className="vide-court">
                <p className="muted small">Aucun élève dans cette classe.</p>
                <AllerA vers="/configuration" second>Ajouter des élèves</AllerA>
              </div>
            ) : (
              <ul className="pile-eleves pile-eleves--grille">
                {siens.map((e) => (
                  <li key={e.id}>
                    <Link className="pile-eleves__carte pile-eleves__carte--lien" to={`/presence/eleves/${e.id}`}>
                      <span className="ajout-eleves__initiales" aria-hidden="true">
                        {e.nom
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((m) => m[0]?.toUpperCase())
                          .join('')}
                      </span>
                      <span className="ajout-eleves__qui">
                        <strong>{e.nom}</strong>
                      </span>
                      <Chip tone={e.statut === 'ACTIVE' ? 'ok' : 'attente'}>
                        {e.statut === 'ACTIVE' ? 'Inscrit' : 'Invité'}
                      </Chip>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
