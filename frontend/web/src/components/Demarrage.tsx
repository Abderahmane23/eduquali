import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { MotDeChouette } from './Chouette'
import { Icon } from './ui'

/** Une étape vers le premier résultat utile. */
export interface EtapeDeDemarrage {
  titre: string
  fait: boolean
  /** Où se fait l'étape, et le mot du bouton. Seule l'étape courante l'affiche. */
  vers?: string
  action?: string
  /** Une précision pour l'étape courante (« déposées : l'équipe les vérifie »). */
  precision?: string
}

/**
 * « Pour bien commencer » : du compte créé au premier résultat utile (18/12).
 *
 * Demande d'une revue : guider jusqu'au premier résultat, avec une
 * progression simple (« Étape 2 sur 3 ») et un message utile quand une étape
 * est faite — récompenser l'avancement réel, pas le clic. Donc :
 *
 *   * chaque étape est cochée par une donnée du serveur, jamais par un clic ;
 *   * ni série, ni classement, ni rappel culpabilisant ;
 *   * la carte disparaît quand tout est fait : elle n'a plus rien à dire.
 *
 * `bravo` dit ce qui vient d'être fait et ce qui suit, selon l'étape courante.
 * C'est la chouette qui le dit (21/12), en montrant le geste suivant.
 * `sansChouette` garde le paragraphe : pour un écran où elle parle déjà
 * ailleurs, car une vue n'en montre qu'une.
 */
export function Demarrage({
  etapes,
  bravo,
  pied,
  sansChouette = false,
}: {
  etapes: EtapeDeDemarrage[]
  bravo?: (courante: number) => string | undefined
  sansChouette?: boolean
  /** Un geste de plus, sous les étapes : « Inviter un ami » (19/12). */
  pied?: ReactNode
}) {
  const id = useId()
  const courante = etapes.findIndex((e) => !e.fait)
  if (courante === -1) return null
  const message = bravo?.(courante)

  return (
    <section className="card demarrage" aria-labelledby={id}>
      <div className="row row--between">
        <h2 id={id} className="carte-titre">
          Pour bien commencer
        </h2>
        <span className="chip">
          Étape {courante + 1} sur {etapes.length}
        </span>
      </div>
      {message ? (
        sansChouette ? (
          <p className="demarrage__bravo">{message}</p>
        ) : (
          <MotDeChouette pose="montre">{message}</MotDeChouette>
        )
      ) : null}
      <ol className="demarrage__liste">
        {etapes.map((etape, i) => (
          <li
            key={etape.titre}
            className={`demarrage__etape${etape.fait ? ' demarrage__etape--faite' : ''}${
              i === courante ? ' demarrage__etape--courante' : ''
            }`}
            aria-current={i === courante ? 'step' : undefined}
          >
            <span className="demarrage__rond" aria-hidden="true">
              {etape.fait ? <Icon name="check" size={16} /> : i + 1}
            </span>
            <span className="demarrage__texte">
              {etape.fait ? <span className="sr-only">Fait : </span> : null}
              {etape.titre}
              {i === courante && etape.precision ? (
                <span className="demarrage__precision">{etape.precision}</span>
              ) : null}
            </span>
            {i === courante && etape.vers ? (
              <Link className="btn btn--primary demarrage__action" to={etape.vers}>
                {etape.action ?? 'Commencer'}
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
      {pied ? <div className="demarrage__pied">{pied}</div> : null}
    </section>
  )
}
