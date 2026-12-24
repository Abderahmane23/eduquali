import { useState } from 'react'

import { ouverture } from '../defis'
import {
  Choix,
  ConsigneDuDefi,
  Cran,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useVerifier,
  type Commun,
} from '../communs'
import {
  candidatsPh,
  concentration,
  DILUTIONS_MAX,
  ecrireConcentration,
  indicateurDe,
  INDICATEURS,
  nature,
  ouverturesPh,
  ph,
  REPERES,
  SOLUTIONS,
  teinte,
  type EtatPh,
} from './ph.regles'

/**
 * Le labo « Acide ou base : le pH » (23/12, lot 2).
 *
 * Un bécher, une solution, un indicateur : la teinte change avec le pH, et le
 * pH avec les dilutions. L'échelle porte des repères de la vie courante.
 *
 * La teinte ne dit jamais seule ce qu'est la solution : le mot est écrit à
 * côté, et le pH se lit en chiffres.
 */
const X0 = 30
const PAR_UNITE = 300 / 14
const xDe = (valeur: number) => X0 + valeur * PAR_UNITE

const NATURES = { acide: 'acide', neutre: 'neutre', basique: 'basique' } as const

export function LaboPh({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('ph', jour, candidatsPh)
  const [etat, setEtat] = useState<EtatPh>(() => ouverture(defis, ouverturesPh()))
  useVerifier('ph', defis, etat, c)

  const valeur = ph(etat)
  const t = teinte(etat)
  const indicateur = indicateurDe(etat)
  const solution = SOLUTIONS.find((s) => s.id === etat.solution)!
  const conc = concentration(etat)
  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="ph" defis={defis} c={c} />
        <svg
          viewBox="0 0 360 240"
          role="img"
          aria-label={`Un bécher : ${solution.nom.toLowerCase()}, pH ${valeur}, ${NATURES[nature(etat)]}. Avec ${indicateur.nom.toLowerCase()}, la solution est ${t.mot}.`}
        >
          {/* Le bécher, et sa solution teintée par l'indicateur. */}
          <path d="M112 34V150a14 14 0 0 0 14 14H234a14 14 0 0 0 14-14V34" fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2.5" strokeLinejoin="round" />
          {/* Un contour (24/12) : une solution jaune pâle ou incolore ne se détachait pas du verre. */}
          <path d="M114 70V150a12 12 0 0 0 12 12H234a12 12 0 0 0 12-12V70Z" fill={t.couleur} opacity="0.9" stroke="var(--ligne)" strokeWidth="1.5" />
          <path d="M104 34h16M240 34h16" stroke="var(--encre)" strokeWidth="2.5" strokeLinecap="round" />
          {[90, 110, 130].map((y) => (
            <path key={y} d={`M114 ${y}h10`} stroke="var(--encre)" strokeWidth="1.5" opacity="0.5" />
          ))}
          {/* Le pH-mètre : le chiffre, à côté de la teinte. */}
          <rect x="262" y="60" width="78" height="52" rx="10" fill="var(--encre)" />
          <text x="301" y="80" textAnchor="middle" className="labo__afficheur-titre">pH</text>
          <text x="301" y="104" textAnchor="middle" className="labo__afficheur">{valeur}</text>
          <path d="M262 86H250V120" fill="none" stroke="var(--encre)" strokeWidth="2.5" />
          <text x="20" y="96" className="labo__legende labo__legende--point">{solution.formule}</text>

          {/* L'échelle de pH : acide à gauche, basique à droite, 7 au milieu.
              Au-dessus, l'aiguille ; en dessous, les nombres et deux repères. */}
          <rect x={xDe(0)} y="192" width={PAR_UNITE * 7} height="10" fill="var(--rouge-pale)" />
          <rect x={xDe(7)} y="192" width={PAR_UNITE * 7} height="10" fill="var(--violette-pale)" />
          {/* Les deux bandes sont pâles : c'est leur contour qui dessine l'échelle. */}
          <rect x={xDe(0)} y="192" width={PAR_UNITE * 14} height="10" fill="none" stroke="var(--ligne)" strokeWidth="1.5" />
          <path d={`M${xDe(7)} 188V206`} stroke="var(--encre)" strokeWidth="2" />
          {[0, 7, 14].map((k) => (
            <text key={k} x={xDe(k)} y="220" textAnchor="middle" className="labo__legende">{k}</text>
          ))}
          {REPERES.map((r) => (
            <g key={r.nom}>
              <path d={`M${xDe(r.ph)} 192v10`} stroke="var(--crayon)" strokeWidth="1.5" />
              <text x={xDe(r.ph)} y="220" textAnchor="middle" className="labo__repere">{r.nom}</text>
            </g>
          ))}
          <text x={xDe(3.5)} y="236" textAnchor="middle" className="labo__legende">acide</text>
          <text x={xDe(10.5)} y="236" textAnchor="middle" className="labo__legende">basique</text>
          {/* L'aiguille glisse d'un pH à l'autre : elle se déplace, son dessin ne change pas. */}
          <path className="labo__aiguille" d="M0 190l-7 -11h14z" fill="var(--encre)" style={{ transform: `translateX(${xDe(valeur)}px)` }} />
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          doublon
          titre="pH de la solution"
          valeur={`${valeur} · ${NATURES[nature(etat)]}`}
          detail={
            etat.solution === 'eau'
              ? `Avec ${indicateur.nom.toLowerCase()}, la solution est ${t.mot}. Diluer de l’eau pure ne change rien : son pH reste 7.`
              : `Avec ${indicateur.nom.toLowerCase()}, la solution est ${t.mot}. Concentration : ${ecrireConcentration(conc ?? 0.1)}.`
          }
        />
        <Choix
          libelle="Solution"
          valeurs={SOLUTIONS.map((s) => s.id)}
          valeur={etat.solution}
          ecrire={(id) => SOLUTIONS.find((s) => s.id === id)!.nom}
          onChange={(solution) => setEtat({ ...etat, solution, dilutions: 0 })}
        />
        <Cran
          libelle="Dilutions par dix"
          valeur={etat.dilutions}
          min={0}
          max={DILUTIONS_MAX}
          onChange={(dilutions) => setEtat({ ...etat, dilutions })}
        />
        <Choix
          libelle="Indicateur"
          valeurs={INDICATEURS.map((i) => i.id)}
          valeur={etat.indicateur}
          ecrire={(id) => INDICATEURS.find((i) => i.id === id)!.nom}
          onChange={(indicateur) => setEtat({ ...etat, indicateur })}
        />
        <p className="labo__formule">Dix fois plus dilué : une unité de pH vers 7.</p>
        <PanneauDefis laboId="ph" defis={defis} c={c} />
      </div>
    </div>
  )
}
