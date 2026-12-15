import { useEffect } from 'react'

import { secours, serveurDisponible } from '../api/server'
import { FormulaireSecours } from '../components/AdresseDeSecours'
import { Skeleton } from '../components/ui'
import { useAsync } from '../lib/useAsync'

/**
 * Une seule question, juste après la création du compte.
 *
 * Pas dans les questions facultatives de la fin : beaucoup de gens ne les
 * remplissent jamais, et c'est le jour où l'on a oublié son mot de passe
 * qu'on découvre qu'on n'a pas répondu.
 *
 * L'inscription garde ses trois étapes ; celle-ci vient après, une fois le
 * compte créé. Un élève ou un professeur peut passer. Une école, non : elle
 * tient les données de ses élèves et un abonnement — mais si le code ne peut
 * pas partir, c'est notre panne et elle continue.
 */
export function EcranSecours({
  role,
  onSuite,
}: {
  role: string
  onSuite: () => void
}) {
  const lecture = useAsync(
    () => (serveurDisponible ? secours.lire() : Promise.resolve(undefined)),
    [],
  )
  const etat = lecture.data
  // Rien à demander : pas de serveur, pas d'envoi possible, déjà une adresse,
  // ou une lecture en panne. On ne retient personne devant une page vide.
  const rienADemander =
    !lecture.loading && (!etat || !etat.possible || etat.adresse !== null)

  useEffect(() => {
    if (rienADemander) onSuite()
  }, [rienADemander, onSuite])

  if (!etat || rienADemander) {
    return (
      <div className="screen screen--narrow">
        <Skeleton height={96} count={2} />
      </div>
    )
  }

  return (
    <div className="screen screen--narrow stack stack--loose">
      <header className="stack stack--tight">
        <img src="/favicon.svg" alt="EduQuali" width={36} height={36} />
        <h1 className="page-title">
          Où vous envoyer un code si vous oubliez votre mot de passe ?
        </h1>
        <p>Vous continuerez d’entrer avec votre numéro.</p>
      </header>
      <FormulaireSecours
        etat={etat}
        eleve={role === 'STUDENT'}
        onFait={onSuite}
        onPlusTard={
          etat.obligatoire
            ? undefined
            : () => {
                void secours.plusTard().catch(() => {})
                onSuite()
              }
        }
      />
    </div>
  )
}
