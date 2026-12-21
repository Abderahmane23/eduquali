import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { rejoindre, type GroupeARejoindre } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { MotDeChouette } from './Chouette'
import { Banner, Button, EmptyState, Field, Icon, Skeleton, TextInput } from './ui'

/**
 * Rejoindre un groupe (20/12, demande du propriétaire).
 *
 * Comme on cherche un clan : chaque carte montre la classe, son école, ses
 * professeurs, ses matières et ses membres, avec un seul geste, « Demander à
 * rejoindre ». Le professeur ou l'école reçoit la demande et accepte ; le
 * groupe apparaît alors dans les messages de l'élève.
 */
export function RejoindreUnGroupe({ onFermer }: { onFermer?: () => void }) {
  const liste = useAsync(() => rejoindre.groupes(), [])
  const [cherche, setCherche] = useState('')
  const [envoyees, setEnvoyees] = useState<ReadonlySet<string>>(new Set())
  const [enCours, setEnCours] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const groupes = useMemo(() => {
    const mots = sansAccents(cherche).split(/\s+/).filter(Boolean)
    return (liste.data?.groupes ?? []).filter((g) => {
      if (mots.length === 0) return true
      const texte = sansAccents(
        [g.nom, g.ecole, g.ville, ...g.professeurs, ...g.matieres].filter(Boolean).join(' '),
      )
      return mots.every((m) => texte.includes(m))
    })
  }, [liste.data, cherche])

  // Les demandes en attente : celles du serveur, et celles de cette visite.
  const enAttente = (liste.data?.groupes ?? []).filter(
    (g) => g.demande === 'EN_ATTENTE' || envoyees.has(`${g.kind}:${g.sourceId}`),
  )

  const demander = async (g: GroupeARejoindre) => {
    const cle = `${g.kind}:${g.sourceId}`
    setErreur(undefined)
    setEnCours(cle)
    // Tout de suite « Demande envoyée » : on revient en arrière si ça échoue.
    setEnvoyees((avant) => new Set(avant).add(cle))
    try {
      await rejoindre.demander(g.kind, g.sourceId)
    } catch (cause) {
      setEnvoyees((avant) => {
        const apres = new Set(avant)
        apres.delete(cle)
        return apres
      })
      setErreur(cause instanceof Error ? cause.message : 'La demande n’est pas partie. Réessayez.')
    } finally {
      setEnCours(undefined)
    }
  }

  return (
    <section className="rejoindre" aria-labelledby="rejoindre-titre">
      <div className="row row--between">
        <h2 id="rejoindre-titre" className="carte-titre">Rejoindre un groupe</h2>
        {onFermer ? (
          <button type="button" className="rejoindre__fermer" onClick={onFermer} aria-label="Fermer la liste">
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </div>
      <Field label="Chercher une classe, une école, un professeur">
        <TextInput
          type="search"
          value={cherche}
          onChange={(e) => setCherche(e.target.value)}
          placeholder="Mathématiques, Conakry…"
          maxLength={80}
        />
      </Field>
      {/* Ce qui suit « Demande envoyée » (21/12) : rien ne le disait. Pas
          sur une recherche sans résultat, qui a déjà sa chouette. */}
      {enAttente.length > 0 && groupes.length > 0 ? (
        <MotDeChouette pose="salue">
          {enAttente.length === 1
            ? `Votre demande est partie vers « ${enAttente[0]!.nom} ». Le groupe s’ouvre dans vos messages dès qu’elle est acceptée.`
            : `${enAttente.length} demandes sont parties. Chaque groupe s’ouvre dans vos messages dès qu’il vous accepte.`}
        </MotDeChouette>
      ) : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      {liste.loading ? <Skeleton height={112} count={3} /> : null}
      {liste.error ? <Banner tone="ko">{liste.error}</Banner> : null}

      {liste.data && groupes.length === 0 ? (
        <EmptyState
          icon="users"
          chouette={cherche ? 'cherche' : 'dort'}
          title={cherche ? 'Aucune classe pour cette recherche' : 'Aucune classe ouverte pour l’instant'}
          description="Les classes des professeurs vérifiés et des écoles publiques s’affichent ici."
          action={
            <Link className="btn btn--ghost" to="/professeurs">
              Voir les professeurs
            </Link>
          }
        />
      ) : null}

      <ul className="clans">
        {groupes.map((g) => {
          const cle = `${g.kind}:${g.sourceId}`
          const envoyee = g.demande === 'EN_ATTENTE' || envoyees.has(cle)
          return (
            <li key={cle} className="clan">
              <div className="clan__tete">
                <span className={`clan__blason clan__blason--${g.kind === 'CLASSE' ? 'prof' : 'ecole'}`} aria-hidden="true">
                  <Icon name={g.kind === 'CLASSE' ? 'user' : 'home'} size={20} />
                </span>
                <div className="clan__qui">
                  <strong className="clan__nom">{g.nom}</strong>
                  <span className="muted small">
                    {[g.kind === 'CLASSE' ? 'Professeur' : 'École', g.ecole, g.ville].filter(Boolean).join(' · ')}
                  </span>
                </div>
                <span className="clan__membres" aria-label={`${g.membres} ${g.membres > 1 ? 'membres' : 'membre'}`}>
                  <Icon name="users" size={16} />
                  {g.membres}
                </span>
              </div>
              {g.kind === 'CLASSE_ECOLE' && g.professeurs.length > 0 ? (
                <p className="small">Avec {g.professeurs.join(', ')}</p>
              ) : null}
              {g.matieres.length > 0 ? (
                <p className="clan__matieres">
                  {g.matieres.map((m) => (
                    <span key={m} className="chip">{m}</span>
                  ))}
                </p>
              ) : null}
              <Button
                variant={envoyee ? 'ghost' : 'primary'}
                disabled={envoyee}
                occupe={enCours === cle}
                libelleOccupe="Envoi…"
                onClick={() => void demander(g)}
              >
                {envoyee ? 'Demande envoyée' : 'Demander à rejoindre'}
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const sansAccents = (texte: string) =>
  texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
