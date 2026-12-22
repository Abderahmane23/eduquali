import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Flask } from '@phosphor-icons/react/dist/csr/Flask'
import { Function as IconeFonction } from '@phosphor-icons/react/dist/csr/Function'
import { Lightning } from '@phosphor-icons/react/dist/csr/Lightning'
import { Planet } from '@phosphor-icons/react/dist/csr/Planet'

import { labo as laboApi } from '../api/server'
import { MotDeChouette } from '../components/Chouette'
import { celebrer, vibrer } from '../components/Reussite'
import {
  ASTRES,
  bilan,
  discriminant,
  distanceParcourue,
  dureeDeChute,
  eclat,
  ecrireEquation,
  estEquilibree,
  HAUTEURS,
  image,
  indices,
  intensiteMilliamperes,
  nombre,
  racines,
  REACTIONS,
  RESISTANCES_R1,
  R2,
  sommet,
  TENSIONS,
  tensionR1,
  vitesseFinale,
  type EtatFonction,
  type EtatOhm,
} from './calculs'
import { dureeDeLaPoussiere, dureeDuTour, useGsap, type Gsap } from './animations'
import { BalancesDesAtomes, DefsDesAtomes, FlecheDeReaction, Molecule } from './Molecule'
import { modeleDe, MOT_DE_L_ETAT } from './molecules'
import {
  DEFIS_PAR_JOUR,
  defisDuJour,
  jourLocal,
  LABOS,
  type Defi,
  type EtatChimie,
  type EtatChute,
  type IdDeLabo,
} from './defis'

/**
 * Les laboratoires d'EduQuali (21/12, lot 1).
 *
 * Quatre labos où l'on règle, et où le résultat se calcule et se dessine
 * aussitôt : la loi d'Ohm, les fonctions, l'équilibre d'une équation, la
 * chute libre. Cinq défis du jour par labo, tirés d'un grand choix de
 * consignes et renouvelés chaque jour (`defis.ts`), dits par la chouette.
 *
 * `visiteur` : sur le site public, sans compte. Les défis réussis restent
 * dans ce navigateur, et la chouette propose de créer un compte pour garder
 * les points. `compte` : les points sont crédités par le serveur.
 */
export type ModeDuLabo = 'compte' | 'visiteur'

const ICONES: Record<IdDeLabo, typeof Flask> = {
  ohm: Lightning,
  fonctions: IconeFonction,
  chimie: Flask,
  chute: Planet,
}

const POINTS_PAR_DEFI = 10

export function LaboTableau({ mode }: { mode: ModeDuLabo }) {
  const [parametres, setParametres] = useSearchParams()
  const choisi = (LABOS.find((l) => l.id === parametres.get('labo'))?.id ?? 'ohm') as IdDeLabo
  const { faits, marquer } = useDefisFaits(mode)
  const [dernier, setDernier] = useState<{ defi: string; points: number } | null>(null)
  // Le jour à l'ouverture : les défis ne changent pas sous les yeux à minuit.
  const [jour] = useState(() => jourLocal(new Date()))
  const defis = useMemo(() => defisDuJour(jour), [jour])

  const reussir = useCallback(
    async (laboId: IdDeLabo, defi: string) => {
      const points = await marquer(laboId, defi)
      setDernier({ defi: `${laboId}:${defi}`, points })
      vibrer(60)
      void celebrer({ leger: true })
    },
    [marquer],
  )

  const choisir = (id: IdDeLabo) => {
    setDernier(null)
    const suite = new URLSearchParams(parametres)
    suite.set('labo', id)
    setParametres(suite, { replace: true })
  }

  const commun = { faits, dernier, mode, onReussi: reussir }
  return (
    <div className="labo">
      <div className="labo__choix" role="group" aria-label="Choisir un laboratoire">
        {LABOS.map((l) => {
          const Icone = ICONES[l.id]
          return (
            <button
              key={l.id}
              type="button"
              className="labo__onglet"
              aria-pressed={l.id === choisi}
              onClick={() => choisir(l.id)}
            >
              <Icone size={20} weight="duotone" aria-hidden="true" />
              {l.matiere}
            </button>
          )
        })}
      </div>
      {choisi === 'ohm' && <LaboOhm c={commun} defis={defis.ohm} />}
      {choisi === 'fonctions' && <LaboFonctions c={commun} defis={defis.fonctions} />}
      {choisi === 'chimie' && <LaboChimie c={commun} defis={defis.chimie} />}
      {choisi === 'chute' && <LaboChute c={commun} defis={defis.chute} />}
    </div>
  )
}

/* --- Les défis : faits, à faire, et la chouette qui les dit ------------- */

interface Commun {
  faits: ReadonlySet<string>
  dernier: { defi: string; points: number } | null
  mode: ModeDuLabo
  onReussi: (labo: IdDeLabo, defi: string) => Promise<void>
}

function useDefisFaits(mode: ModeDuLabo) {
  const [faits, setFaits] = useState<ReadonlySet<string>>(() => new Set(lireLocal()))
  useEffect(() => {
    if (mode !== 'compte') return
    let vivant = true
    laboApi
      .faits()
      .then((r) => {
        if (vivant) setFaits(new Set([...lireLocal(), ...r.faits]))
      })
      .catch(() => undefined)
    return () => {
      vivant = false
    }
  }, [mode])

  const marquer = useCallback(
    async (laboId: IdDeLabo, defi: string): Promise<number> => {
      const cle = `${laboId}:${defi}`
      setFaits((avant) => new Set(avant).add(cle))
      ecrireLocal(cle)
      if (mode !== 'compte') return 0
      try {
        const r = await laboApi.reussir(laboId, defi)
        return r.points
      } catch {
        return 0
      }
    },
    [mode],
  )
  return { faits, marquer }
}

function lireLocal(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem('labo-defis') ?? '[]') as string[]
  } catch {
    return []
  }
}

function ecrireLocal(cle: string) {
  try {
    const liste = new Set(lireLocal()).add(cle)
    window.localStorage.setItem('labo-defis', JSON.stringify([...liste]))
  } catch {
    // Sans stockage, le défi reste réussi le temps de la page.
  }
}

/** Chaque changement d'état : les défis pas encore faits sont vérifiés. */
function useVerifier<E>(laboId: IdDeLabo, defis: Defi<E>[], etat: E, c: Commun) {
  const enCours = useRef(new Set<string>())
  useEffect(() => {
    for (const d of defis) {
      const cle = `${laboId}:${d.id}`
      if (c.faits.has(cle) || enCours.current.has(cle) || !d.reussi(etat)) continue
      enCours.current.add(cle)
      void c.onReussi(laboId, d.id)
    }
  }, [laboId, defis, etat, c])
}

function PanneauDefis<E>({
  laboId,
  defis,
  c,
  onChoisir,
  enCours,
  horsDefi,
}: {
  laboId: IdDeLabo
  defis: Defi<E>[]
  c: Commun
  /** En chimie : toucher un défi charge sa réaction. */
  onChoisir?: (defi: Defi<E>) => void
  /** En chimie : le défi de la réaction affichée, s'il reste à faire. */
  enCours?: Defi<E>
  /** Ce que dit la chouette quand le labo n'est sur aucun défi à faire. */
  horsDefi?: string
}) {
  const aFaire = defis.find((d) => !c.faits.has(`${laboId}:${d.id}`))
  const courant = enCours ?? (horsDefi ? undefined : aFaire)
  const juste = c.dernier?.defi.startsWith(`${laboId}:`) ? c.dernier : null
  let mot: ReactNode
  if (juste) {
    const suite = aFaire ? ` ${horsDefi ?? `Indice pour le suivant : ${aFaire.indice}`}` : ''
    mot =
      c.mode === 'compte'
        ? juste.points > 0
          ? `Défi réussi : +${juste.points} points.${suite}`
          : `Défi réussi.${suite}`
        : 'Défi réussi. Créez votre compte pour garder vos points.'
  } else if (!aFaire) {
    mot = `Les ${DEFIS_PAR_JOUR} défis du jour sont réussis. Cinq nouveaux défis vous attendent demain.`
  } else {
    // L'indice parle de ce qui est à l'écran : jamais d'une autre réaction.
    mot = courant ? `Indice : ${courant.indice}` : (horsDefi ?? `Indice : ${aFaire.indice}`)
  }
  return (
    <section className="labo__defis" aria-label="Défis">
      <MotDeChouette
        pose={juste || !aFaire ? 'bravo' : 'lit'}
        action={
          juste && c.mode === 'visiteur' ? (
            <Link className="btn btn--primary" to="/inscription">
              Créer mon compte gratuit
            </Link>
          ) : undefined
        }
      >
        {mot}
      </MotDeChouette>
      <p className="labo__titre">Défis du jour · nouveaux demain</p>
      <ol className="labo__liste">
        {defis.map((d, i) => {
          const fait = c.faits.has(`${laboId}:${d.id}`)
          return (
            <li key={d.id} className={`labo__defi${fait ? ' labo__defi--fait' : ''}${d === courant ? ' labo__defi--courant' : ''}`}>
              <span className="labo__defi-rang" aria-hidden="true">{fait ? '✓' : i + 1}</span>
              {onChoisir ? (
                <button type="button" className="labo__defi-choix" onClick={() => onChoisir(d)}>
                  {d.consigne}
                  <span className="sr-only">{fait ? ' Réussi.' : ''}</span>
                </button>
              ) : (
                <span>
                  {d.consigne}
                  <span className="sr-only">{fait ? ' Réussi.' : ''}</span>
                </span>
              )}
              {c.mode === 'compte' && !fait ? <span className="labo__defi-points">+{POINTS_PAR_DEFI}</span> : null}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/**
 * La consigne du défi en cours, en tête de la scène (22/12).
 *
 * Sur un téléphone, la liste des défis est sous les réglages, deux écrans
 * plus bas : on réglait sans savoir quoi viser, et un défi réussi ne se
 * voyait qu'en redescendant. La consigne monte donc dans la scène, qui reste
 * en haut de l'écran. Sur un ordinateur, la liste est à côté de la scène, et
 * cette ligne s'efface (`.labo__consigne`).
 */
function ConsigneDuDefi<E>({
  laboId,
  defis,
  c,
  enCours,
  horsDefi,
}: {
  laboId: IdDeLabo
  defis: Defi<E>[]
  c: Commun
  enCours?: Defi<E>
  horsDefi?: string
}) {
  const aFaire = defis.find((d) => !c.faits.has(`${laboId}:${d.id}`))
  const courant = enCours ?? (horsDefi ? undefined : aFaire)
  // Le rang du défi qui vient d'être réussi : ce n'est pas forcément le premier.
  const reussi = c.dernier?.defi.startsWith(`${laboId}:`)
    ? defis.findIndex((d) => `${laboId}:${d.id}` === c.dernier?.defi) + 1
    : 0
  if (!courant) {
    // Tout est fait : on le dit ici aussi. Sinon (la chimie, hors défi), rien.
    return aFaire ? null : (
      <p className="labo__consigne">
        <span className="labo__consigne-rang">Défis du jour</span>
        Les {defis.length} défis sont réussis.
      </p>
    )
  }
  return (
    <p className="labo__consigne">
      {/* On nomme le défi réussi : les réglages peuvent en réussir un autre
          que celui qu'on visait, et « Défi réussi » collé à la consigne
          suivante se lisait comme le résultat de celle-ci. */}
      <span className="labo__consigne-rang">
        {reussi > 0
          ? `Défi ${reussi} réussi · à vous le défi ${defis.indexOf(courant) + 1}`
          : `Défi ${defis.indexOf(courant) + 1} sur ${defis.length}`}
      </span>
      {courant.consigne}
    </p>
  )
}

/** Un choix parmi quelques valeurs, en pastilles. */
function Choix<T extends string | number>({
  libelle,
  valeurs,
  valeur,
  ecrire,
  onChange,
}: {
  libelle: string
  valeurs: readonly T[]
  valeur: T
  ecrire: (v: T) => string
  onChange: (v: T) => void
}) {
  return (
    <div className="labo__reglage" role="group" aria-label={libelle}>
      <span className="labo__libelle">{libelle}</span>
      <div className="labo__pastilles">
        {valeurs.map((v) => (
          <button key={String(v)} type="button" className="labo__pastille" aria-pressed={v === valeur} onClick={() => onChange(v)}>
            {ecrire(v)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Le grand chiffre du labo : ce qu'on vient de changer, en conséquence. */
function Lecture({ titre, valeur, detail }: { titre: string; valeur: string; detail?: ReactNode }) {
  return (
    <div className="labo__lecture" aria-live="polite">
      <span className="labo__titre">{titre}</span>
      <strong className="labo__chiffre">{valeur}</strong>
      {detail ? <span className="labo__detail">{detail}</span> : null}
    </div>
  )
}

/* --- 1. Électricité ----------------------------------------------------- */

/** La durée du tour à vitesse 1 ; l'intensité règle ensuite la vitesse. */
const TOUR_DE_BASE = 6

function LaboOhm({ c, defis }: { c: Commun; defis: Defi<EtatOhm>[] }) {
  const [etat, setEtat] = useState<EtatOhm>({ tension: 12, r1: 240, ferme: false })
  useVerifier('ohm', defis, etat, c)
  const i = intensiteMilliamperes(etat)
  const lumiere = eclat(etat)
  // Plus le courant est fort, plus les charges défilent vite.
  const duree = i > 0 ? Math.min(4, Math.max(0.25, 0.7 * (50 / i))) : 0

  /*
   * Les charges qui font le tour du circuit (MotionPath). Un seul tour,
   * réglé une fois ; l'intensité ne change que sa vitesse, en douceur. Sans
   * GSAP ou avec le mouvement réduit, le fil pointillé d'avant reste.
   */
  const gsap = useGsap()
  const fil = useRef<SVGPathElement>(null)
  const charges = useRef<SVGGElement>(null)
  const tour = useRef<ReturnType<Gsap['timeline']> | null>(null)
  useEffect(() => {
    const chemin = fil.current
    if (!gsap || !chemin || !charges.current) return
    const points = [...charges.current.querySelectorAll('circle')]
    const tl = gsap.timeline({ paused: true })
    points.forEach((point, k) => {
      const depart = k / points.length
      tl.to(
        point,
        {
          motionPath: { path: chemin, align: chemin, alignOrigin: [0.5, 0.5], start: depart, end: depart + 1 },
          duration: TOUR_DE_BASE,
          ease: 'none',
          repeat: -1,
        },
        0,
      )
    })
    tour.current = tl
    return () => {
      tl.kill()
      tour.current = null
    }
  }, [gsap])
  useEffect(() => {
    const tl = tour.current
    if (!gsap || !tl) return
    if (i > 0) {
      tl.play()
      gsap.to(tl, { timeScale: TOUR_DE_BASE / dureeDuTour(i), duration: 0.4, overwrite: true })
    } else {
      tl.pause()
    }
  }, [gsap, i])
  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="ohm" defis={defis} c={c} />
        <svg viewBox="0 0 360 200" role="img" aria-label={`Un circuit en série : générateur ${nombre(etat.tension)} V, deux résistances et une lampe, interrupteur ${etat.ferme ? 'fermé' : 'ouvert'}.`}>
          <path ref={fil} d="M60 40H300V160H60Z" fill="none" stroke="var(--violette)" strokeWidth="4" strokeLinejoin="round" />
          {/* Les charges passent derrière le générateur, les résistances et la lampe. */}
          <g ref={charges} className="labo__charges" style={{ opacity: gsap && i > 0 ? 1 : 0 }}>
            {Array.from({ length: 10 }, (_, k) => (
              <circle key={k} r="4.5" />
            ))}
          </g>
          {i > 0 && !gsap ? (
            <path
              className="labo__courant"
              d="M60 40H300V160H60Z"
              fill="none"
              stroke="var(--surligneur)"
              strokeWidth="4"
              strokeDasharray="3 11"
              style={{ animationDuration: `${duree}s` }}
            />
          ) : null}
          {/* Le générateur */}
          <rect x="44" y="84" width="32" height="32" fill="var(--feuille)" />
          <path d="M42 94h36" stroke="var(--encre)" strokeWidth="3" />
          <path d="M52 106h16" stroke="var(--encre)" strokeWidth="6" />
          <text x="20" y="104" className="labo__legende">{nombre(etat.tension)} V</text>
          {/* Les résistances */}
          <rect x="120" y="30" width="64" height="20" rx="5" fill="#ffe066" stroke="var(--encre)" strokeWidth="2.5" />
          <text x="152" y="22" textAnchor="middle" className="labo__legende">R₁ = {etat.r1} Ω</text>
          <rect x="212" y="30" width="64" height="20" rx="5" fill="#8fe0b4" stroke="var(--encre)" strokeWidth="2.5" />
          <text x="244" y="22" textAnchor="middle" className="labo__legende">R₂ = {R2} Ω</text>
          {/* L'interrupteur */}
          <rect x="290" y="80" width="40" height="40" fill="var(--feuille)" />
          <circle cx="300" cy="82" r="4" fill="var(--violette)" />
          <circle cx="300" cy="118" r="4" fill="var(--violette)" />
          <path
            className="labo__levier"
            d={etat.ferme ? 'M300 118V82' : 'M300 118L322 90'}
            stroke="var(--encre)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* La lampe, qui brille selon la puissance */}
          <circle cx="180" cy="160" r="34" fill="#ffe066" opacity={lumiere * 0.45} />
          <circle cx="180" cy="160" r="17" fill="var(--feuille)" stroke="var(--encre)" strokeWidth="2.5" />
          <circle cx="180" cy="160" r="17" fill="#ffd23a" opacity={lumiere} />
          <path d="M168 148l24 24M192 148l-24 24" stroke="var(--encre)" strokeWidth="2.5" />
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Intensité"
          valeur={`${nombre(i)} mA`}
          detail={etat.ferme ? `U₁ = R₁ × I = ${nombre(tensionR1(etat), 2)} V` : 'Le circuit est ouvert : aucun courant ne passe.'}
        />
        <Choix libelle="Tension U" valeurs={TENSIONS} valeur={etat.tension as (typeof TENSIONS)[number]} ecrire={(v) => `${nombre(v)} V`} onChange={(v) => setEtat({ ...etat, tension: v })} />
        <Choix libelle="Résistance R₁" valeurs={RESISTANCES_R1} valeur={etat.r1 as (typeof RESISTANCES_R1)[number]} ecrire={(v) => `${v} Ω`} onChange={(v) => setEtat({ ...etat, r1: v })} />
        <button type="button" className="labo__interrupteur" aria-pressed={etat.ferme} onClick={() => setEtat({ ...etat, ferme: !etat.ferme })}>
          <span className="labo__voyant" aria-hidden="true" />
          Interrupteur · {etat.ferme ? 'Fermé' : 'Ouvert'}
        </button>
        <p className="labo__formule">I = U ÷ (R₁ + R₂)</p>
        <PanneauDefis laboId="ohm" defis={defis} c={c} />
      </div>
    </div>
  )
}

/* --- 2. Maths ----------------------------------------------------------- */

const ECHELLE = 6
function ecrireFonction(e: EtatFonction): string {
  const termes: [number, string][] =
    e.forme === 'affine' ? [[e.a, 'x'], [e.b, '']] : [[e.a, 'x²'], [e.b, 'x'], [e.c, '']]
  let texte = ''
  for (const [k, x] of termes) {
    if (k === 0) continue
    const signe = k < 0 ? ' − ' : texte ? ' + ' : ''
    const abs = Math.abs(k)
    const valeur = abs === 1 && x ? '' : nombre(abs, 2)
    texte += `${texte || k >= 0 ? signe : '−'}${valeur}${x}`
  }
  return `f(x) = ${texte || '0'}`
}

function LaboFonctions({ c, defis }: { c: Commun; defis: Defi<EtatFonction>[] }) {
  const [etat, setEtat] = useState<EtatFonction>({ forme: 'affine', a: 1, b: 1, c: 0 })
  useVerifier('fonctions', defis, etat, c)
  const px = (x: number) => 160 + (x / ECHELLE) * 150
  const py = (y: number) => 160 - (y / ECHELLE) * 150
  const points: string[] = []
  for (let x = -ECHELLE; x <= ECHELLE + 1e-9; x += 0.1) {
    const y = Math.max(-40, Math.min(40, image(etat, x)))
    points.push(`${points.length ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`)
  }
  /*
   * La courbe (DrawSVG, MorphSVG) : elle se trace de gauche à droite à
   * l'ouverture et quand on change de famille (affine, second degré), et
   * elle se transforme quand on bouge un curseur. React ne pose `d` qu'une
   * fois ; ensuite c'est cet effet qui le conduit, avec ou sans GSAP.
   */
  const gsap = useGsap()
  const courbe = useRef<SVGPathElement>(null)
  const trace = points.join('')
  const traceInitial = useRef(trace).current
  const dessinee = useRef<string | null>(null)
  useEffect(() => {
    const chemin = courbe.current
    if (!chemin) return
    if (!gsap) {
      chemin.setAttribute('d', trace)
      return
    }
    if (dessinee.current !== etat.forme) {
      dessinee.current = etat.forme
      gsap.killTweensOf(chemin)
      chemin.setAttribute('d', trace)
      gsap.fromTo(chemin, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.7, ease: 'power2.out' })
    } else {
      // `auto` : un tracé en cours se termine, seule la forme est reprise.
      gsap.to(chemin, { morphSVG: trace, duration: 0.3, ease: 'power2.out', overwrite: 'auto' })
    }
  }, [gsap, trace, etat.forme])

  const zeros = racines(etat).filter((x) => Math.abs(x) <= ECHELLE)
  const s = sommet(etat)
  const graduations = [-6, -4, -2, 2, 4, 6]
  const curseur = (cle: 'a' | 'b' | 'c', min: number, max: number, pas: number) => (
    <label className="labo__curseur">
      <span className="labo__libelle">
        {cle} = <strong>{nombre(etat[cle], 2)}</strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={pas}
        value={etat[cle]}
        onChange={(ev) => setEtat({ ...etat, [cle]: Number(ev.target.value) })}
      />
    </label>
  )
  return (
    <div className="labo__banc">
      <div className="labo__scene">
        <ConsigneDuDefi laboId="fonctions" defis={defis} c={c} />
        <svg viewBox="0 0 320 320" role="img" aria-label={`Le tracé de ${ecrireFonction(etat)}`}>
          <defs>
            <clipPath id="labo-repere">
              <rect x="10" y="10" width="300" height="300" />
            </clipPath>
          </defs>
          {[-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((k) => (
            <g key={k} stroke="var(--filet)" strokeWidth="1">
              <path d={`M${px(k)} 10V310`} />
              <path d={`M10 ${py(k)}H310`} />
            </g>
          ))}
          <path d="M10 160H310M160 10V310" stroke="var(--crayon)" strokeWidth="1.5" />
          {graduations.map((k) => (
            <g key={`g${k}`} className="labo__legende">
              <text x={px(k)} y="176" textAnchor="middle">{k}</text>
              <text x="152" y={py(k) + 4} textAnchor="end">{k}</text>
            </g>
          ))}
          {/* `d` est posé une fois par React, puis conduit par l'effet : voir plus haut. */}
          <path ref={courbe} className="labo__courbe" d={traceInitial} clipPath="url(#labo-repere)" fill="none" stroke="var(--violette)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          {s && Math.abs(s.x) <= ECHELLE && Math.abs(s.y) <= ECHELLE ? (
            <circle cx={px(s.x)} cy={py(s.y)} r="6" fill="var(--surligneur)" stroke="var(--encre)" strokeWidth="2" />
          ) : null}
          {zeros.map((x) => (
            <circle key={x} cx={px(x)} cy="160" r="6" fill="var(--vert)" stroke="var(--feuille)" strokeWidth="2" />
          ))}
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre={etat.forme === 'affine' ? 'Fonction affine' : 'Second degré'}
          valeur={ecrireFonction(etat)}
          detail={
            etat.forme === 'affine'
              ? etat.a === 0
                ? 'Une droite horizontale : elle ne coupe pas l’axe des abscisses, sauf si b = 0.'
                : `Elle ${etat.a > 0 ? 'monte' : 'descend'}, et coupe l’axe des abscisses en x = ${nombre(-etat.b / etat.a, 2)}.`
              : etat.a === 0
                ? 'Avec a = 0, ce n’est plus une parabole.'
                : `Δ = b² − 4ac = ${nombre(discriminant(etat), 2)} : ${
                    discriminant(etat) < 0 ? 'aucune racine' : discriminant(etat) === 0 ? 'une racine double' : 'deux racines'
                  }${s ? `, sommet en (${nombre(s.x, 2)} ; ${nombre(s.y, 2)})` : ''}.`
          }
        />
        <Choix
          libelle="Forme"
          valeurs={['affine', 'second-degre'] as const}
          valeur={etat.forme}
          ecrire={(v) => (v === 'affine' ? 'Affine' : 'Second degré')}
          onChange={(v) => setEtat({ ...etat, forme: v })}
        />
        {curseur('a', -3, 3, 0.5)}
        {curseur('b', -6, 6, 1)}
        {etat.forme === 'second-degre' ? curseur('c', -6, 6, 1) : null}
        <PanneauDefis laboId="fonctions" defis={defis} c={c} />
      </div>
    </div>
  )
}

/* --- 3. Chimie ---------------------------------------------------------- */

function LaboChimie({ c, defis }: { c: Commun; defis: Defi<EtatChimie>[] }) {
  // Le labo s'ouvre sur la réaction du premier défi pas encore réussi.
  const [etat, setEtat] = useState<EtatChimie>(() => {
    const id = defis.find((d) => !c.faits.has(`chimie:${d.id}`))?.cible ?? 'eau'
    const r = REACTIONS.find((x) => x.id === id) ?? REACTIONS[0]!
    return { reaction: r.id, coefs: r.solution.map(() => 1) }
  })
  useVerifier('chimie', defis, etat, c)
  const r = REACTIONS.find((x) => x.id === etat.reaction) ?? REACTIONS[0]!
  const { symboles, gauche, droite } = bilan(r, etat.coefs)
  const egaux = symboles.every((s) => gauche[s] === droite[s])
  const ok = estEquilibree(r, etat.coefs)

  /*
   * La réaction (GSAP) : au moment où l'équation s'équilibre, les réactifs
   * se rassemblent à la flèche et les produits en sortent, puis chacun
   * retrouve son plateau. Une fois, à l'instant où l'équilibre arrive (pas
   * plus tard, si GSAP finit de charger après) ; un réglage changé en cours
   * de route l'arrête net.
   */
  const gsap = useGsap()
  const paillasse = useRef<HTMLDivElement>(null)
  const nombreDeReactifs = r.reactifs.length
  const etaitEquilibree = useRef(ok)
  useEffect(() => {
    const vientDeSEquilibrer = ok && !etaitEquilibree.current
    etaitEquilibree.current = ok
    const scene = paillasse.current
    if (!gsap || !vientDeSEquilibrer || !scene) return
    const fleche = scene.querySelector('.fleche-reaction')?.getBoundingClientRect()
    if (!fleche) return
    const plateaux = [...scene.querySelectorAll('.labo__espece')]
    const molecules = (liste: Element[]) => liste.flatMap((p) => [...p.querySelectorAll('.molecule')])
    const reactifs = molecules(plateaux.slice(0, nombreDeReactifs))
    const produits = molecules(plateaux.slice(nombreDeReactifs))
    const toutes = [...reactifs, ...produits]
    // La molécule tout juste posée entre en CSS, et une animation CSS passe
    // devant les styles que GSAP écrit : on arrête cette entrée.
    for (const m of toutes) for (const a of m.getAnimations?.() ?? []) a.cancel()
    // Le chemin de chaque molécule jusqu'au milieu de la flèche, mesuré avant de bouger.
    const vers = new Map<Element, { x: number; y: number }>()
    for (const m of toutes) {
      const b = m.getBoundingClientRect()
      vers.set(m, {
        x: fleche.left + fleche.width / 2 - (b.left + b.width / 2),
        y: fleche.top + fleche.height / 2 - (b.top + b.height / 2),
      })
    }
    const dx = (_: number, m: Element) => vers.get(m)?.x ?? 0
    const dy = (_: number, m: Element) => vers.get(m)?.y ?? 0
    const tl = gsap.timeline()
    tl.set(produits, { opacity: 0 })
      .to(reactifs, { x: dx, y: dy, scale: 0.3, opacity: 0, duration: 0.45, ease: 'power2.in', stagger: 0.03 })
      .fromTo(
        produits,
        { x: dx, y: dy, scale: 0.3, opacity: 0 },
        { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.55, ease: 'back.out(1.6)', stagger: 0.04, immediateRender: false },
      )
      .to(reactifs, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.35, ease: 'power2.out', stagger: 0.02 }, '+=0.2')
      // À la fin, plus aucun style en ligne : le CSS reprend la main.
      .set(toutes, { clearProps: 'transform,opacity' })
    return () => {
      tl.kill()
      gsap.set(toutes, { clearProps: 'transform,opacity' })
    }
  }, [gsap, ok, nombreDeReactifs])
  const changer = (k: number, pas: number) => {
    const coefs = [...etat.coefs]
    coefs[k] = Math.min(9, Math.max(1, (coefs[k] ?? 1) + pas))
    setEtat({ ...etat, coefs })
  }
  const enCours = defis.find((d) => d.cible === etat.reaction && !c.faits.has(`chimie:${d.id}`))
  /** Le plateau d'une espèce ; `k` est son rang dans l'équation entière. */
  const plateau = (f: string, k: number) => {
    const n = etat.coefs[k] ?? 1
    // Le plateau se remplit : les molécules rapetissent pour y tenir.
    const echelle = n <= 2 ? 1 : n <= 4 ? 0.85 : n <= 6 ? 0.72 : 0.62
    const modele = modeleDe(f)
    return (
      <div key={`${r.id}-${k}`} className="labo__espece-bloc">
        {k > 0 && k !== r.reactifs.length ? (
          <span className="labo__plus" aria-hidden="true">+</span>
        ) : null}
        <div className={`labo__espece labo__espece--${(k % 4) + 1}`}>
          <div className="labo__molecules">
            {Array.from({ length: n }, (_, i) => (
              <Molecule key={i} formule={f} echelle={echelle} rang={i} />
            ))}
          </div>
          <div className="labo__stepper">
            <button type="button" aria-label={`Un ${f} de moins`} onClick={() => changer(k, -1)}>−</button>
            <strong>{n}</strong>
            <button type="button" aria-label={`Un ${f} de plus`} onClick={() => changer(k, 1)}>+</button>
          </div>
          <span className="labo__formule-chimique">{indices(f)}</span>
          {modele ? <span className="labo__etat">{MOT_DE_L_ETAT[modele.etat]}</span> : null}
        </div>
      </div>
    )
  }
  return (
    <div className="labo__banc">
      {/*
        La paillasse (21/12) : chaque espèce a son plateau et sa teinte, et
        chaque molécule sa vraie géométrie. Un gaz vole, un liquide se
        balance, un solide brille. Équilibrée, la flèche se met à couler.
      */}
      <div ref={paillasse} className={`labo__scene labo__scene--chimie${ok ? ' labo__scene--equilibree' : ''}`}>
        <DefsDesAtomes />
        <ConsigneDuDefi
          laboId="chimie"
          defis={defis}
          c={c}
          enCours={enCours}
          horsDefi="Touchez un défi du jour pour charger sa réaction."
        />
        {/* Les réactifs, la flèche, les produits (22/12) : deux rangées sur
            un téléphone, où les espèces s'empilaient sur trois écrans. */}
        <div className="labo__equation">
          <div className="labo__cote">{r.reactifs.map((f, i) => plateau(f, i))}</div>
          <FlecheDeReaction ok={ok} />
          <div className="labo__cote">{r.produits.map((f, i) => plateau(f, r.reactifs.length + i))}</div>
        </div>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre={r.nom}
          valeur={ecrireEquation(r, etat.coefs)}
          detail={ok ? 'Équilibrée : autant de chaque atome des deux côtés.' : egaux ? 'Équilibrée, mais pas en plus petits entiers : divisez.' : 'Pas encore équilibrée.'}
        />
        {/* Une balance par élément ; le tableau reste pour les lecteurs d'écran. */}
        <BalancesDesAtomes symboles={symboles} gauche={gauche} droite={droite} />
        <table className="sr-only">
          <caption>Les atomes de chaque côté</caption>
          <thead>
            <tr><th scope="col">Atome</th><th scope="col">Réactifs</th><th scope="col">Produits</th></tr>
          </thead>
          <tbody>
            {symboles.map((s) => (
              <tr key={s}>
                <th scope="row">{s}</th>
                <td>{gauche[s] ?? 0}</td>
                <td>{droite[s] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* Quatorze réactions (21/12) : une liste, plutôt que quatorze pastilles. */}
        <label className="labo__reglage">
          <span className="labo__libelle">Réaction</span>
          <select
            className="field__input labo__select"
            value={r.id}
            onChange={(ev) => {
              const suite = REACTIONS.find((x) => x.id === ev.target.value) ?? REACTIONS[0]!
              setEtat({ reaction: suite.id, coefs: suite.solution.map(() => 1) })
            }}
          >
            {REACTIONS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nom}
              </option>
            ))}
          </select>
        </label>
        <PanneauDefis
          laboId="chimie"
          defis={defis}
          c={c}
          onChoisir={(d) => {
            const suite = REACTIONS.find((x) => x.id === d.cible)
            if (suite) setEtat({ reaction: suite.id, coefs: suite.solution.map(() => 1) })
          }}
          enCours={enCours}
          horsDefi="Touchez un défi du jour pour charger sa réaction."
        />
      </div>
    </div>
  )
}

/* --- 4. Physique -------------------------------------------------------- */

function LaboChute({ c, defis }: { c: Commun; defis: Defi<EtatChute>[] }) {
  const [etat, setEtat] = useState<EtatChute>({ hauteur: 20, astre: 'terre', arrivee: false })
  const [t, setT] = useState(0)
  const [enChute, setEnChute] = useState(false)
  const anim = useRef(0)
  useVerifier('chute', defis, etat, c)
  const g = ASTRES.find((a) => a.id === etat.astre)!.g

  /*
   * L'arrivée (Physics2D) : la bille s'écrase un peu, et huit grains de
   * poussière sont projetés. Leur pesanteur est celle de l'astre : sur la
   * Lune, ils montent plus haut et retombent bien plus lentement.
   */
  const gsap = useGsap()
  const bille = useRef<SVGGElement>(null)
  const poussiere = useRef<SVGGElement>(null)
  useEffect(() => {
    if (!gsap || !etat.arrivee || !bille.current || !poussiere.current) return
    const grains = [...poussiere.current.querySelectorAll('circle')]
    const tweens = grains.map((grain, k) =>
      gsap.fromTo(
        grain,
        { x: 0, y: 0, opacity: 0.9 },
        {
          physics2D: {
            velocity: 70 + (k % 4) * 22,
            // Un éventail vers le haut, de la gauche à la droite.
            angle: -150 + (k * 120) / (grains.length - 1),
            gravity: 260 * (g / 9.8),
          },
          opacity: 0,
          duration: dureeDeLaPoussiere(g),
          ease: 'none',
        },
      ),
    )
    const ecrasement = gsap.fromTo(
      bille.current,
      { scaleX: 1.25, scaleY: 0.72, transformOrigin: '50% 100%' },
      { scaleX: 1, scaleY: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)' },
    )
    return () => {
      for (const t of tweens) t.kill()
      ecrasement.kill()
      gsap.set(grains, { clearProps: 'transform', opacity: 0 })
      if (bille.current) gsap.set(bille.current, { clearProps: 'transform' })
    }
  }, [gsap, etat.arrivee, g])
  const total = dureeDeChute(etat.hauteur, g)

  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  const regler = (suite: Partial<EtatChute>) => {
    cancelAnimationFrame(anim.current)
    setEnChute(false)
    setT(0)
    setEtat({ ...etat, ...suite, arrivee: false })
  }

  const lacher = () => {
    cancelAnimationFrame(anim.current)
    setEtat({ ...etat, arrivee: false })
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setT(total)
      setEtat({ ...etat, arrivee: true })
      return
    }
    setEnChute(true)
    const debut = performance.now()
    const pas = (maintenant: number) => {
      const ecoule = (maintenant - debut) / 1000
      if (ecoule >= total) {
        setT(total)
        setEnChute(false)
        setEtat((e) => ({ ...e, arrivee: true }))
        vibrer(40)
        return
      }
      setT(ecoule)
      anim.current = requestAnimationFrame(pas)
    }
    anim.current = requestAnimationFrame(pas)
  }

  const parcouru = Math.min(etat.hauteur, distanceParcourue(t, g))
  const y = 34 + (parcouru / etat.hauteur) * 250
  const v = vitesseFinale(etat.hauteur, g)
  return (
    <div className="labo__banc">
      <div className={`labo__scene labo__scene--chute labo__scene--${etat.astre}`}>
        <ConsigneDuDefi laboId="chute" defis={defis} c={c} />
        <svg viewBox="0 0 220 320" role="img" aria-label={`Une bille lâchée de ${etat.hauteur} m sur ${ASTRES.find((a) => a.id === etat.astre)!.nom}.`}>
          <path d="M40 34V290" stroke="var(--crayon)" strokeWidth="2" />
          {[0, 0.25, 0.5, 0.75, 1].map((k) => (
            <g key={k}>
              <path d={`M34 ${34 + k * 256}H46`} stroke="var(--crayon)" strokeWidth="2" />
              <text x="30" y={38 + k * 256} textAnchor="end" className="labo__legende">{nombre(etat.hauteur * (1 - k))} m</text>
            </g>
          ))}
          <rect x="0" y="290" width="220" height="30" fill="var(--crayon)" opacity="0.35" />
          {/* La poussière de l'impact : elle part du pied de la bille. */}
          <g ref={poussiere} className="labo__poussiere">
            {Array.from({ length: 8 }, (_, k) => (
              <circle key={k} cx="130" cy="289" r="2.6" opacity="0" />
            ))}
          </g>
          <g ref={bille}>
            <circle cx="130" cy={y} r="14" fill="var(--violette)" stroke="var(--encre)" strokeWidth="2" />
            <circle cx="125" cy={y - 5} r="4" fill="#fff" opacity="0.7" />
          </g>
        </svg>
      </div>
      <div className="labo__panneau">
        <Lecture
          titre="Durée de la chute"
          valeur={`${nombre(enChute || etat.arrivee ? t : 0, 2)} s`}
          detail={
            etat.arrivee
              ? `Arrivée en ${nombre(total, 2)} s, à ${nombre(v)} m/s, soit ${nombre(v * 3.6, 0)} km/h.`
              : `Prévue : t = √(2h ÷ g) = ${nombre(total, 2)} s, avec g = ${nombre(g)} m/s².`
          }
        />
        <Choix libelle="Hauteur" valeurs={HAUTEURS} valeur={etat.hauteur as (typeof HAUTEURS)[number]} ecrire={(v) => `${v} m`} onChange={(v) => regler({ hauteur: v })} />
        <Choix
          libelle="Astre"
          valeurs={ASTRES.map((a) => a.id)}
          valeur={etat.astre}
          ecrire={(id) => ASTRES.find((a) => a.id === id)!.nom}
          onChange={(id) => regler({ astre: id })}
        />
        <button type="button" className="btn btn--primary" onClick={lacher} disabled={enChute}>
          {enChute ? 'La bille tombe…' : 'Lâcher la bille'}
        </button>
        <p className="labo__formule">Sans air, la masse ne change rien : une plume et une bille arrivent ensemble.</p>
        <PanneauDefis laboId="chute" defis={defis} c={c} />
      </div>
    </div>
  )
}
