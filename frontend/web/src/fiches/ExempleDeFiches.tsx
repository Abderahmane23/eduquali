import { EXEMPLE_DE_FICHES } from './exemple'
import { FichesDuCours } from './FichesDuCours'

/** L'exemple du site public, chargé à la demande avec son lecteur (21/12). */
export function ExempleDeFiches() {
  return <FichesDuCours contenu={EXEMPLE_DE_FICHES} exemple />
}
