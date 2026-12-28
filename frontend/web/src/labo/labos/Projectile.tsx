import { useEffect, useRef, useState } from 'react'

import { vibrer } from '../../components/Reussite'
import { nombre } from '../calculs'
import {
  Choix,
  ConsigneDuDefi,
  Curseur,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useVerifier,
  Valeurs,
  type Commun,
} from '../communs'
import {
  candidatsProjectile,
  DUREE_DE_LA_POUSSEE,
  dureeDuVol,
  expliquerProjectile,
  fleche,
  FORCES,
  forceDeLaVitesse,
  MASSE_DU_PROJECTILE,
  portee,
  position,
  REGLAGES_PROJECTILE,
  SENS_DE_LA_PORTEE,
  vitesseDeLaForce,
  type EtatProjectile,
} from './projectile.regles'
import { TirImmersif } from '../tir3d/TirImmersif'

/**
 * Le labo « Projectile » (23/12, lot 1).
 *
 * On règle l'angle et la vitesse, puis on tire : la trajectoire se trace, et
 * le projectile retombe où le calcul le dit. Un défi ne se réussit qu'une
 * fois le projectile retombé, comme la bille de la chute libre.
 *
 * Les deux axes ont la même échelle (3,2 px par mètre) : l'angle dessiné est
 * l'angle réglé.
 */
const PAR_METRE = 3.2
const SOL = 170
const DEPART = 20
const sx = (metres: number) => DEPART + metres * PAR_METRE
const sy = (metres: number) => SOL - metres * PAR_METRE
/** Le vol passe une fois et demie plus vite qu'en vrai : six secondes, c'est long. */
const ACCELERE = 1.5

export function LaboProjectile({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('projectile', jour, candidatsProjectile)
  const [etat, setEtat] = useState<EtatProjectile>({ angle: 30, vitesse: 20, arrivee: false })
  const [t, setT] = useState(0)
  const [enVol, setEnVol] = useState(false)
  const anim = useRef(0)
  useVerifier('projectile', defis, etat, c)
  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  const total = dureeDuVol(etat)
  const r = portee(etat)

  const regler = (suite: Partial<EtatProjectile>) => {
    cancelAnimationFrame(anim.current)
    setEnVol(false)
    setT(0)
    setEtat({ ...etat, ...suite, arrivee: false })
  }

  const tirer = () => {
    if (enVol) return
    cancelAnimationFrame(anim.current)
    setEtat({ ...etat, arrivee: false })
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setT(total)
      setEtat({ ...etat, arrivee: true })
      return
    }
    setEnVol(true)
    const debut = performance.now()
    const pas = (maintenant: number) => {
      const ecoule = ((maintenant - debut) / 1000) * ACCELERE
      if (ecoule >= total) {
        setT(total)
        setEnVol(false)
        setEtat((e) => ({ ...e, arrivee: true }))
        vibrer(40)
        return
      }
      setT(ecoule)
      anim.current = requestAnimationFrame(pas)
    }
    anim.current = requestAnimationFrame(pas)
  }

  // La trace : ce que le projectile a déjà parcouru.
  const trace: string[] = []
  const vu = enVol || etat.arrivee ? t : 0
  for (let k = 0; k <= 40; k++) {
    const point = position(etat, (vu * k) / 40)
    trace.push(`${k ? 'L' : 'M'}${sx(point.x).toFixed(1)} ${sy(point.y).toFixed(1)}`)
  }
  const ici = position(etat, vu)
  const radians = (etat.angle * Math.PI) / 180
  const description = `Un tir à ${etat.angle}° et ${etat.vitesse} m/s. ${etat.arrivee ? `Le projectile est retombé à ${nombre(r, 1)} m.` : 'Le projectile n’est pas encore tiré.'}`
  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="projectile" defis={defis} c={c} />
        {/* Le stade en 3D (lot 3.8) ; sans WebGL, le dessin à plat d'avant. */}
        <TirImmersif
          angle={etat.angle}
          vitesse={etat.vitesse}
          t={vu}
          enVol={enVol}
          arrivee={etat.arrivee}
          portee={r}
          fleche={fleche(etat)}
          description={description}
          repli={
            <svg viewBox="0 0 360 200" role="img" aria-label={description}>
              <rect x="0" y={SOL} width="360" height="30" fill="var(--violette-pale)" />
              <path d={`M0 ${SOL}H360`} stroke="var(--ligne)" strokeWidth="2" />
              {[0, 20, 40, 60, 80, 100].map((m) => (
                <g key={m}>
                  <path d={`M${sx(m)} ${SOL}v6`} stroke="var(--crayon)" strokeWidth="2" />
                  <text x={sx(m)} y={SOL + 20} textAnchor="middle" className="labo__legende labo__legende--nue">{m} m</text>
                </g>
              ))}
              {[20, 40].map((m) => (
                <g key={`h${m}`}>
                  <path d={`M${DEPART} ${sy(m)}H352`} stroke="var(--filet)" strokeWidth="1" strokeDasharray="3 5" />
                  <text x={DEPART - 3} y={sy(m) + 4} textAnchor="end" className="labo__legende">{m}</text>
                </g>
              ))}
              {/* Le lanceur : il montre l'angle réglé. */}
              <path
                d={`M${DEPART} ${SOL}l${(26 * Math.cos(radians)).toFixed(1)} ${(-26 * Math.sin(radians)).toFixed(1)}`}
                stroke="var(--encre)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path d={trace.join('')} fill="none" stroke="var(--violette)" strokeWidth="3" strokeDasharray="2 6" strokeLinecap="round" />
              {etat.arrivee ? (
                <g>
                  <path d={`M${sx(r)} ${SOL}v-22`} stroke="var(--vert)" strokeWidth="2.5" />
                  {/* À côté du point de chute, sous l'arc : au-dessus, la mesure
                      chevauchait la trajectoire. À droite tant qu'il y a la place. */}
                  <text
                    x={r < 80 ? sx(r) + 12 : sx(r) - 12}
                    y={SOL - 8}
                    textAnchor={r < 80 ? 'start' : 'end'}
                    className="labo__legende labo__legende--point"
                  >
                    {nombre(r, 1)} m
                  </text>
                </g>
              ) : null}
              <circle cx={sx(ici.x)} cy={sy(ici.y) - 6} r="6" fill="var(--surligneur)" stroke="var(--encre)" strokeWidth="2" />
            </svg>
          }
        />
      </div>
      <div className="labo__panneau">
        <Lecture
          doublon
          muet={enVol}
          titre="Portée"
          lettre="R"
          valeur={etat.arrivee ? `${nombre(r, 1)} m` : enVol ? `${nombre(ici.x, 1)} m` : '—'}
          detail={SENS_DE_LA_PORTEE}
        />
        {/* L'action d'abord (lot 3.7) : sous le chiffre, sans défiler. */}
        <button type="button" className="btn btn--primary labo__action" onClick={tirer} aria-disabled={enVol}>
          {enVol ? 'Le projectile vole…' : 'Tirer le projectile'}
        </button>
        <Curseur {...REGLAGES_PROJECTILE.angle} valeur={etat.angle} min={15} max={75} pas={5} unite="°" ecrire={(v) => `${nombre(v, 1)}°`} onChange={(angle) => regler({ angle })} />
        <Choix
          {...REGLAGES_PROJECTILE.force}
          // Au-delà de 160 N (32 m/s), la portée sortirait du dessin (100 m).
          autre={{ min: 5, max: 160, unite: 'N' }}
          valeurs={FORCES}
          valeur={forceDeLaVitesse(etat.vitesse)}
          ecrire={(f) => `${nombre(f, 0)} N`}
          onChange={(force) => regler({ vitesse: vitesseDeLaForce(force) })}
        />
        <Lecture
          titre="Vitesse au départ"
          lettre="v"
          valeur={`${nombre(etat.vitesse, 1)} m/s`}
          detail={`Force × durée de la poussée ÷ masse : ${nombre(forceDeLaVitesse(etat.vitesse), 0)} N × ${nombre(DUREE_DE_LA_POUSSEE, 1)} s ÷ ${nombre(MASSE_DU_PROJECTILE, 1)} kg.`}
        />
        <Valeurs {...expliquerProjectile(etat)} />
        <PanneauDefis laboId="projectile" defis={defis} c={c} />
      </div>
    </div>
  )
}
