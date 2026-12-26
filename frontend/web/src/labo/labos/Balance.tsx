import { useRef, useState } from 'react'

import {
  ConsigneDuDefi,
  Lecture,
  PanneauDefis,
  Retour,
  useDefisDuLabo,
  useFocusApres,
  useVerifier,
  type Commun,
} from '../communs'
import {
  candidatsBalance,
  depart,
  diviseur,
  ecrire,
  EQUATIONS,
  equationDuDefi,
  faire,
  pesee,
  refus,
  resolue,
  valeurLue,
  verification,
  type EtatBalance,
  type Geste,
} from './balance.regles'

/**
 * Le labo « La balance des équations » (23/12, lot 3).
 *
 * Des boîtes « x » et des poids de 1 sur deux plateaux. Chaque geste se fait
 * des deux côtés à la fois : le fléau ne penche donc jamais, et c'est la
 * leçon. Un geste impossible n'est pas grisé : la balance dit pourquoi.
 *
 * Comme en chimie, toucher un défi charge son équation.
 */
const HORS_DEFI = 'Touchez un défi du jour pour ouvrir son équation.'
const PLATEAU = 170
const BOITE = 24
const PAR_RANGEE = 5

/** Ce qu'un plateau porte : ses boîtes en bas, ses poids par rangées de cinq au-dessus. */
function Plateau({ centre, boites, poids, seul }: { centre: number; boites: number; poids: number; seul: boolean }) {
  const largeur = boites * (BOITE + 4) - 4
  const socle = boites > 0 ? PLATEAU - BOITE - 6 : PLATEAU - 2
  return (
    <g>
      {Array.from({ length: boites }, (_, k) => {
        const x = centre - largeur / 2 + k * (BOITE + 4)
        return (
          <g key={`x${k}`}>
            <rect className="labo__carre" x={x} y={PLATEAU - BOITE - 2} width={BOITE} height={BOITE} rx="5" fill={seul ? 'var(--vert)' : 'var(--violette-pale)'} stroke="var(--encre)" strokeWidth="2" />
            <text x={x + BOITE / 2} y={PLATEAU - BOITE / 2 + 3} textAnchor="middle" className={`labo__legende labo__legende--point labo__legende--nue${seul ? ' labo__legende--claire' : ''}`}>x</text>
          </g>
        )
      })}
      {Array.from({ length: poids }, (_, k) => {
        const rang = Math.floor(k / PAR_RANGEE)
        const dansLaRangee = Math.min(PAR_RANGEE, poids - rang * PAR_RANGEE)
        const x = centre - ((dansLaRangee - 1) * 15) / 2 + (k % PAR_RANGEE) * 15
        return <circle key={`p${k}`} className="labo__carre" cx={x} cy={socle - 6 - rang * 15} r="6" fill="var(--surligneur)" stroke="var(--encre)" strokeWidth="1.5" />
      })}
    </g>
  )
}

const membre = (boites: number, poids: number) => ecrire({ a: boites, b: poids, c: 0, d: 0 }).split(' = ')[0]!

export function LaboBalance({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('balance', jour, candidatsBalance)
  // À l'ouverture : l'équation du premier défi du jour.
  const [etat, setEtat] = useState<EtatBalance>(() => depart(defis[0]?.cible ?? EQUATIONS[0]!.id))
  const [mot, setMot] = useState<string | null>(null)
  useVerifier('balance', defis, etat, c)

  const equation = equationDuDefi(etat.equation)
  const finie = resolue(etat)
  const k = diviseur(etat)
  const enCours = defis.find((d) => d.cible === etat.equation && !c.faits.has(`balance:${d.id}`))
  const suivant = defis.find((d) => d.cible !== etat.equation && !c.faits.has(`balance:${d.id}`))
  const auDepart = etat.a === equation.a && etat.b === equation.b && etat.c === equation.c && etat.d === equation.d

  /*
   * Le focus (24/12). Résoudre l'équation retire les trois gestes ; passer à
   * la suivante retire le bouton qu'on vient de toucher. Sans rien faire, le
   * focus retombait en haut de la page.
   */
  const panneau = useRef<HTMLDivElement>(null)
  const focusApres = useFocusApres()
  const dans = (motif: string) => panneau.current?.querySelector<HTMLElement>(motif)

  const charger = (id: string | undefined) => {
    if (!id) return
    // Une équation neuve : le focus va au premier geste.
    focusApres(() => dans('.labo__geste'))
    setEtat(depart(id))
    setMot(null)
  }
  const geste = (g: Geste) => {
    const suite = faire(etat, g)
    // Résolue : les gestes s'effacent, le focus passe à la suite, ou à défaut au bouton qui reprend.
    if (resolue(suite) && !finie) focusApres(() => dans('[data-suite]') ?? dans('[data-reprendre]'))
    setMot(refus(etat, g))
    setEtat(suite)
  }

  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="balance" defis={defis} c={c} enCours={enCours} horsDefi={HORS_DEFI} />
        <svg
          viewBox="0 36 360 184"
          role="img"
          aria-label={`Une balance en équilibre. À gauche : ${membre(etat.a, etat.b)}. À droite : ${membre(etat.c, etat.d)}.${finie ? ` x vaut ${valeurLue(etat)}.` : ''}`}
        >
          {/* Chaque membre, écrit au-dessus de son plateau. La pile la plus
              haute (une boîte et quatorze poids) monte jusqu'à 98. */}
          <text x="92" y="64" textAnchor="middle" className="labo__membre">{membre(etat.a, etat.b)}</text>
          <text x="180" y="64" textAnchor="middle" className="labo__membre">=</text>
          <text x="268" y="64" textAnchor="middle" className="labo__membre">{membre(etat.c, etat.d)}</text>
          {/* Les deux plateaux, le fléau et son pied. Le fléau reste droit. */}
          <path d={`M14 ${PLATEAU}H170M190 ${PLATEAU}H346`} stroke="var(--encre)" strokeWidth="3.5" strokeLinecap="round" />
          <path d={`M92 ${PLATEAU}V${PLATEAU + 14}H268V${PLATEAU}`} fill="none" stroke="var(--encre)" strokeWidth="2.5" strokeLinejoin="round" />
          <path d={`M180 ${PLATEAU + 14}L164 ${PLATEAU + 40}H196Z`} fill="var(--encre)" />
          <Plateau centre={92} boites={etat.a} poids={etat.b} seul={finie} />
          <Plateau centre={268} boites={etat.c} poids={etat.d} seul={finie} />
        </svg>
      </div>
      <div className="labo__panneau" ref={panneau}>
        <Lecture
          doublon
          titre="Équation"
          valeur={finie ? `x = ${valeurLue(etat)}` : ecrire(etat)}
          detail={
            finie
              ? `Vérification : ${verification(equation)}. Chaque plateau pèse ${pesee(equation)}.`
              : auDepart
                ? 'Une boîte x pèse toujours le même poids. Trouvez-le.'
                : `Au départ : ${ecrire(equation)}.`
          }
        />
        {finie ? (
          suivant ? (
            <button type="button" className="btn btn--primary" data-suite onClick={() => charger(suivant.cible)}>
              Passer à l’équation suivante
            </button>
          ) : null
        ) : (
          <div className="labo__gestes" role="group" aria-label="Gestes">
            <button type="button" className="labo__geste" onClick={() => geste('un')}>
              Retirer 1 de chaque côté
            </button>
            <button type="button" className="labo__geste" onClick={() => geste('x')}>
              Retirer une boîte x de chaque côté
            </button>
            <button type="button" className="labo__geste" onClick={() => geste('partage')}>
              {k ? `Partager chaque côté en ${k}` : 'Partager chaque côté'}
            </button>
          </div>
        )}
        {finie ? null : (
          <Retour ton={mot ? 'ko' : 'neutre'}>{mot ?? 'Le même geste des deux côtés garde l’équilibre.'}</Retour>
        )}
        {auDepart ? null : (
          <button type="button" className="btn btn--quiet" data-reprendre onClick={() => charger(etat.equation)}>
            Reprendre l’équation du départ
          </button>
        )}
        <PanneauDefis
          laboId="balance"
          defis={defis}
          c={c}
          onChoisir={(d) => charger(d.cible)}
          enCours={enCours}
          horsDefi={HORS_DEFI}
          suivantAuBouton={Boolean(suivant)}
        />
      </div>
    </div>
  )
}
