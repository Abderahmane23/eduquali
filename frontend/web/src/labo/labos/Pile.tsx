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
  borneNegative,
  candidatsPile,
  demiEquations,
  metal,
  METAUX,
  tension,
  volts,
  type EtatPile,
  type IdDeMetal,
} from './pile.regles'

/**
 * Le labo « La pile électrochimique » (23/12, lot 2).
 *
 * Deux béchers, deux lames, un pont salin et un voltmètre. On change un
 * métal : la tension change, et le sens des électrons dans le fil avec elle.
 */
const FIL = 'M100 84V40H260V84'

export function LaboPile({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('pile', jour, candidatsPile)
  const [etat, setEtat] = useState<EtatPile>({ gauche: 'zn', droite: 'cu', pont: true })
  useVerifier('pile', defis, etat, c)

  const u = tension(etat)
  const moins = borneNegative(etat)
  const equations = demiEquations(etat)
  const g = metal(etat.gauche)
  const d = metal(etat.droite)
  const negatif = moins ? metal(moins === 'gauche' ? etat.gauche : etat.droite) : null

  const lame = (x: number, m: typeof g, signe: string | null) => (
    <g>
      <rect x={x - 9} y="84" width="18" height="96" rx="3" fill={m.couleur} stroke="var(--encre)" strokeWidth="2" />
      {/* À côté de la lame, vers l'extérieur : au-dessus, le symbole passait sur le fil. */}
      <text x={x + (x < 180 ? -16 : 16)} y="102" textAnchor={x < 180 ? 'end' : 'start'} className="labo__legende labo__legende--point">{m.symbole}</text>
      {signe ? (
        <text x={x + (x < 180 ? -24 : 24)} y="70" textAnchor="middle" className="labo__borne">{signe}</text>
      ) : null}
    </g>
  )
  const becher = (x: number, ion: string) => (
    <g>
      <path d={`M${x - 44} 108V196a10 10 0 0 0 10 10h68a10 10 0 0 0 10-10V108`} fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2.5" strokeLinejoin="round" />
      <path d={`M${x - 42} 132V196a8 8 0 0 0 8 8h68a8 8 0 0 0 8-8V132Z`} fill="var(--violette-pale)" />
      <text x={x + 24} y="196" textAnchor="middle" className="labo__legende">{ion}</text>
    </g>
  )
  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="pile" defis={defis} c={c} />
        <svg
          viewBox="0 0 360 220"
          role="img"
          aria-label={`Une pile : une lame de ${g.nom.toLowerCase()} à gauche, une lame de ${d.nom.toLowerCase()} à droite, pont salin ${etat.pont ? 'en place' : 'retiré'}. Le voltmètre lit ${volts(u)}.`}
        >
          {becher(100, g.ion)}
          {becher(260, d.ion)}
          {/* Le pont salin : il ferme le circuit entre les deux béchers. */}
          {etat.pont ? (
            <path d="M132 176V122a12 12 0 0 1 12-12h72a12 12 0 0 1 12 12V176" fill="none" stroke="var(--encre)" strokeWidth="9" strokeLinecap="round" opacity="0.35" />
          ) : null}
          <path d={FIL} fill="none" stroke="var(--violette)" strokeWidth="3" strokeLinejoin="round" />
          {/* Les électrons dans le fil : de la borne négative à la borne positive. */}
          {moins ? (
            <path
              className="labo__courant"
              d={FIL}
              fill="none"
              stroke="var(--surligneur)"
              strokeWidth="3"
              strokeDasharray="3 11"
              style={{ animationDuration: `${Math.max(0.35, 1.6 - u * 0.4)}s`, animationDirection: moins === 'gauche' ? 'normal' : 'reverse' }}
            />
          ) : null}
          {lame(100, g, moins ? (moins === 'gauche' ? '−' : '+') : null)}
          {lame(260, d, moins ? (moins === 'droite' ? '−' : '+') : null)}
          {/* Le voltmètre, au milieu du fil. */}
          <rect x="140" y="20" width="80" height="40" rx="10" fill="var(--encre)" />
          <text x="180" y="47" textAnchor="middle" className="labo__afficheur">{volts(u)}</text>
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Tension de la pile"
          valeur={volts(u)}
          detail={
            !etat.pont
              ? 'Sans pont salin, le circuit est ouvert : aucune tension.'
              : !equations || !negatif
                ? 'Deux lames du même métal ne donnent aucune tension.'
                : `Borne négative : ${negatif.article}. Il s’oxyde : ${equations.oxydation}. À l’autre lame : ${equations.reduction}.`
          }
        />
        <Choix
          libelle="Lame de gauche"
          valeurs={METAUX.map((m) => m.id)}
          valeur={etat.gauche}
          ecrire={(id: IdDeMetal) => metal(id).nom}
          onChange={(gauche) => setEtat({ ...etat, gauche })}
        />
        <Choix
          libelle="Lame de droite"
          valeurs={METAUX.map((m) => m.id)}
          valeur={etat.droite}
          ecrire={(id: IdDeMetal) => metal(id).nom}
          onChange={(droite) => setEtat({ ...etat, droite })}
        />
        <button type="button" className="labo__interrupteur" aria-pressed={etat.pont} onClick={() => setEtat({ ...etat, pont: !etat.pont })}>
          <span className="labo__voyant" aria-hidden="true" />
          Pont salin · {etat.pont ? 'En place' : 'Retiré'}
        </button>
        <p className="labo__formule">Valeurs théoriques, pour des solutions à 1 mol/L. Une vraie pile donne un peu moins.</p>
        <PanneauDefis laboId="pile" defis={defis} c={c} />
      </div>
    </div>
  )
}
