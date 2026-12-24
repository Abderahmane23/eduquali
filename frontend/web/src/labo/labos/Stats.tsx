import { useState } from 'react'

import { nombre } from '../calculs'
import {
  ConsigneDuDefi,
  Cran,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useVerifier,
  type Commun,
} from '../communs'
import {
  calcul,
  candidatsStats,
  DEPART,
  EFFECTIF_MAX,
  etendue,
  mediane,
  mode,
  moyenne,
  NOTES,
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
  const frequent = mode(etat)
  const ecart = etendue(etat)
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
                <rect key={k} x={colonne(i) - 20} y={SOL - (k + 1) * HAUT + 1} width="40" height={HAUT - 3} rx="4" fill="var(--violette-pale)" stroke="var(--violette)" strokeWidth="1.5" />
              ))}
              <text x={colonne(i)} y={SOL + 31} textAnchor="middle" className="labo__legende labo__legende--point">{note}</text>
            </g>
          ))}
          {/* La médiane : la note du milieu, en pointillé. */}
          {med !== null ? (
            <g>
              <path d={`M${surLAxe(med)} 20V${SOL}`} stroke="var(--vert)" strokeWidth="2.5" strokeDasharray="5 5" strokeLinecap="round" />
              <text x={dans(surLAxe(med))} y="13" textAnchor="middle" className="labo__legende labo__legende--point">médiane {nombre(med, 1)}</text>
            </g>
          ) : null}
          {/* La moyenne : le point d'équilibre de la classe, un pied sous l'axe.
              Sans trait dans les colonnes : il cacherait la médiane quand les
              deux se rejoignent. Son nom est en bas, celui de la médiane en haut. */}
          {m !== null ? (
            <g>
              <path d={`M${surLAxe(m)} ${SOL + 2}l-8 13h16Z`} fill="var(--encre)" />
              <text x={dans(surLAxe(m))} y={SOL + 48} textAnchor="middle" className="labo__legende labo__legende--point">moyenne {nombre(m, 2)}</text>
            </g>
          ) : null}
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          doublon
          titre="Moyenne de la classe"
          valeur={m === null ? '—' : nombre(m, 2)}
          detail={
            m === null || med === null || ecart === null
              ? 'Ajoutez des élèves : une classe vide n’a pas de moyenne.'
              : `${n} élève${n > 1 ? 's' : ''} · médiane ${nombre(med, 1)} · ${frequent === null ? 'plusieurs modes : des notes sont à égalité' : `mode ${frequent}`} · étendue ${ecart}`
          }
        />
        <div className="labo__crans">
          {NOTES.map((note, i) => (
            <Cran key={note} libelle={`Élèves à ${note}`} valeur={etat.effectifs[i] ?? 0} min={0} max={EFFECTIF_MAX} onChange={(v) => regler(i, v)} />
          ))}
        </div>
        <p className="labo__formule">{calcul(etat) ?? 'Moyenne = somme des notes ÷ nombre d’élèves'}</p>
        <PanneauDefis laboId="stats" defis={defis} c={c} />
      </div>
    </div>
  )
}
