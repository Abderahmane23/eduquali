import { useParams } from 'react-router-dom'

import { LaboOuvert } from '../components/LaboOuvert'
import { AppBar } from '../components/ui'

/** La page d'un labo à soi, ouverte depuis une séance ou un cours (lot 3). */
export function LaboPerso() {
  const { id = '' } = useParams()
  return (
    <>
      <AppBar title="Le labo de votre professeur" onBack />
      <div className="screen stack">
        <LaboOuvert id={id} />
      </div>
    </>
  )
}
