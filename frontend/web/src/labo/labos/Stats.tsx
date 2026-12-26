import { useMemo, useState } from 'react'

import { nombre } from '../calculs'
import {
  ConsigneDuDefi,
  Cran,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useEtatDoux,
  useVerifier,
  Valeurs,
  type Commun,
} from '../communs'
import {
  candidatsStats,
  DEPART,
  EFFECTIF_MAX,
  expliquerStats,
  mediane,
  moyenne,
  NOTES,
  SENS_DE_LA_MOYENNE,
  total,
  type EtatStats,
} from './stats.regles'

/**
 * Le labo « Les notes de la classe » (23/12, lot 3).
 *
 * Cinq notes, et un carré par élève : on ajoute ou on retire un élève, et la
 * moyenne et la médiane se déplacent sous les yeux. L'une suit chaque note,
 * l'autre seulement le milieu de la classe : c'est ce que le labo fait voir.
 */
const SOL = 166
const HAUT = 22
const colonne = (i: number) => 60 + i * 60
/** L'abscisse d'une note sur l'axe : 30 px par point, 8 sous la première colonne. */
const surLAxe = (note: number) => 60 + (note - NOTES[0]) * 30
const dans = (x: number) => Math.max(46, Math.min(314, x))

export function LaboStats({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('stats', jour, candidatsStats)
  const [etat, setEtat] = useState<EtatStats>(DEPART)
  useVerifier('stats', defis, etat, c)

  const n = total(etat)
  const m = moyenne(etat)
  const med = mediane(etat)
  // La moyenne et la médiane glissent d'une valeur à l'autre (lot 3.8) ; les carrés, eux, tombent en place.
  const reperes = useMemo(() => ({ m: m ?? 0, med: med ?? 0 }), [m, med])
  const glisse = useEtatDoux(reperes)
  const regler = (i: number, valeur: number) => setEtat({ effectifs: etat.effectifs.map((v, k) => (k === i ? valeur : v)) })

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="stats" defis={defis} c={c} />
        <svg
          viewBox="0 0 360 220"
          role="img"
          aria-label={
            m === null || med === null
              ? 'Une classe vide : aucune note.'
              : `Les notes de ${n} élèves : ${NOTES.map((note, i) => `${etat.effectifs[i]} à ${note}`).join(', ')}. Moyenne ${nombre(m, 2)}, médiane ${nombre(med, 1)}.`
          }
        >
          <path d={`M24 ${SOL}H336`} stroke="var(--crayon)" strokeWidth="1.5" />
          {NOTES.map((note, i) => (
            <g key={note}>
              {/* Un carré par élève. */}
              {Array.from({ length: etat.effectifs[i] ?? 0 }, (_, k) => (
                <rect key={k} className="labo__carre" x={colonne(i) - 20} y={SOL - (k + 1) * HAUT + 1} width="40" height={HAUT - 3} rx="4" fill="var(--violette-pale)" stroke="var(--violette)" strokeWidth="1.5" />
              ))}
              <text x={colonne(i)} y={SOL + 31} textAnchor="middle" className="labo__legende labo__legende--point">{note}</text>
            </g>
          ))}
          {/* La médiane : la note du milieu, en pointillé. */}
          {med !== null ? (
            <g>
              <path d={`M${surLAxe(glisse.med)} 20V${SOL}`} stroke="var(--vert)" strokeWidth="2.5" strokeDasharray="5 5" strokeLinecap="round" />
              <text x={dans(surLAxe(glisse.med))} y="13" textAnchor="middle" className="labo__legende labo__legende--point">médiane {nombre(med, 1)}</text>
            </g>
          ) : null}
          {/* La moyenne : le point d'équilibre de la classe, un pied sous l'axe.
              Sans trait dans les colonnes : il cacherait la médiane quand les
              deux se rejoignent. Son nom est en bas, celui de la médiane en haut. */}
          {m !== null ? (
            <g>
              <path d={`M${surLAxe(glisse.m)} ${SOL + 2}l-8 13h16Z`} fill="var(--encre)" />
              <text x={dans(surLAxe(glisse.m))} y={SOL + 48} textAnchor="middle" className="labo__legende labo__legende--point">moyenne {nombre(m, 2)}</text>
            </g>
          ) : null}
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          doublon
          titre="Moyenne de la classe"
          valeur={m === null ? '—' : nombre(m, 2)}
          detail={m === null ? 'Ajoutez des élèves : une classe vide n’a pas de moyenne.' : SENS_DE_LA_MOYENNE}
        />
        <div className="labo__crans">
          {NOTES.map((note, i) => (
            <Cran key={note} libelle={`Élèves à ${note}`} valeur={etat.effectifs[i] ?? 0} min={0} max={EFFECTIF_MAX} onChange={(v) => regler(i, v)} />
          ))}
        </div>
        <Valeurs {...expliquerStats(etat)} />
        <PanneauDefis laboId="stats" defis={defis} c={c} />
      </div>
    </div>
  )
}
