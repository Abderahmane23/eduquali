import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ecole, serveurDisponible } from '../api/server'
import { PageHead, RowItem } from '../components/kit'
import { Banner, Button, Card, Chip, EmptyState, Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'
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
  const [aRetirer, setARetirer] = useState<string>()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const retirer = async (eleveId: string) => {
    setEnvoi(true)
    setErreur(undefined)
    try {
      await ecole.retirerEleve(id, eleveId)
      setARetirer(undefined)
      fiche.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
    } finally {
      setEnvoi(false)
    }
  }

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
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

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
          classe.eleves.map((e) => (
            <Card key={e.id}>
              <div className="row row--between">
                <span className="stack stack--tight" style={{ gap: 0 }}>
                  <strong className="small">{e.nom}</strong>
                  <span className="faint micro">{e.numero ?? ''}</span>
                </span>
                <span className="row" style={{ gap: 'var(--espace-2)' }}>
                  <Chip tone={e.inscrit ? 'ok' : 'attente'}>
                    {e.inscrit ? 'Inscrit' : 'Invité'}
                  </Chip>
                  {aRetirer === e.id ? (
                    <>
                      <Button variant="ghost" occupe={envoi} libelleOccupe="Retrait…" onClick={() => retirer(e.id)}>
                        Confirmer
                      </Button>
                      <Button variant="quiet" onClick={() => setARetirer(undefined)}>
                        Garder
                      </Button>
                    </>
                  ) : (
                    <Button variant="quiet" onClick={() => setARetirer(e.id)}>
                      Retirer
                    </Button>
                  )}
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
