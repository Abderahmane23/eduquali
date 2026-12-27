import { Link, useParams } from 'react-router-dom'

import { ecole, serveurDisponible } from '../api/server'
import { PageHead, RowItem } from '../components/kit'
import { Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { differer, useEnAttente } from '../lib/annuler'
import { AllerA } from '../components/ActionVide'

/**
 * La fiche d'une classe, pour l'école (17/12).
 *
 * Qui enseigne quelle matière, qui est inscrit et qui n'a pas encore ouvert
 * son compte, et « Retirer » pour l'élève parti : sans lui, il restait dans la
 * classe, dans ses groupes, et dans la facture.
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

  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title={classe.nom} />
      <p className="muted small">
        {[classe.niveau, `${classe.eleves.length} élève${classe.eleves.length > 1 ? 's' : ''}`, `${inscrits} inscrit${inscrits > 1 ? 's' : ''}`]
          .filter(Boolean)
          .join(' · ')}
      </p>

      <section className="stack stack--tight">
        <h2 className="section-title">Matières</h2>
        {classe.matieres.length === 0 ? (
          <p className="muted small">Aucune matière pour l’instant.</p>
        ) : (
          classe.matieres.map((m) => (
            <RowItem key={m.id} icon="file" title={m.matiere} sub={m.professeur || 'Professeur'} />
          ))
        )}
      </section>

      <section className="stack stack--tight">
        <div className="row row--between">
          <h2 className="section-title">Élèves</h2>
          <Link className="small" to="/configuration">
            Ajouter des élèves
          </Link>
        </div>
        {classe.eleves.length === 0 ? (
          <EmptyState
            icon="users"
            title="Aucun élève"
            description="Collez la liste de vos élèves depuis « Classes » : un nom et un numéro par ligne."
            action={<AllerA vers="/configuration">Ajouter des élèves</AllerA>}
          />
        ) : (
          classe.eleves.filter((e) => !enAttente(`eleve:${id}:${e.id}`)).map((e) => (
            <Card key={e.id}>
              <div className="row row--between">
                <span className="stack stack--tight" style={{ gap: 0 }}>
                  {/* Le nom mène à sa fiche (27/12) : ses cours, son temps suivi. */}
                  <Link className="small" to={`/presence/eleves/${e.id}`}>
                    <strong>{e.nom}</strong>
                  </Link>
                  <span className="faint micro">{e.numero ?? ''}</span>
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
