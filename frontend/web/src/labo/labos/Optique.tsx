import { useId, useState } from 'react'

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
  candidatsOptique,
  DISTANCE_MAX,
  DISTANCE_MIN,
  ecrireDistance,
  expliquerOptique,
  FOCALES,
  image,
  OUVERTURES,
  PAS,
  REGLAGES_OPTIQUE,
  taille,
  type EtatOptique,
} from './optique.regles'

/**
 * Le labo « La lentille convergente » (23/12, lot 2).
 *
 * L'objet glisse sur l'axe ; deux rayons partis de sa pointe se croisent où
 * l'image se forme. Devant le foyer, ils divergent : leurs prolongements,
 * en pointillé, montrent l'image virtuelle de la loupe.
 *
 * L'axe est à l'échelle (2,5 px par centimètre). Les hauteurs sont grossies,
 * comme sur un schéma de cours : un objet de 2 cm ne se verrait pas.
 */
const CENTRE = 180
const AXE = 110
const PAR_CM = 2.5
const HAUTEUR = 28
const x = (cm: number) => CENTRE + cm * PAR_CM

export function LaboOptique({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('optique', jour, candidatsOptique)
  const [etat, setEtat] = useState<EtatOptique>(() => ouverture(defis, OUVERTURES))
  useVerifier('optique', defis, etat, c)
  const cadre = useId()

  const i = image(etat)
  // Le dessin glisse vers les nouveaux réglages (lot 3.8) ; les phrases lisent l'état exact.
  const vu = useEtatDoux(etat)
  const iVu = image(vu)
  const xo = x(-vu.d)
  const yo = AXE - HAUTEUR
  // Après la lentille : le rayon parallèle à l'axe passe par le foyer image,
  // celui qui vise le centre continue tout droit.
  const penteFoyer = HAUTEUR / (vu.f * PAR_CM)
  const penteCentre = HAUTEUR / (vu.d * PAR_CM)
  const bord = 360
  const pointe =
    iVu.genre === 'reelle'
      ? { x: x(iVu.distance), y: AXE + Math.abs(iVu.grandissement) * HAUTEUR }
      : iVu.genre === 'virtuelle'
        ? { x: x(-iVu.distance), y: AXE - iVu.grandissement * HAUTEUR }
        : null
  const rayons = [`M${xo} ${yo}H${CENTRE}L${bord} ${yo + penteFoyer * (bord - CENTRE)}`, `M${xo} ${yo}L${bord} ${yo + penteCentre * (bord - xo)}`]

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="optique" defis={defis} c={c} />
        <svg
          viewBox="0 0 360 220"
          role="img"
          aria-label={`Une lentille convergente de ${etat.f} cm de focale, un objet à ${nombre(etat.d, 1)} cm. ${
            i.genre === 'infini'
              ? 'L’image est à l’infini.'
              : `L’image est ${i.genre === 'reelle' ? 'réelle' : 'virtuelle'}, à ${nombre(i.distance, 1)} cm de la lentille.`
          }`}
        >
          <defs>
            <clipPath id={cadre}>
              <rect x="4" y="6" width="352" height="208" />
            </clipPath>
          </defs>
          <path d={`M4 ${AXE}H356`} stroke="var(--crayon)" strokeWidth="1.5" />
          {/* Les mesures sur l'axe (28/12) : un trait tous les 5 cm, un nombre
              tous les 20 cm ; la lentille est le zéro. */}
          <g aria-hidden="true">
            {Array.from({ length: 29 }, (_, k) => (k - 14) * 5).map((cm) => (
              <path key={`t${cm}`} d={`M${x(cm)} ${AXE - (cm % 20 === 0 ? 5 : 3)}V${AXE + (cm % 20 === 0 ? 5 : 3)}`} stroke="var(--crayon)" strokeWidth="1" />
            ))}
            {[-60, -40, -20, 20, 40, 60].map((cm) => (
              <text key={`n${cm}`} x={x(cm)} y={AXE + 34} textAnchor="middle" className="labo__legende labo__legende--nue">
                {cm < 0 ? `−${-cm}` : cm === 60 ? '60 cm' : cm}
              </text>
            ))}
          </g>
          {/* La lentille : un trait fin, deux pointes vers l'extérieur. */}
          <path d={`M${CENTRE} 14V206M${CENTRE - 7} 24L${CENTRE} 14L${CENTRE + 7} 24M${CENTRE - 7} 196L${CENTRE} 206L${CENTRE + 7} 196`} fill="none" stroke="var(--encre)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <g clipPath={`url(#${cadre})`} fill="none" strokeLinecap="round">
            {/* Les deux rayons, de la pointe de l'objet jusqu'au bord. */}
            {rayons.map((d, k) => (
              <path key={`r${k}`} d={d} stroke="var(--violette)" strokeWidth="2" />
            ))}
            {/* La lumière avance le long des rayons, de l'objet vers l'image (lot 3.8). */}
            {rayons.map((d, k) => (
              <path key={`l${k}`} className="labo__courant labo__lumiere" d={d} stroke="var(--surligneur)" strokeWidth="2.5" strokeDasharray="3 11" />
            ))}
            {/* La loupe : les prolongements, en pointillé, se croisent derrière l'objet. */}
            {iVu.genre === 'virtuelle' && pointe ? (
              <path d={`M${CENTRE} ${yo}L${pointe.x} ${pointe.y}M${xo} ${yo}L${pointe.x} ${pointe.y}`} stroke="var(--violette)" strokeWidth="1.5" strokeDasharray="4 5" />
            ) : null}
            {/* L'image : pleine si elle est réelle, en pointillé si elle est virtuelle. */}
            {pointe ? (
              <path
                d={`M${pointe.x} ${AXE}V${pointe.y}m-6 ${pointe.y > AXE ? -9 : 9}l6 ${pointe.y > AXE ? 9 : -9}l6 ${pointe.y > AXE ? -9 : 9}`}
                stroke="var(--vert)"
                strokeWidth="3.5"
                strokeLinejoin="round"
                strokeDasharray={iVu.genre === 'virtuelle' ? '5 5' : undefined}
              />
            ) : null}
          </g>
          {/* L'objet : une flèche droite, posée sur l'axe. */}
          <path d={`M${xo} ${AXE}V${yo}m-6 9l6 -9l6 9`} fill="none" stroke="var(--encre)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Les deux foyers, en dernier (24/12) : un rayon ou la flèche de l'image passait sur « F′ ». */}
          {[
            [-vu.f, 'F'],
            [vu.f, 'F′'],
          ].map(([cm, nom]) => (
            <g key={nom as string}>
              <circle cx={x(cm as number)} cy={AXE} r="3.5" fill="var(--encre)" />
              <text x={x(cm as number)} y={AXE + 18} textAnchor="middle" className="labo__legende">{nom}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Distance de l’image"
          lettre="d′"
          valeur={i.genre === 'infini' ? 'à l’infini' : `à ${ecrireDistance(i.distance)}`}
          detail={
            i.genre === 'infini'
              ? 'L’objet est au foyer : les rayons sortent parallèles, ils ne se croisent plus.'
              : i.genre === 'reelle'
                ? `Image réelle, renversée, ${taille(i.grandissement)}. Elle se forme sur un écran${i.distance > 60 ? ', au-delà du dessin' : ''}.`
                : `Image virtuelle, droite, ${taille(i.grandissement)}. On la voit à travers la lentille, comme avec une loupe.`
          }
        />
        <Choix
          {...REGLAGES_OPTIQUE.f}
          autre={{ min: 2, max: 30, unite: 'cm' }}
          valeurs={FOCALES}
          valeur={etat.f as (typeof FOCALES)[number]}
          ecrire={(v) => `${v} cm`}
          onChange={(f) => setEtat({ ...etat, f })}
        />
        <Curseur
          {...REGLAGES_OPTIQUE.d}
          valeur={etat.d}
          min={DISTANCE_MIN}
          max={DISTANCE_MAX}
          pas={PAS}
          unite="cm"
          ecrire={(v) => `${nombre(v, 1)} cm`}
          onChange={(d) => setEtat({ ...etat, d })}
        />
        <Valeurs {...expliquerOptique(etat)} />
        <PanneauDefis laboId="optique" defis={defis} c={c} />
      </div>
    </div>
  )
}
