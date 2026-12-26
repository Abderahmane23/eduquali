import { useId, useMemo, useState } from 'react'

import { nombre } from '../calculs'
import { ouverture } from '../defis'
import {
  Choix,
  ConsigneDuDefi,
  Curseur,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useEtatDoux,
  useVerifier,
  Valeurs,
  type Commun,
} from '../communs'
import {
  candidatsTangente,
  ecrireTangente,
  expliquerTangente,
  fonctionDe,
  FONCTIONS,
  local,
  nombreDerive,
  ouverturesTangente,
  REGLAGES_TANGENTE,
  sens,
  SENS_DU_NOMBRE_DERIVE,
  tangente,
  type EtatTangente,
} from './tangente.regles'

/**
 * Le labo « Tangente et dérivée » (23/12, lot 1).
 *
 * Un point glisse sur la courbe ; la tangente tourne avec lui, et sa pente se
 * lit. Les deux axes ont la même échelle : une pente de 1 se voit à 45°.
 */
const ECHELLE = 6
const px = (x: number) => 160 + (x / ECHELLE) * 150
const py = (y: number) => 160 - (y / ECHELLE) * 150
const ecrire = (v: number) => nombre(v, 2).replace('-', '−')

const PHRASES = {
  monte: 'Le coefficient directeur est positif : la fonction monte.',
  descend: 'Le coefficient directeur est négatif : la fonction descend.',
  maximum: 'La tangente est horizontale : la fonction passe par un maximum.',
  minimum: 'La tangente est horizontale : la fonction passe par un minimum.',
  palier: 'La tangente est horizontale.',
} as const

export function LaboTangente({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('tangente', jour, candidatsTangente)
  const [etat, setEtat] = useState<EtatTangente>(() => ouverture(defis, ouverturesTangente()))
  useVerifier('tangente', defis, etat, c)
  const repere = useId()
  const f = fonctionDe(etat)

  const courbe = useMemo(() => {
    const points: string[] = []
    for (let x = -ECHELLE; x <= ECHELLE + 1e-9; x += 0.1) {
      const y = Math.max(-40, Math.min(40, f.f(x)))
      points.push(`${points.length ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`)
    }
    return points.join('')
  }, [f])

  // Le dessin glisse vers les nouveaux réglages (lot 3.8) ; les phrases lisent l'état exact.
  const vu = useEtatDoux(etat)
  const y0 = f.f(vu.x0)
  const { m, p } = tangente(vu)
  const etatDuPoint = sens(etat)
  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="tangente" defis={defis} c={c} />
        <svg
          viewBox="0 0 320 320"
          role="img"
          aria-label={`La courbe de f(x) = ${f.ecriture}, et sa tangente au point d’abscisse ${ecrire(etat.x0)} : ${ecrireTangente(etat)}.`}
        >
          <defs>
            <clipPath id={repere}>
              <rect x="10" y="10" width="300" height="300" />
            </clipPath>
          </defs>
          {[-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((k) => (
            <g key={k} stroke="var(--ligne)" strokeWidth="0.75">
              <path d={`M${px(k)} 10V310`} />
              <path d={`M10 ${py(k)}H310`} />
            </g>
          ))}
          <path d="M10 160H310M160 10V310" stroke="var(--crayon)" strokeWidth="1.5" />
          <g clipPath={`url(#${repere})`}>
            <path d={courbe} fill="none" stroke="var(--violette)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            {/* La tangente : y = m x + p, d'un bord à l'autre. */}
            <path
              className="labo__tangente"
              d={`M${px(-9)} ${py(m * -9 + p)}L${px(9)} ${py(m * 9 + p)}`}
              stroke="var(--encre)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Un pas vers la droite, et ce dont la tangente monte : sa pente. */}
            {etatDuPoint === 'monte' || etatDuPoint === 'descend' ? (
              <path
                d={`M${px(vu.x0)} ${py(y0)}H${px(vu.x0 + 1)}V${py(y0 + m)}`}
                fill="none"
                stroke="var(--crayon)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            ) : null}
          </g>
          {[-4, -2, 2, 4].map((k) => (
            <g key={`g${k}`} className="labo__legende">
              <text x={px(k)} y="176" textAnchor="middle">{k}</text>
              <text x="152" y={py(k) + 4} textAnchor="end">{k}</text>
            </g>
          ))}
          <circle cx={px(vu.x0)} cy={py(y0)} r="8" fill="var(--surligneur)" stroke="var(--encre)" strokeWidth="2" />
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Nombre dérivé"
          lettre={`f′(${ecrire(etat.x0)})`}
          valeur={ecrire(nombreDerive(etat))}
          detail={`${SENS_DU_NOMBRE_DERIVE} ${PHRASES[etatDuPoint].replace(/(maximum|minimum)\.$/, local(etat) ? '$1 local.' : '$1.')}`}
        />
        <Choix
          {...REGLAGES_TANGENTE.fonction}
          valeurs={FONCTIONS.map((x) => x.id)}
          valeur={etat.fonction}
          ecrire={(id) => FONCTIONS.find((x) => x.id === id)!.ecriture}
          onChange={(fonction) => setEtat({ ...etat, fonction })}
        />
        <Curseur {...REGLAGES_TANGENTE.x0} valeur={etat.x0} min={-3} max={3} pas={0.5} ecrire={ecrire} onChange={(x0) => setEtat({ ...etat, x0 })} />
        <Valeurs {...expliquerTangente(etat)} />
        <PanneauDefis laboId="tangente" defis={defis} c={c} />
      </div>
    </div>
  )
}
