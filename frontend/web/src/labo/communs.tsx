import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Info } from '@phosphor-icons/react/dist/csr/Info'
import { Lightbulb } from '@phosphor-icons/react/dist/csr/Lightbulb'
import { WarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle'

import { ApiError } from '../api/client'
import { labo as laboApi } from '../api/server'
import { MotDeChouette } from '../components/Chouette'
import { Icon } from '../components/ui'
import { DEFIS_PAR_JOUR, jourLocal, tirer, type Candidat, type Defi, type IdDeLabo } from './defis'
import type { Explication } from './explications'
import { aEnvoyer, cleDuCompte, CLE_VISITEUR, recentes, separer } from './faits'

/**
 * Ce que tous les laboratoires partagent (23/12) : les défis faits, leur
 * vérification, la chouette qui les dit, la consigne en tête de scène, et les
 * deux pièces des réglages (un choix en pastilles, le grand chiffre).
 *
 * Ces pièces vivaient dans `LaboTableau.tsx` avec les quatre premiers labos.
 * À seize labos, chacun a son fichier, et tous lisent celui-ci.
 *
 * `visiteur` : sur le site public, sans compte. Les défis réussis restent
 * dans ce navigateur, et la chouette propose de créer un compte pour garder
 * les points. `compte` : les points sont crédités par le serveur.
 */
export type ModeDuLabo = 'compte' | 'visiteur'

export const POINTS_PAR_DEFI = 10
/** Le plafond du jour, tous labos confondus : celui du serveur (`_lib/labo.ts`). */
export const POINTS_DU_JOUR = 200

/** Le dernier défi réussi : ce que la chouette en dit. */
export interface Dernier {
  defi: string
  points: number
  plafond?: boolean
  /** Réussi sans réseau : les points partiront au serveur à son retour. */
  attente?: boolean
}

/* --- Les défis : faits, à faire, et la chouette qui les dit ------------- */

export interface Commun {
  faits: ReadonlySet<string>
  dernier: Dernier | null
  /** Les points du jour sont gagnés : les défis suivants se réussissent sans points. */
  plafond: boolean
  mode: ModeDuLabo
  onReussi: (labo: IdDeLabo, defi: string) => Promise<void>
}

/**
 * Les défis réussis : ceux du serveur, et ceux que ce téléphone garde.
 *
 * `compte` (24/12) : la liste du téléphone est rangée par compte. À
 * l'ouverture, ce que le téléphone a réussi et que le serveur ne connaît pas
 * lui repart : un défi réussi hors réseau, ou les défis du visiteur qui vient
 * de créer son compte. Les règles sont dans `faits.ts`.
 */
export function useDefisFaits(mode: ModeDuLabo, compte: string | null = null) {
  const liste = cleDuCompte(mode === 'compte' ? compte : null)
  const [faits, setFaits] = useState<ReadonlySet<string>>(() => new Set(lire(liste)))
  useEffect(() => {
    if (mode !== 'compte') return
    let vivant = true
    const synchroniser = async () => {
      let serveur: string[]
      try {
        serveur = (await laboApi.faits()).faits
      } catch {
        // Sans réseau : on garde ce que le téléphone sait, et on réessaiera.
        return
      }
      const aujourdHui = jourLocal(new Date())
      // Les défis du visiteur passent au compte qui vient de se connecter.
      const duVisiteur = liste === CLE_VISITEUR ? [] : lire(CLE_VISITEUR)
      const local = [...lire(liste), ...duVisiteur]
      const refuses = new Set<string>()
      for (const manquant of aEnvoyer(local, serveur, aujourdHui)) {
        const cible = separer(manquant)
        if (!cible) continue
        try {
          await laboApi.reussir(cible.labo, cible.defi)
        } catch (cause) {
          // Refusé pour de bon (un défi trop ancien) : il ne repartira plus.
          // Tout autre échec est le réseau : on s'arrête, la suite attendra.
          if (cause instanceof ApiError && cause.status === 400) refuses.add(manquant)
          else break
        }
      }
      const gardes = recentes(local, aujourdHui).filter((cle) => !refuses.has(cle))
      ecrire(liste, gardes)
      if (duVisiteur.length > 0) effacer(CLE_VISITEUR)
      if (vivant) setFaits(new Set([...gardes, ...serveur]))
    }
    void synchroniser()
    // Le réseau revient pendant que le labo est ouvert : on renvoie tout de suite.
    const auRetour = () => void synchroniser()
    window.addEventListener('online', auRetour)
    return () => {
      vivant = false
      window.removeEventListener('online', auRetour)
    }
  }, [mode, liste])

  const marquer = useCallback(
    async (laboId: IdDeLabo, defi: string): Promise<{ points: number; plafond: boolean; attente?: boolean }> => {
      const cle = `${laboId}:${defi}`
      setFaits((avant) => new Set(avant).add(cle))
      ecrire(liste, [...lire(liste), cle])
      if (mode !== 'compte') return { points: 0, plafond: false }
      try {
        const r = await laboApi.reussir(laboId, defi)
        return { points: r.points, plafond: r.plafond === true }
      } catch (cause) {
        // Le défi reste dans le téléphone : il repartira au serveur au retour
        // du réseau. On le dit, sinon « réussi » sans points se lit comme une panne.
        const refuse = cause instanceof ApiError && cause.status === 400
        return { points: 0, plafond: false, attente: !refuse }
      }
    },
    [mode, liste],
  )
  return { faits, marquer }
}

function lire(liste: string): string[] {
  try {
    const lu: unknown = JSON.parse(window.localStorage.getItem(liste) ?? '[]')
    return Array.isArray(lu) ? lu.filter((cle): cle is string => typeof cle === 'string') : []
  } catch {
    return []
  }
}

function ecrire(liste: string, cles: string[]) {
  try {
    window.localStorage.setItem(liste, JSON.stringify([...new Set(cles)]))
  } catch {
    // Sans stockage, le défi reste réussi le temps de la page.
  }
}

function effacer(liste: string) {
  try {
    window.localStorage.removeItem(liste)
  } catch {
    // Rien à effacer.
  }
}

/** Chaque changement d'état : les défis pas encore faits sont vérifiés. */
export function useVerifier<E>(laboId: IdDeLabo, defis: Defi<E>[], etat: E, c: Commun) {
  const enCours = useRef(new Set<string>())
  /*
   * Rien n'est vérifié avant le premier geste (24/12) : un défi se gagne en
   * agissant. Le réglage de l'ouverture réussissait parfois un défi du jour,
   * et dix points tombaient en ouvrant le labo. Chaque labo s'ouvre aussi sur
   * un réglage neutre (`ouverture`, `DEPART`) : ceci est la seconde barrière.
   */
  const ouverture = useRef(etat)
  const touche = useRef(false)
  useEffect(() => {
    if (etat !== ouverture.current) touche.current = true
    if (!touche.current) return
    for (const d of defis) {
      const cle = `${laboId}:${d.id}`
      if (c.faits.has(cle) || enCours.current.has(cle) || !d.reussi(etat)) continue
      enCours.current.add(cle)
      void c.onReussi(laboId, d.id)
    }
  }, [laboId, defis, etat, c])
}

export function PanneauDefis<E>({
  laboId,
  defis,
  c,
  onChoisir,
  enCours,
  horsDefi,
  suivantAuBouton,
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
  /**
   * Le labo offre un bouton « Passer à la suivante » après une réussite
   * (24/12). Depuis le 25/12, la chouette ne donne plus l'indice suivant :
   * la consigne suivante le porte ; sans bouton, elle dit comment ouvrir
   * le défi suivant.
   */
  suivantAuBouton?: boolean
}) {
  /*
   * La liste repliée (24/12). Elle redisait la consigne déjà écrite en tête
   * de scène, et ajoutait un écran de défilement sur un téléphone. Cinq ronds
   * disent où l'on en est ; un toucher déplie les cinq consignes.
   */
  const [liste, setListe] = useState(false)
  const aFaire = defis.find((d) => !c.faits.has(`${laboId}:${d.id}`))
  const courant = enCours ?? (horsDefi ? undefined : aFaire)
  const juste = c.dernier?.defi.startsWith(`${laboId}:`) ? c.dernier : null
  const reussis = defis.filter((d) => c.faits.has(`${laboId}:${d.id}`)).length
  /*
   * La chouette ne parle plus que pour dire une réussite (25/12). L'indice
   * vit sous la consigne, en tête de scène, à déplier : il était ici, sous
   * les réglages et les valeurs, deux écrans plus bas que la question.
   */
  let mot: ReactNode = null
  if (juste) {
    const suite = aFaire && !suivantAuBouton && horsDefi ? ` ${horsDefi}` : ''
    mot =
      c.mode === 'compte'
        ? juste.points > 0
          ? `Défi réussi : +${juste.points} points.${suite}`
          : juste.plafond
            ? // Le plafond du jour : on le dit, sinon « réussi » sans points se lit comme une panne.
              `Défi réussi. Vous avez déjà vos ${POINTS_DU_JOUR} points de labo du jour : les défis suivants se jouent sans points.`
            : juste.attente
              ? 'Défi réussi. Vos points seront ajoutés dès que le réseau revient.'
              : `Défi réussi.${suite}`
        : 'Défi réussi. Créez votre compte pour garder vos points.'
  } else if (!aFaire) {
    mot = `Les ${DEFIS_PAR_JOUR} défis du jour sont réussis. De nouveaux défis vous attendent demain.`
  } else if (!courant && horsDefi) {
    // Hors défi (la balance, la phrase, la chimie) : dire comment en ouvrir un.
    mot = horsDefi
  }
  return (
    <section className="labo__defis" aria-label="Défis">
      {mot ? (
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
      ) : null}
      <button type="button" className="labo__ronds" aria-expanded={liste} onClick={() => setListe(!liste)}>
        {/* Les ronds disent le compte ; il est écrit pour qui ne les voit pas. */}
        <span className="labo__titre">
          Défis du jour
          <span className="sr-only">
            {' '}: {reussis} sur {defis.length}. {liste ? 'Replier la liste.' : 'Voir les consignes.'}
          </span>
        </span>
        <span className="labo__ronds-rang" aria-hidden="true">
          {defis.map((d, i) => {
            const fait = c.faits.has(`${laboId}:${d.id}`)
            return (
              <span key={d.id} className={`labo__defi-rang${fait ? ' labo__defi-rang--fait' : ''}${d === courant ? ' labo__defi-rang--courant' : ''}`}>
                {fait ? '✓' : i + 1}
              </span>
            )
          })}
          <Icon name="chevron" size={18} />
        </span>
      </button>
      {liste ? (
        <ol className="labo__liste">
          {defis.map((d, i) => {
            const fait = c.faits.has(`${laboId}:${d.id}`)
            const ici = d === courant
            // L'état d'un défi se dit en mots : la couleur du cadre ne s'entend pas.
            const dit = `${fait ? ' Réussi.' : ''}${ici ? ' En cours.' : ''}`
            return (
              <li key={d.id} className={`labo__defi${fait ? ' labo__defi--fait' : ''}${ici ? ' labo__defi--courant' : ''}`} aria-current={ici ? 'true' : undefined}>
                <span className="labo__defi-rang" aria-hidden="true">{fait ? '✓' : i + 1}</span>
                {onChoisir ? (
                  <button type="button" className="labo__defi-choix" onClick={() => onChoisir(d)}>
                    {d.consigne}
                    <span className="sr-only">{dit}</span>
                  </button>
                ) : (
                  <span>
                    {d.consigne}
                    <span className="sr-only">{dit}</span>
                  </span>
                )}
                {c.mode === 'compte' && !fait && !c.plafond ? <span className="labo__defi-points">+{POINTS_PAR_DEFI}</span> : null}
              </li>
            )
          })}
        </ol>
      ) : null}
    </section>
  )
}

/**
 * La consigne du défi en cours, en tête de la scène (22/12).
 *
 * Sur un téléphone, la liste des défis est sous les réglages, deux écrans
 * plus bas : on réglait sans savoir quoi viser, et un défi réussi ne se
 * voyait qu'en redescendant. La consigne monte donc dans la scène, qui reste
 * en haut de l'écran. Sur un ordinateur aussi, depuis le 24/12 : à 1366 × 768
 * la liste des défis était sous le bas de l'écran, et l'élève voyait le labo
 * sans savoir ce qu'on lui demandait.
 */
export function ConsigneDuDefi<E>({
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
        <span className="labo__consigne-texte">Les {defis.length} défis sont réussis.</span>
      </p>
    )
  }
  return (
    <div className="labo__consigne">
      {/* On nomme le défi réussi : les réglages peuvent en réussir un autre
          que celui qu'on visait, et « Défi réussi » collé à la consigne
          suivante se lisait comme le résultat de celle-ci. */}
      <span className="labo__consigne-rang">
        {reussi > 0
          ? `Défi ${reussi} réussi · à vous le défi ${defis.indexOf(courant) + 1}`
          : `Défi ${defis.indexOf(courant) + 1} sur ${defis.length}`}
      </span>
      <span className="labo__consigne-texte">{courant.consigne}</span>
      {/* Une autre consigne, un indice replié : `key` le referme. */}
      <Indice key={`${laboId}:${courant.id}`} texte={courant.indice} />
    </div>
  )
}

/**
 * L'indice, sous la consigne et replié (25/12).
 *
 * Demande du propriétaire : « améliorer les erreurs labos (design /
 * disposition / consigne avec des indices) ». L'indice était dit par la
 * chouette, en bas du panneau : sur un téléphone, deux écrans sous la
 * consigne. Il est maintenant là où l'on lit ce qu'il faut faire, et replié :
 * on cherche d'abord seul, on demande ensuite.
 */
function Indice({ texte }: { texte: string }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button type="button" className="labo__indice-bouton" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
        <Lightbulb size={18} weight={ouvert ? 'fill' : 'regular'} aria-hidden="true" />
        {ouvert ? 'Masquer l’indice' : 'Un indice'}
      </button>
      {ouvert ? <span className="labo__indice">{texte}</span> : null}
    </>
  )
}

/**
 * Ce que la scène répond à un geste (25/12) : une erreur se voit comme une
 * erreur. Le même gris pour « 3 morceaux ne sont pas à leur place » et pour
 * « 5 morceaux à poser » ne disait pas qu'il fallait corriger.
 *
 * Le ton se dit aussi par l'icône, et le texte reste le même message clair :
 * ce qui ne va pas, puis le geste qui répare.
 */
export function Retour({ ton = 'neutre', children }: { ton?: 'ko' | 'neutre' | 'ok'; children: ReactNode }) {
  const Icone = ton === 'ko' ? WarningCircle : ton === 'ok' ? CheckCircle : Info
  return (
    // Un `span` : il se pose aussi dans le détail d'une lecture, qui en est un.
    <span className={`labo__retour labo__retour--${ton}`} aria-live="polite">
      <Icone size={20} weight="fill" aria-hidden="true" />
      <span>{children}</span>
    </span>
  )
}

/** Un choix parmi quelques valeurs, en pastilles. */
export function Choix<T extends string | number>({
  libelle,
  lettre,
  sens,
  valeurs,
  valeur,
  ecrire,
  onChange,
  autre,
}: {
  libelle: string
  /** La lettre du cours, après le nom (25/12) : jamais dans le nom annoncé. */
  lettre?: string
  /** Ce que ce réglage veut dire, en mots de tous les jours (25/12). */
  sens?: string
  valeurs: readonly T[]
  valeur: T
  ecrire: (v: T) => string
  onChange: (v: T) => void
  /**
   * « Autre » : sa propre valeur, dans des bornes (lot 3.7, 25/12). Seulement
   * pour un réglage chiffré : la physique du labo accepte toute valeur.
   */
  autre?: T extends number ? AutreValeur : never
}) {
  const libre = autre !== undefined && !valeurs.includes(valeur)
  const [saisie, setSaisie] = useState<string | null>(null)
  return (
    <div className="labo__reglage" role="group" aria-label={libelle}>
      <span className="labo__libelle">
        {libelle}
        <Lettre lettre={lettre} />
      </span>
      <div className="labo__pastilles">
        {valeurs.map((v) => (
          <button key={String(v)} type="button" className="labo__pastille" aria-pressed={v === valeur && saisie === null} onClick={() => {
            setSaisie(null)
            onChange(v)
          }}>
            {ecrire(v)}
          </button>
        ))}
        {autre ? (
          saisie === null ? (
            <button
              type="button"
              className="labo__pastille"
              aria-pressed={libre}
              onClick={() => setSaisie(libre ? String(valeur).replace('.', ',') : '')}
            >
              {libre ? ecrire(valeur) : 'Autre'}
            </button>
          ) : (
            <SaisieLibre
              libelle={libelle}
              autre={autre}
              saisie={saisie}
              onSaisie={setSaisie}
              onValide={(n) => {
                setSaisie(null)
                onChange(n as T)
              }}
            />
          )
        ) : null}
      </div>
      {sens ? <span className="labo__sens">{sens}</span> : null}
    </div>
  )
}

/** Les bornes d'une valeur libre : la physique du labo, et ce qui reste lisible à l'écran. */
export interface AutreValeur {
  min: number
  max: number
  /** « m », « m/s », « V » : écrit à côté du champ. */
  unite: string
}

/**
 * Le champ d'une valeur libre : un nombre, sa borne dite si on en sort.
 * Entrée ou « OK » valide ; Échap revient aux pastilles.
 */
function SaisieLibre({
  libelle,
  autre,
  saisie,
  onSaisie,
  onValide,
}: {
  libelle: string
  autre: AutreValeur
  saisie: string
  onSaisie: (s: string | null) => void
  onValide: (n: number) => void
}) {
  const nombre = Number(saisie.replace(',', '.').replace('−', '-').replace(/\s/g, ''))
  const borne = (n: number) => String(n).replace('.', ',').replace('-', '−')
  const enUnite = autre.unite ? ` en ${autre.unite}` : ''
  // « 75° » se colle au nombre ; « 30 cm » prend une espace.
  const apres = !autre.unite ? '' : autre.unite === '°' ? '°' : ` ${autre.unite}`
  const juste = saisie.trim() !== '' && Number.isFinite(nombre) && nombre >= autre.min && nombre <= autre.max
  const valider = () => {
    if (juste) onValide(Math.round(nombre * 100) / 100)
  }
  return (
    <span className="labo__autre">
      <input
        className="field__input labo__autre-champ"
        inputMode="decimal"
        autoFocus
        aria-label={`${libelle}, votre valeur${enUnite}, de ${borne(autre.min)} à ${borne(autre.max)}`}
        aria-invalid={saisie.trim() !== '' && !juste ? true : undefined}
        value={saisie}
        onChange={(e) => onSaisie(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            valider()
          }
          if (e.key === 'Escape') onSaisie(null)
        }}
      />
      {autre.unite ? <span className="labo__autre-unite">{autre.unite}</span> : null}
      <button type="button" className="labo__pastille" aria-disabled={!juste} onClick={valider}>
        OK
      </button>
      {saisie.trim() !== '' && !juste ? (
        <span className="labo__autre-borne" role="alert">
          De {borne(autre.min)} à {borne(autre.max)}{apres}.
        </span>
      ) : null}
    </span>
  )
}

/**
 * Le grand chiffre du labo : ce qu'on vient de changer, en conséquence.
 *
 * `doublon` (24/12) : la scène écrit déjà cette valeur (le voltmètre de la
 * pile, les deux membres de la balance). Sur un téléphone, où la scène reste
 * collée en haut, le titre et le grand chiffre s'effacent : seul le détail
 * reste. `muet` : pendant un vol ou une chute, le chiffre change à chaque
 * image, et un lecteur d'écran l'annonçait des dizaines de fois.
 */
export function Lecture({
  titre,
  lettre,
  valeur,
  detail,
  doublon,
  muet,
}: {
  titre: string
  /** La lettre du cours (« I », « f′(2) ») : après le nom, entre parenthèses. */
  lettre?: string
  valeur: string
  detail?: ReactNode
  doublon?: boolean
  muet?: boolean
}) {
  return (
    <div className={`labo__lecture${doublon ? ' labo__lecture--doublon' : ''}`} aria-live={muet ? 'off' : 'polite'}>
      <span className="labo__titre">
        {titre}
        <Lettre lettre={lettre} />
      </span>
      <strong className="labo__chiffre">{valeur}</strong>
      {detail ? <span className="labo__detail">{detail}</span> : null}
    </div>
  )
}

/** La lettre du cours, entre parenthèses, après un nom dit en mots. */
function Lettre({ lettre }: { lettre?: string }) {
  return lettre ? <span className="labo__lettre"> ({lettre})</span> : null
}

/**
 * Ce que le labo calcule, expliqué avant d'être mis en formule (25/12).
 *
 * Chaque valeur a sa ligne : son nom en mots, sa lettre entre parenthèses pour
 * qui l'a vue en classe, ce qu'elle vaut, et une phrase qui dit ce qu'elle
 * veut dire. La formule vient APRÈS, et d'abord en mots : celle du cahier, en
 * lettres, n'est que sa seconde ligne. Les textes viennent des règles de
 * chaque labo (`explications.ts`).
 */
export function Valeurs({ valeurs, formule }: Explication) {
  if (valeurs.length === 0 && !formule) return null
  return (
    // Repliée (27/12, le croquis) : l'exercice d'abord ; ce que dit chaque
    // valeur, et la formule, à un toucher.
    <details className="labo__pli">
      <summary className="labo__pli-titre">Explication</summary>
    <div className="labo__valeurs">
      {valeurs.length > 0 ? (
        <dl className="labo__valeurs-liste">
          {valeurs.map((v) => (
            <div key={v.nom} className="labo__valeur">
              <dt>
                {v.nom}
                <Lettre lettre={v.lettre} />
              </dt>
              <dd className="labo__valeur-chiffre">{v.valeur}</dd>
              <dd className="labo__sens">{v.sens}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {formule ? (
        <p className="labo__formule">
          {formule.mots}
          {formule.lettres ? <span className="labo__formule-lettres">En lettres : {formule.lettres}</span> : null}
          {formule.ici ? <span className="labo__formule-lettres">Ici : {formule.ici}</span> : null}
        </p>
      ) : null}
    </div>
    </details>
  )
}

/**
 * Le dessin glisse vers les nouveaux réglages (lot 3.8, 26/12) : un point,
 * une barre, un rayon ne sautent plus d'une valeur à l'autre. Le crochet
 * rend une copie de l'état dont les nombres (et les listes de nombres)
 * rejoignent leur nouvelle valeur en 320 ms, la `--duree-moyenne` de la
 * charte ; le reste change tout de suite.
 *
 * Seul le dessin s'en sert : les chiffres écrits, les phrases et les défis
 * lisent l'état exact. Des changements en rafale (un point qu'on glisse au
 * doigt) sont suivis sans délai : le point ne traîne pas derrière le doigt.
 * Le mouvement réduit coupe le glissement.
 */
export function useEtatDoux<E extends object>(etat: E): E {
  const [vu, setVu] = useState(etat)
  const actuel = useRef(etat)
  const dernier = useRef(0)
  useEffect(() => {
    const maintenant = performance.now()
    const rafale = maintenant - dernier.current < 150
    dernier.current = maintenant
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    const de = actuel.current
    if (reduit || rafale || de === etat) {
      actuel.current = etat
      setVu(etat)
      return
    }
    let image = 0
    const pas = (t: number) => {
      const k = Math.min(1, (t - maintenant) / 320)
      const suite = melangerEtats(de, etat, 1 - Math.pow(1 - k, 3))
      actuel.current = suite
      setVu(suite)
      if (k < 1) image = requestAnimationFrame(pas)
    }
    image = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(image)
  }, [etat])
  return vu
}

/** Entre deux états : les nombres au prorata `k`, le reste à l'arrivée. */
export function melangerEtats<E extends object>(de: E, vers: E, k: number): E {
  if (k >= 1) return vers
  const suite = { ...vers } as Record<string, unknown>
  const a = de as Record<string, unknown>
  for (const [cle, b] of Object.entries(vers)) {
    const x = a[cle]
    if (typeof b === 'number' && typeof x === 'number') suite[cle] = x + (b - x) * k
    else if (Array.isArray(b) && Array.isArray(x) && b.length === x.length && b.every((n) => typeof n === 'number')) {
      suite[cle] = b.map((n: number, i) => (x[i] as number) + (n - (x[i] as number)) * k)
    }
  }
  return suite as E
}

/**
 * Les cinq défis du jour d'un labo du 23/12, tirés de ses propres consignes.
 * `candidats` est une fonction du module du labo : sa référence ne change pas.
 */
export function useDefisDuLabo<E>(id: IdDeLabo, jour: string, candidats: () => Candidat<E>[]): Defi<E>[] {
  return useMemo(() => tirer(jour, id, candidats()), [id, jour, candidats])
}

/**
 * Un curseur : son nom, sa valeur écrite, et la glissière entre « − » et « + ».
 *
 * Les deux boutons (24/12) : une glissière seule est trop fine pour poser une
 * valeur exacte au pouce (« une pente de 0,75 », « l'image à 35 cm »). Le nom
 * du curseur ne porte plus sa valeur : il changeait à chaque pas, et la valeur
 * s'annonçait sans unité (`aria-valuetext`).
 */
export function Curseur({
  libelle,
  lettre,
  sens,
  valeur,
  min,
  max,
  pas,
  unite = '',
  ecrire,
  onChange,
}: {
  libelle: string
  lettre?: string
  sens?: string
  valeur: number
  min: number
  max: number
  pas: number
  /** L'unité de la valeur exacte qu'on écrit après « Autre » (« ° », « cm ») ; aucune pour un coefficient. */
  unite?: string
  ecrire: (v: number) => string
  onChange: (v: number) => void
}) {
  /*
   * « Autre » (lot 3.8, 26/12) : la glissière va de cran en cran ; on peut
   * aussi écrire la valeur exacte (37°, 12,5 cm), entre les mêmes bornes.
   */
  const [saisie, setSaisie] = useState<string | null>(null)
  // Six décimales : 0,1 + 0,2 ne fait pas 0,3 dans une machine.
  const vers = (sens: 1 | -1) => {
    const suite = Math.min(max, Math.max(min, Number((valeur + sens * pas).toFixed(6))))
    if (suite !== valeur) onChange(suite)
  }
  return (
    <div className="labo__curseur" role="group" aria-label={libelle}>
      <span className="labo__curseur-tete">
        <span className="labo__libelle" aria-hidden="true">
          {libelle}
          <Lettre lettre={lettre} /> = <strong>{ecrire(valeur)}</strong>
        </span>
        {saisie === null ? (
          <button type="button" className="labo__autre-lien" aria-label={`${libelle} : écrire une valeur exacte`} onClick={() => setSaisie('')}>
            Autre
          </button>
        ) : null}
      </span>
      {sens ? <span className="labo__sens">{sens}</span> : null}
      {saisie !== null ? (
        <SaisieLibre
          libelle={libelle}
          autre={{ min, max, unite }}
          saisie={saisie}
          onSaisie={setSaisie}
          onValide={(n) => {
            setSaisie(null)
            if (n !== valeur) onChange(n)
          }}
        />
      ) : (
        <div className="labo__stepper labo__glissiere">
          <button type="button" aria-label={`${libelle} : un cran de moins`} aria-disabled={valeur <= min} onClick={() => vers(-1)}>
            −
          </button>
          <input
            type="range"
            aria-label={libelle}
            aria-valuetext={ecrire(valeur)}
            min={min}
            max={max}
            step={pas}
            value={valeur}
            onChange={(ev) => onChange(Number(ev.target.value))}
          />
          <button type="button" aria-label={`${libelle} : un cran de plus`} aria-disabled={valeur >= max} onClick={() => vers(1)}>
            +
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Un nombre qu'on monte ou qu'on descend d'un cran. Là où un point se glisse
 * du doigt, les crans font la même chose au clavier et au lecteur d'écran.
 */
export function Cran({
  libelle,
  lettre,
  sens,
  valeur,
  min,
  max,
  onChange,
}: {
  libelle: string
  lettre?: string
  sens?: string
  valeur: number
  min: number
  max: number
  onChange: (v: number) => void
}) {
  return (
    <div className="labo__cran" role="group" aria-label={libelle}>
      <span className="labo__libelle">
        {libelle}
        <Lettre lettre={lettre} />
      </span>
      {sens ? <span className="labo__sens">{sens}</span> : null}
      <div className="labo__stepper">
        {/* `aria-disabled`, et non `disabled` (24/12) : à la borne, un bouton
            désactivé perdait le focus, qui retombait en haut de la page. */}
        <button type="button" aria-label={`${libelle} : un de moins`} aria-disabled={valeur <= min} onClick={() => (valeur > min ? onChange(valeur - 1) : undefined)}>
          −
        </button>
        <strong>{String(valeur).replace('-', '−')}</strong>
        <button type="button" aria-label={`${libelle} : un de plus`} aria-disabled={valeur >= max} onClick={() => (valeur < max ? onChange(valeur + 1) : undefined)}>
          +
        </button>
      </div>
    </div>
  )
}

/**
 * Garder le focus quand le bouton touché disparaît (24/12).
 *
 * Poser un morceau de phrase le retire de la liste ; résoudre une équation
 * retire les gestes. Le focus retombait alors sur la page entière : au
 * lecteur d'écran, l'élève repartait du haut, et retraversait la barre et le
 * menu à chaque morceau. Le geste dit donc où le focus doit aller ensuite,
 * et il y est posé une fois l'écran redessiné.
 */
export function useFocusApres() {
  const cible = useRef<(() => HTMLElement | null | undefined) | null>(null)
  useEffect(() => {
    const viser = cible.current
    if (!viser) return
    cible.current = null
    viser()?.focus()
  })
  return (viser: () => HTMLElement | null | undefined) => {
    cible.current = viser
  }
}

/**
 * La position d'un pointeur dans le repère d'un dessin, quelle que soit sa
 * taille à l'écran : la scène est plus basse sur un téléphone, et le dessin
 * s'y centre avec des marges que seul le navigateur connaît.
 */
export function dansLeDessin(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } | null {
  const matrice = svg.getScreenCTM()
  if (!matrice) return null
  const point = svg.createSVGPoint()
  point.x = clientX
  point.y = clientY
  const local = point.matrixTransform(matrice.inverse())
  return { x: local.x, y: local.y }
}
