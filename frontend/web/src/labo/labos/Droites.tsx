import { useId, useRef, useState, type PointerEvent } from 'react'

import {
  ConsigneDuDefi,
  Cran,
  dansLeDessin,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useEtatDoux,
  useVerifier,
  Valeurs,
  type Commun,
} from '../communs'
import {
  BORNE,
  candidatsDroites,
  confondus,
  decrireDroite,
  DEPART,
  equation,
  expliquerDroites,
  milieu,
  REGLAGES_DROITES,
  SENS_DES_COORDONNEES,
  vecteur,
  type EtatDroites,
} from './droites.regles'

/**
 * Le labo « Droites et vecteurs » (23/12, lot 1).
 *
 * Deux points se glissent sur le quadrillage ; la droite, le vecteur et
 * l'équation suivent. Les quatre crans font la même chose au clavier : un
 * point qu'on ne peut que glisser serait hors d'atteinte sans souris ni doigt.
 */
const ECHELLE = 6
const px = (x: number) => 160 + (x / ECHELLE) * 150
const py = (y: number) => 160 - (y / ECHELLE) * 150
// « + 0 » : `Math.round(-0.3)` rend un zéro négatif, qui s'écrirait « −0 ».
const borner = (v: number) => Math.max(-BORNE, Math.min(BORNE, v)) + 0

export function LaboDroites({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('droites', jour, candidatsDroites)
  const [etat, setEtat] = useState<EtatDroites>(DEPART)
  useVerifier('droites', defis, etat, c)
  const dessin = useRef<SVGSVGElement>(null)
  const repere = useId()
  const fleche = useId()

  const glisser = (point: 'a' | 'b') => (ev: PointerEvent<SVGCircleElement>) => {
    // Seulement pendant l'appui : la poignée a capturé le pointeur.
    if (!ev.currentTarget.hasPointerCapture(ev.pointerId) || !dessin.current) return
    const lieu = dansLeDessin(dessin.current, ev.clientX, ev.clientY)
    if (!lieu) return
    const x = borner(Math.round(((lieu.x - 160) / 150) * ECHELLE))
    const y = borner(Math.round(((160 - lieu.y) / 150) * ECHELLE))
    setEtat((e) => {
      if (point === 'a') return e.ax === x && e.ay === y ? e : { ...e, ax: x, ay: y }
      return e.bx === x && e.by === y ? e : { ...e, bx: x, by: y }
    })
  }
  const saisir = (ev: PointerEvent<SVGCircleElement>) => ev.currentTarget.setPointerCapture(ev.pointerId)

  const seul = confondus(etat)
  // Le dessin glisse vers les nouveaux réglages (lot 3.8) ; les phrases lisent l'état exact. La
  // poignée glisse aussi : pendant qu'on la tient, elle a capturé le pointeur.
  const vu = useEtatDoux(etat)
  const vv = vecteur(vu)
  const mv = milieu(vu)
  // La droite déborde du repère, qui la rogne : elle n'a ni début ni fin.
  const trace = seul
    ? null
    : Math.abs(vv.x) < 1e-6
      ? `M${px(vu.ax)} ${py(-9)}V${py(9)}`
      : `M${px(-9)} ${py(vu.ay + (vv.y / vv.x) * (-9 - vu.ax))}L${px(9)} ${py(vu.ay + (vv.y / vv.x) * (9 - vu.ax))}`

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="droites" defis={defis} c={c} />
        <svg
          ref={dessin}
          viewBox="0 0 320 320"
          role="img"
          aria-label={`Un repère : A en (${etat.ax} ; ${etat.ay}), B en (${etat.bx} ; ${etat.by}). ${seul ? 'Les deux points sont confondus.' : `La droite (AB) a pour équation ${equation(etat)}.`}`}
        >
          <defs>
            <clipPath id={repere}>
              <rect x="10" y="10" width="300" height="300" />
            </clipPath>
            <marker id={fleche} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--encre)" />
            </marker>
          </defs>
          {[-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((k) => (
            <g key={k} stroke="var(--ligne)" strokeWidth="0.75">
              <path d={`M${px(k)} 10V310`} />
              <path d={`M10 ${py(k)}H310`} />
            </g>
          ))}
          <path d="M10 160H310M160 10V310" stroke="var(--crayon)" strokeWidth="1.5" />
          {trace ? <path d={trace} clipPath={`url(#${repere})`} fill="none" stroke="var(--violette)" strokeWidth="3" strokeLinecap="round" /> : null}
          {/* Le pas de la pente : ce qu'on avance, puis ce qu'on monte. */}
          {!seul && vv.x !== 0 && vv.y !== 0 ? (
            <path
              d={`M${px(vu.ax)} ${py(vu.ay)}H${px(vu.bx)}V${py(vu.by)}`}
              fill="none"
              stroke="var(--crayon)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          ) : null}
          {/* Le vecteur AB, par-dessus la droite. */}
          {seul ? null : (
            <path
              d={`M${px(vu.ax)} ${py(vu.ay)}L${px(vu.bx)} ${py(vu.by)}`}
              stroke="var(--encre)"
              strokeWidth="3"
              markerEnd={`url(#${fleche})`}
            />
          )}
          {[-4, -2, 2, 4].map((k) => (
            <g key={`g${k}`} className="labo__legende">
              <text x={px(k)} y="176" textAnchor="middle">{k}</text>
              <text x="152" y={py(k) + 4} textAnchor="end">{k}</text>
            </g>
          ))}
          {seul ? null : <circle cx={px(mv.x)} cy={py(mv.y)} r="4" fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2" />}
          {(
            [
              ['a', 'A', vu.ax, vu.ay, 'var(--surligneur)'],
              ['b', 'B', vu.bx, vu.by, 'var(--vert)'],
            ] as const
          ).map(([cle, nom, x, y, teinte]) => {
            // Le nom se pose du côté opposé à l'autre point (24/12) : à droite
            // et au-dessus, il tombait sur le vecteur et sur le milieu.
            const autre = cle === 'a' ? { x: vu.bx, y: vu.by } : { x: vu.ax, y: vu.ay }
            const aGauche = x < autre.x || (x === autre.x && cle === 'a')
            const enBas = y < autre.y || (y === autre.y && cle === 'a')
            return (
              <g key={cle}>
                <circle cx={px(x)} cy={py(y)} r="9" fill={teinte} stroke="var(--encre)" strokeWidth="2" />
                <text
                  x={px(x) + (aGauche ? -13 : 13)}
                  y={py(y) + (enBas ? 22 : -12)}
                  textAnchor={aGauche ? 'end' : 'start'}
                  className="labo__legende labo__legende--point"
                >
                  {nom}
                </text>
                {/* La poignée : plus large que le point, pour le doigt. */}
                <circle
                  className="labo__poignee"
                  aria-hidden="true"
                  cx={px(x)}
                  cy={py(y)}
                  r="30"
                  fill="transparent"
                  onPointerDown={saisir}
                  onPointerMove={glisser(cle)}
                />
              </g>
            )
          })}
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture titre="Équation de la droite (AB)" valeur={seul ? '—' : equation(etat)} detail={decrireDroite(etat)} />
        <p className="labo__sens">{SENS_DES_COORDONNEES}</p>
        <div className="labo__crans">
          <Cran {...REGLAGES_DROITES.ax} valeur={etat.ax} min={-BORNE} max={BORNE} onChange={(ax) => setEtat({ ...etat, ax })} />
          <Cran {...REGLAGES_DROITES.ay} valeur={etat.ay} min={-BORNE} max={BORNE} onChange={(ay) => setEtat({ ...etat, ay })} />
          <Cran {...REGLAGES_DROITES.bx} valeur={etat.bx} min={-BORNE} max={BORNE} onChange={(bx) => setEtat({ ...etat, bx })} />
          <Cran {...REGLAGES_DROITES.by} valeur={etat.by} min={-BORNE} max={BORNE} onChange={(by) => setEtat({ ...etat, by })} />
        </div>
        <Valeurs {...expliquerDroites(etat)} />
        <PanneauDefis laboId="droites" defis={defis} c={c} />
      </div>
    </div>
  )
}
