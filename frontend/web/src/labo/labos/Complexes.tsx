import { useId, useRef, useState, type PointerEvent } from 'react'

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
  argument,
  BORNE,
  candidatsComplexes,
  carreDuModule,
  conjugue,
  DEPART,
  ecrireArgument,
  ecrireRacine,
  ecrireZ,
  foisI,
  huitiemes,
  module,
  oppose,
  type EtatComplexe,
} from './complexes.regles'

/**
 * Le labo « Le plan complexe » (23/12, lot 4).
 *
 * Le point z se glisse sur le quadrillage. Le cercle en pointillé porte tous
 * les points de même module ; l'arc mesure l'argument. Trois boutons font ce
 * que le calcul dit : multiplier par i fait tourner z d'un quart de tour.
 */
const ECHELLE = 7
const px = (x: number) => 160 + (x / ECHELLE) * 150
const py = (y: number) => 160 - (y / ECHELLE) * 150
// « + 0 » : `Math.round(-0.3)` rend un zéro négatif, qui s'écrirait « −0 ».
const borner = (v: number) => Math.max(-BORNE, Math.min(BORNE, v)) + 0
const GRADUATIONS = [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6]
/** Le vrai signe moins, et non le trait d'union du clavier. */
const signe = (n: number) => String(n).replace('-', '−')

export function LaboComplexes({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('complexes', jour, candidatsComplexes)
  const [etat, setEtat] = useState<EtatComplexe>(DEPART)
  useVerifier('complexes', defis, etat, c)
  const dessin = useRef<SVGSVGElement>(null)
  const fleche = useId()

  const glisser = (ev: PointerEvent<SVGCircleElement>) => {
    // Seulement pendant l'appui : la poignée a capturé le pointeur.
    if (!ev.currentTarget.hasPointerCapture(ev.pointerId) || !dessin.current) return
    const lieu = dansLeDessin(dessin.current, ev.clientX, ev.clientY)
    if (!lieu) return
    const a = borner(Math.round(((lieu.x - 160) / 150) * ECHELLE))
    const b = borner(Math.round(((160 - lieu.y) / 150) * ECHELLE))
    setEtat((e) => (e.a === a && e.b === b ? e : { a, b }))
  }
  const saisir = (ev: PointerEvent<SVGCircleElement>) => ev.currentTarget.setPointerCapture(ev.pointerId)

  const nul = etat.a === 0 && etat.b === 0
  const r = module(etat)
  const degres = argument(etat)
  const exact = huitiemes(etat) !== null
  const carre = carreDuModule(etat)
  const moduleEntier = Number.isInteger(r)
  // L'arc de l'argument : dans le sens direct si l'angle est positif.
  const rayon = Math.min(26, (r / ECHELLE) * 150 * 0.6)
  const theta = ((degres ?? 0) * Math.PI) / 180

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="complexes" defis={defis} c={c} />
        <svg
          ref={dessin}
          viewBox="0 0 320 320"
          role="img"
          aria-label={`Le plan complexe : le point z = ${ecrireZ(etat.a, etat.b)}, de module ${ecrireRacine(carre)}${nul ? '' : ` et d’argument ${ecrireArgument(etat)}`}.`}
        >
          <defs>
            <marker id={fleche} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--violette)" />
            </marker>
          </defs>
          {GRADUATIONS.map((k) => (
            <g key={k} stroke="var(--ligne)" strokeWidth="0.75">
              <path d={`M${px(k)} ${py(-6.5)}V${py(6.5)}`} />
              <path d={`M${px(-6.5)} ${py(k)}H${px(6.5)}`} />
            </g>
          ))}
          <path d={`M${px(-6.8)} 160H${px(6.8)}M160 ${py(-6.8)}V${py(6.8)}`} stroke="var(--crayon)" strokeWidth="1.5" />
          {nul ? null : (
            <>
              {/* Tous les points de même module que z. */}
              <circle cx="160" cy="160" r={(r / ECHELLE) * 150} fill="none" stroke="var(--crayon)" strokeWidth="1.5" strokeDasharray="4 5" />
              {/* Ce que z a de réel, et ce qu'il a d'imaginaire. */}
              {etat.a !== 0 && etat.b !== 0 ? (
                <path d={`M${px(etat.a)} 160V${py(etat.b)}H160`} fill="none" stroke="var(--crayon)" strokeWidth="1.5" strokeDasharray="2 4" />
              ) : null}
              {degres !== 0 ? (
                <path
                  d={`M${160 + rayon} 160A${rayon} ${rayon} 0 0 ${(degres ?? 0) > 0 ? 0 : 1} ${160 + rayon * Math.cos(theta)} ${160 - rayon * Math.sin(theta)}`}
                  fill="none"
                  stroke="var(--encre)"
                  strokeWidth="2"
                />
              ) : null}
              <path d={`M160 160L${px(etat.a)} ${py(etat.b)}`} stroke="var(--violette)" strokeWidth="3" markerEnd={`url(#${fleche})`} />
            </>
          )}
          {/* Les graduations, après le cercle et le vecteur : leur liseré masque le trait qui passe dessous. */}
          <g className="labo__legende">
            <text x={px(6.8)} y="150" textAnchor="end">Re</text>
            <text x="168" y={py(6.8) + 8}>Im</text>
            {[-4, -2, 2, 4].map((k) => (
              <g key={k}>
                <text x={px(k)} y="176" textAnchor="middle">{signe(k)}</text>
                <text x="152" y={py(k) + 4} textAnchor="end">{signe(k)}i</text>
              </g>
            ))}
          </g>
          {/* Le conjugué, en creux : le reflet de z dans l'axe des réels. */}
          {etat.b !== 0 ? (
            <g>
              <circle cx={px(etat.a)} cy={py(-etat.b)} r="6" fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2" />
              <text x={px(etat.a) + 10} y={py(-etat.b) + (etat.b > 0 ? 16 : -8)} className="labo__legende">z̄</text>
            </g>
          ) : null}
          <circle cx={px(etat.a)} cy={py(etat.b)} r="9" fill="var(--vert)" stroke="var(--encre)" strokeWidth="2" />
          <text x={px(etat.a) + 12} y={py(etat.b) + (etat.b >= 0 ? -10 : 20)} className="labo__legende labo__legende--point">z</text>
          {/* La poignée : plus large que le point, pour le doigt. */}
          <circle className="labo__poignee" aria-hidden="true" cx={px(etat.a)} cy={py(etat.b)} r="30" fill="transparent" onPointerDown={saisir} onPointerMove={glisser} />
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="z"
          valeur={ecrireZ(etat.a, etat.b)}
          detail={
            nul
              ? 'z est à l’origine : son module est nul, et il n’a pas d’argument.'
              : `Module |z| = ${ecrireRacine(carre)}${moduleEntier ? '' : ` ≈ ${nombre(r, 2)}`} · argument ${ecrireArgument(etat)}${exact ? ` (${signe(Math.round(degres ?? 0))}°)` : ''} · conjugué ${ecrireZ(etat.a, -etat.b)}`
          }
        />
        <div className="labo__crans">
          <Cran libelle="Partie réelle" valeur={etat.a} min={-BORNE} max={BORNE} onChange={(a) => setEtat({ ...etat, a })} />
          <Cran libelle="Partie imaginaire" valeur={etat.b} min={-BORNE} max={BORNE} onChange={(b) => setEtat({ ...etat, b })} />
        </div>
        {/* Le nom du groupe porte le verbe : trois boutons courts tiennent sur une rangée de téléphone. */}
        <div className="labo__reglage" role="group" aria-label="Transformer z">
          <span className="labo__libelle">Transformer z</span>
          <div className="labo__pastilles">
            <button type="button" className="labo__geste" onClick={() => setEtat(foisI(etat))}>
              × i
            </button>
            <button type="button" className="labo__geste" onClick={() => setEtat(conjugue(etat))}>
              Conjugué
            </button>
            <button type="button" className="labo__geste" onClick={() => setEtat(oppose(etat))}>
              Opposé
            </button>
          </div>
        </div>
        <p className="labo__formule">Multiplier par i fait tourner z d’un quart de tour autour de O, sans changer son module.</p>
        <PanneauDefis laboId="complexes" defis={defis} c={c} />
      </div>
    </div>
  )
}
