import { PageHead } from '../components/kit'
import { LaboTableau } from '../labo/LaboTableau'

/**
 * L'onglet « Labo » (21/12) : les quatre laboratoires, pour l'élève qui
 * s'exerce, le professeur qui prépare ou montre une expérience en direct,
 * et l'école qui les découvre depuis son tableau.
 */
export function Labo() {
  return (
    <div className="screen stack">
      <PageHead title="Laboratoires" />
      <LaboTableau mode="compte" />
    </div>
  )
}
