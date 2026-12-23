import { useId, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'

import { api } from '../api'
import { AUTRES, matiereRetenue, type Groupe, type Matiere } from '../lib/rangement'
import { useAsync } from '../lib/useAsync'
import { Field, Select } from './ui'

/**
 * Le rangement des exercices de l'élève (23/12) : un menu « Matière », et une
 * section par matière. Les règles sont dans `lib/rangement.ts`.
 *
 * Les trois sous-onglets de la rubrique « Examens blancs » s'en servent
 * (examens, quiz, fiches) : un élève qui a compris l'un a compris les autres.
 */

/** Les matières du référentiel, dans leur ordre. Vide tant qu'il charge. */
export function useMatieres(): { matieres: Matiere[]; charge: boolean } {
  const lecture = useAsync(() => api.subjects(), [])
  // Un référentiel illisible ne cache pas les exercices : ils s'affichent
  // sans sections, comme avant.
  return { matieres: lecture.data ?? [], charge: lecture.loading }
}

/**
 * La matière choisie, gardée dans l'adresse : en revenant d'un examen, on
 * retrouve la liste comme on l'a laissée.
 */
export function useMatiereChoisie<T>(groupes: Groupe<T>[]) {
  const [params, setParams] = useSearchParams()
  const matiere = matiereRetenue(groupes, params.get('matiere'))
  const choisir = (cle: string) => {
    const suite = new URLSearchParams(params)
    if (cle) suite.set('matiere', cle)
    else suite.delete('matiere')
    setParams(suite, { replace: true })
  }
  return { matiere, choisir, visibles: matiere ? groupes.filter((g) => g.cle === matiere) : groupes }
}

/** Y a-t-il de quoi ranger ? Une seule section sans nom ne s'annonce pas. */
const sansSections = <T,>(groupes: Groupe<T>[]) => groupes.length === 1 && groupes[0]?.cle === AUTRES

/** Le menu « Matière ». Il ne paraît que s'il y a au moins deux matières. */
export function FiltreMatiere<T>({
  groupes,
  matiere,
  onChoisir,
}: {
  groupes: Groupe<T>[]
  matiere: string
  onChoisir: (cle: string) => void
}) {
  if (groupes.length < 2) return null
  const total = groupes.reduce((somme, g) => somme + g.elements.length, 0)
  return (
    <div className="rangement__filtre">
      <Field label="Matière">
        <Select value={matiere} onChange={(e) => onChoisir(e.target.value)}>
          <option value="">Toutes les matières ({total})</option>
          {groupes.map((g) => (
            <option key={g.cle} value={g.cle}>
              {g.nom} ({g.elements.length})
            </option>
          ))}
        </Select>
      </Field>
    </div>
  )
}

/** Les sections : le nom de la matière, son compte, puis ses exercices. */
export function Sections<T>({
  groupes,
  compte,
  className,
  niveau = 2,
  children,
}: {
  groupes: Groupe<T>[]
  /** « 2 à faire sur 5 », « 3 fiches » : ce qui s'écrit à droite du nom. */
  compte: (groupe: Groupe<T>) => string
  /** La classe de la liste d'une section : la même qu'avant le rangement. */
  className: string
  /** Le rang du titre : 3 quand la page porte déjà un titre de liste. */
  niveau?: 2 | 3
  children: (element: T) => ReactNode
}) {
  const prefixe = useId()
  if (sansSections(groupes)) {
    return <div className={className}>{groupes[0]!.elements.map(children)}</div>
  }
  const Titre = niveau === 3 ? 'h3' : 'h2'
  return (
    // Plusieurs matières : côte à côte sur un écran large (voir la feuille).
    <div className={`stack stack--loose${groupes.length > 1 ? ' rangement--colonnes' : ''}`}>
      {groupes.map((groupe, rang) => {
        // Le rang, et non la clé : un nom de matière peut porter une espace.
        const id = `${prefixe}-${rang}`
        return (
          <section key={groupe.cle} className="stack stack--tight" aria-labelledby={id}>
            <div className="rangement__tete">
              <Titre className="carte-titre" id={id}>
                {groupe.nom}
              </Titre>
              <span className="faint small">{compte(groupe)}</span>
            </div>
            <div className={className}>{groupe.elements.map(children)}</div>
          </section>
        )
      })}
    </div>
  )
}
