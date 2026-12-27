import { LaboTableau } from '../labo/LaboTableau'

/**
 * L'onglet « Labo » (21/12) : les laboratoires, pour l'élève qui
 * s'exerce, le professeur qui prépare ou montre une expérience en direct,
 * et l'école qui les découvre depuis son tableau.
 */
export function Labo() {
  return (
    <div className="screen stack">
      {/* Le titre « Labo » et la pastille « Changer d'exercice » sont dans le labo (27/12). */}
      <LaboTableau mode="compte" />
    </div>
  )
}
