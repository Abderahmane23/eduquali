import { annulerLeGeste, fermerLeRefus, useGesteDiffere } from '../lib/annuler'

/**
 * La barre « … · Annuler » (lot 6, 26/12) : ce qui vient de partir, et cinq
 * secondes pour le rattraper. Un trait qui raccourcit montre le temps qui
 * reste. Si le serveur refuse ensuite, la barre dit pourquoi, mot pour mot
 * (« des familles ont payé ce cours »), et l'élément est revenu à sa place.
 */
export function BarreAnnuler() {
  const { attente, refus } = useGesteDiffere()
  if (!attente && !refus) return null
  return (
    <div className={`annuler${refus && !attente ? ' annuler--refus' : ''}`} role="status" aria-live="polite">
      {attente ? (
        <>
          <span className="annuler__texte">{attente.texte}</span>
          <button type="button" className="annuler__bouton" onClick={annulerLeGeste}>
            Annuler
          </button>
          {/* `key` : un nouveau geste repart d'un trait entier. */}
          <span key={`${attente.cle}-${attente.jusqua}`} className="annuler__temps" aria-hidden="true" />
        </>
      ) : (
        <>
          <span className="annuler__texte">{refus}</span>
          <button type="button" className="annuler__bouton" onClick={fermerLeRefus}>
            Fermer
          </button>
        </>
      )}
    </div>
  )
}
