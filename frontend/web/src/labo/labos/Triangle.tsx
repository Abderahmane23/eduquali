import { useRef, useState, type PointerEvent } from 'react'

import { nombre } from '../calculs'
import {
  ConsigneDuDefi,
  Cran,
  dansLeDessin,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useVerifier,
  type Commun,
} from '../communs'
import {
  angle,
  candidatsTriangle,
  cosinus,
  COTE_MAX,
  COTE_MIN,
  DEPART,
  ecrireHypotenuse,
  ecrireRapport,
  entiere,
  hypotenuse,
  sinus,
  tangente,
  type EtatTriangle,
} from './triangle.regles'

/**
 * Le labo « Le triangle rectangle » (23/12, lot 3).
 *
 * A reste à l'origine, l'angle droit est en C. On glisse B, ou on règle les
 * deux côtés au cran près : l'hypoténuse, l'angle A et ses trois rapports
 * suivent. Le quadrillage ne change pas d'échelle : un triangle deux fois
 * plus grand garde le même angle, et cela se voit.
 */
const PAS = 21
const GAUCHE = 36
const BAS = 284
const px = (x: number) => GAUCHE + x * PAS
const py = (y: number) => BAS - y * PAS
const borner = (v: number) => Math.max(COTE_MIN, Math.min(COTE_MAX, v))
const CARREAUX = Array.from({ length: COTE_MAX + 1 }, (_, k) => k)

export function LaboTriangle({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('triangle', jour, candidatsTriangle)
  const [etat, setEtat] = useState<EtatTriangle>(DEPART)
  useVerifier('triangle', defis, etat, c)
  const dessin = useRef<SVGSVGElement>(null)

  const glisser = (ev: PointerEvent<SVGCircleElement>) => {
    // Seulement pendant l'appui : la poignée a capturé le pointeur.
    if (!ev.currentTarget.hasPointerCapture(ev.pointerId) || !dessin.current) return
    const lieu = dansLeDessin(dessin.current, ev.clientX, ev.clientY)
    if (!lieu) return
    const adjacent = borner(Math.round((lieu.x - GAUCHE) / PAS))
    const oppose = borner(Math.round((BAS - lieu.y) / PAS))
    setEtat((e) => (e.adjacent === adjacent && e.oppose === oppose ? e : { adjacent, oppose }))
  }
  const saisir = (ev: PointerEvent<SVGCircleElement>) => ev.currentTarget.setPointerCapture(ev.pointerId)

  const a = etat.adjacent
  const b = etat.oppose
  const ab = hypotenuse(etat)
  const degres = angle(etat)
  const theta = (degres * Math.PI) / 180
  // L'arc de l'angle A : il rétrécit avec un petit côté adjacent, pour rester dans le triangle.
  const rayon = Math.min(30, a * PAS * 0.6)
  const juste = entiere(etat)

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="triangle" defis={defis} c={c} />
        <svg
          ref={dessin}
          viewBox="0 0 320 320"
          role="img"
          aria-label={`Un triangle ABC rectangle en C : côté adjacent AC = ${a}, côté opposé BC = ${b}, hypoténuse AB = ${ecrireHypotenuse(etat)}. L’angle A mesure ${nombre(degres, 1)}°.`}
        >
          {CARREAUX.map((k) => (
            <g key={k} stroke="var(--ligne)" strokeWidth="0.75">
              <path d={`M${px(k)} ${py(0)}V${py(COTE_MAX)}`} />
              <path d={`M${px(0)} ${py(k)}H${px(COTE_MAX)}`} />
            </g>
          ))}
          <path d={`M${px(0)} ${py(0)}H${px(a)}V${py(b)}Z`} fill="var(--violette-pale)" stroke="var(--encre)" strokeWidth="2.5" strokeLinejoin="round" />
          {/* L'hypoténuse, par-dessus : le côté qu'on cherche le plus souvent. */}
          <path d={`M${px(0)} ${py(0)}L${px(a)} ${py(b)}`} stroke="var(--violette)" strokeWidth="3.5" strokeLinecap="round" />
          {/* L'angle droit, en C. */}
          <path d={`M${px(a) - 10} ${py(0)}V${py(0) - 10}H${px(a)}`} fill="none" stroke="var(--encre)" strokeWidth="1.5" />
          {/* L'angle A. */}
          <path
            d={`M${px(0) + rayon} ${py(0)}A${rayon} ${rayon} 0 0 0 ${px(0) + rayon * Math.cos(theta)} ${py(0) - rayon * Math.sin(theta)}`}
            fill="none"
            stroke="var(--encre)"
            strokeWidth="2"
          />
          {a >= 4 ? (
            <text
              x={px(0) + (rayon + 8) * Math.cos(theta / 2)}
              y={py(0) - (rayon + 8) * Math.sin(theta / 2) + 4}
              className="labo__legende labo__legende--point labo__legende--nue"
            >
              {nombre(degres, 1)}°
            </text>
          ) : null}
          <g className="labo__legende labo__legende--point">
            <text x={px(0) - 8} y={py(0) + 16} textAnchor="end">A</text>
            <text x={px(a) + 8} y={py(0) + 16}>C</text>
            <text x={px(a) + 12} y={py(b) - 10}>B</text>
          </g>
          {/* Les trois longueurs, chacune à côté de son côté. */}
          <g className="labo__legende">
            <text x={px(a / 2)} y={py(0) + 16} textAnchor="middle">{a}</text>
            <text x={px(a) + 8} y={py(b / 2) + 4}>{b}</text>
            <text x={px(a / 2) - (12 * b) / ab} y={py(b / 2) - (12 * a) / ab} textAnchor="end">
              {juste ?? nombre(ab, 2)}
            </text>
          </g>
          <circle cx={px(a)} cy={py(b)} r="9" fill="var(--vert)" stroke="var(--encre)" strokeWidth="2" />
          {/* La poignée : plus large que le point, pour le doigt. */}
          <circle className="labo__poignee" aria-hidden="true" cx={px(a)} cy={py(b)} r="30" fill="transparent" onPointerDown={saisir} onPointerMove={glisser} />
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Angle A"
          valeur={`${nombre(degres, 1)}°`}
          detail={`Hypoténuse AB = ${ecrireHypotenuse(etat)} · sin A = ${ecrireRapport(b, juste, sinus(etat))} · cos A = ${ecrireRapport(a, juste, cosinus(etat))} · tan A = ${ecrireRapport(b, a, tangente(etat))}`}
        />
        <div className="labo__crans">
          <Cran libelle="Côté adjacent AC" valeur={a} min={COTE_MIN} max={COTE_MAX} onChange={(adjacent) => setEtat({ ...etat, adjacent })} />
          <Cran libelle="Côté opposé BC" valeur={b} min={COTE_MIN} max={COTE_MAX} onChange={(oppose) => setEtat({ ...etat, oppose })} />
        </div>
        <p className="labo__formule">sin = opposé ÷ hypoténuse · cos = adjacent ÷ hypoténuse · tan = opposé ÷ adjacent</p>
        <PanneauDefis laboId="triangle" defis={defis} c={c} />
      </div>
    </div>
  )
}
