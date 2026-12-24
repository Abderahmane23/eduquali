import { useState } from 'react'

import {
  Choix,
  ConsigneDuDefi,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useVerifier,
  type Commun,
} from '../communs'
import {
  candidatsGenetique,
  caractere,
  CARACTERES,
  DEPART,
  echiquier,
  ecrireDescendance,
  ecrireGenotype,
  ecrireGenotypes,
  gametes,
  GENOTYPES,
  lecon,
  type EtatCroisement,
  type Genotype,
  type IdDeCaractere,
} from './genetique.regles'

/**
 * Le labo « Les croisements » (23/12, lot 4).
 *
 * L'échiquier de croisement : les gamètes du parent 1 en colonnes, ceux du
 * parent 2 en lignes, et dans chaque case le descendant qui en naît. La
 * couleur d'une case n'est jamais seule : son génotype et son phénotype
 * sont écrits dessous.
 */
const GAUCHE = 96
const HAUT = 50
const LARGE = 116
const HAUTE = 84
const COLONNES = [0, 1] as const

/** Aucune pastille n'est enfoncée tant que le parent n'est pas choisi. */
const choisi = (g: Genotype | null) => g ?? ('' as Genotype)

export function LaboGenetique({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('genetique', jour, candidatsGenetique)
  const [etat, setEtat] = useState<EtatCroisement>(DEPART)
  useVerifier('genetique', defis, etat, c)

  const k = caractere(etat.caractere)
  const cases = echiquier(etat)
  const descendance = ecrireDescendance(etat)
  const lettres = (g: Genotype | null) => (g ? gametes(g).map((haut) => k.alleles[haut ? 0 : 1]) : ['?', '?'])
  const enColonnes = lettres(etat.p1)
  const enLignes = lettres(etat.p2)

  const gamete = (x: number, y: number, lettre: string) => (
    <g>
      <circle cx={x} cy={y} r="15" fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2" strokeDasharray={lettre === '?' ? '4 4' : undefined} />
      <text x={x} y={y + 5} textAnchor="middle" className="labo__legende labo__legende--point">{lettre}</text>
    </g>
  )

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="genetique" defis={defis} c={c} />
        <svg
          viewBox="0 0 360 226"
          role="img"
          aria-label={`Échiquier de croisement, ${k.nom}. Parent 1 : ${etat.p1 ? ecrireGenotype(k, etat.p1) : 'à choisir'}. Parent 2 : ${etat.p2 ? ecrireGenotype(k, etat.p2) : 'à choisir'}.${descendance ? ` Descendance : ${descendance}.` : ''}`}
        >
          <g className="labo__repere">
            <text x={GAUCHE - 6} y="24" textAnchor="end">Parent 1 →</text>
            <text x="30" y="42">Parent 2 ↓</text>
          </g>
          {/* Le quadrillage : deux colonnes, deux lignes. */}
          <rect x={GAUCHE} y={HAUT} width={LARGE * 2} height={HAUTE * 2} rx="10" fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2" />
          <path d={`M${GAUCHE + LARGE} ${HAUT}V${HAUT + HAUTE * 2}M${GAUCHE} ${HAUT + HAUTE}H${GAUCHE + LARGE * 2}`} stroke="var(--ligne)" strokeWidth="1.5" />
          {COLONNES.map((i) => (
            <g key={`c${i}`}>{gamete(GAUCHE + LARGE * (i + 0.5), 28, enColonnes[i]!)}</g>
          ))}
          {COLONNES.map((j) => (
            <g key={`l${j}`}>{gamete(60, HAUT + HAUTE * (j + 0.5), enLignes[j]!)}</g>
          ))}
          {COLONNES.flatMap((j) =>
            COLONNES.map((i) => {
              const g = cases?.[j * 2 + i]
              const x = GAUCHE + LARGE * (i + 0.5)
              const y = HAUT + HAUTE * j
              return (
                <g key={`${j}${i}`}>
                  {g ? (
                    <>
                      <circle cx={x} cy={y + 28} r="17" fill={k.phenotypes[g].couleur} stroke="var(--encre)" strokeWidth="2" />
                      <text x={x} y={y + 63} textAnchor="middle" className="labo__legende labo__legende--point">{ecrireGenotype(k, g)}</text>
                      <text x={x} y={y + 77} textAnchor="middle" className="labo__repere">{k.phenotypes[g].un}</text>
                    </>
                  ) : (
                    <circle cx={x} cy={y + 42} r="17" fill="none" stroke="var(--ligne)" strokeWidth="2" strokeDasharray="4 4" />
                  )}
                </g>
              )
            }),
          )}
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Descendance"
          valeur={descendance ?? '—'}
          detail={
            descendance
              ? `Génotypes : ${ecrireGenotypes(etat)}. ${lecon(etat)}`
              : 'Choisissez les deux parents : l’échiquier se remplit.'
          }
        />
        <Choix
          libelle="Caractère"
          valeurs={CARACTERES.map((x) => x.id)}
          valeur={etat.caractere}
          ecrire={(id: IdDeCaractere) => caractere(id).nom}
          // Un autre caractère, d'autres parents : le croisement repart de zéro.
          onChange={(id) => setEtat({ caractere: id, p1: null, p2: null })}
        />
        <Choix
          libelle="Parent 1"
          valeurs={GENOTYPES}
          valeur={choisi(etat.p1)}
          ecrire={(g: Genotype) => ecrireGenotype(k, g)}
          onChange={(p1) => setEtat({ ...etat, p1 })}
        />
        <Choix
          libelle="Parent 2"
          valeurs={GENOTYPES}
          valeur={choisi(etat.p2)}
          ecrire={(g: Genotype) => ecrireGenotype(k, g)}
          onChange={(p2) => setEtat({ ...etat, p2 })}
        />
        <p className="labo__formule">{k.legende}</p>
        <PanneauDefis laboId="genetique" defis={defis} c={c} />
      </div>
    </div>
  )
}
