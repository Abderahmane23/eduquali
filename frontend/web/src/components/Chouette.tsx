import { Children, type ReactNode } from 'react'

import { typographie } from '../lib/typographie'

/**
 * La chouette d'EduQuali (21/12, choisie par le propriétaire).
 *
 * Dessinée en SVG et animée en CSS, sans Rive : elle flotte, cligne des yeux
 * et change d'expression selon le moment. Treize poses :
 *
 *   * `bonjour`   : l'accueil, les yeux ouverts ;
 *   * `salue`     : le retour après une absence, une aile qui fait signe ;
 *   * `bravo`     : une réussite, les ailes levées ;
 *   * `fete`      : une grande réussite, la médaille et les cotillons ;
 *   * `courage`   : un résultat sous la moyenne, un clin d'œil ;
 *   * `reflechit` : l'assistant qui écrit, une aile au menton ;
 *   * `lit`       : un badge à venir, un cours, le livre ouvert ;
 *   * `dort`      : rien encore, les yeux fermés ;
 *   * `montre`    : un premier pas, l'aile tendue vers le geste à faire ;
 *   * `cherche`   : une page ou une recherche sans résultat, la loupe ;
 *   * `oups`      : un écran qui n'a pas pu s'afficher, l'air désolé ;
 *   * `chrono`    : avant une épreuve minutée, le chronomètre ;
 *   * `ecoute`    : un cours en direct, le casque sur les oreilles.
 *
 * Elle est décorative : le texte à côté dit tout (`aria-hidden`).
 */
export type PoseDeChouette =
  | 'bonjour'
  | 'salue'
  | 'bravo'
  | 'fete'
  | 'courage'
  | 'reflechit'
  | 'lit'
  | 'dort'
  | 'montre'
  | 'cherche'
  | 'oups'
  | 'chrono'
  | 'ecoute'

const ENCRE = '#1e1a3a'
const AILE = '#2a2196'
const VIOLETTE = '#3a2fc9'
const SURLIGNEUR = '#ffe066'

/** Les ailes, selon la pose. */
function Ailes({ pose }: { pose: PoseDeChouette }) {
  const repos = (cx: number, sens: 1 | -1) => (
    <ellipse cx={cx} cy="124" rx="12" ry="28" fill={AILE} transform={`rotate(${14 * sens} ${cx} 124)`} />
  )
  switch (pose) {
    case 'bravo':
    case 'fete':
      return (
        <>
          <ellipse cx="40" cy="86" rx="12" ry="28" fill={AILE} transform="rotate(-38 40 86)" />
          <ellipse cx="160" cy="86" rx="12" ry="28" fill={AILE} transform="rotate(38 160 86)" />
        </>
      )
    case 'courage':
      return (
        <>
          {repos(46, 1)}
          <ellipse cx="162" cy="96" rx="12" ry="28" fill={AILE} transform="rotate(30 162 96)" />
        </>
      )
    case 'salue':
      return (
        <>
          {repos(46, 1)}
          <g className="chouette__signe">
            <ellipse cx="164" cy="80" rx="12" ry="28" fill={AILE} transform="rotate(42 164 80)" />
          </g>
        </>
      )
    case 'reflechit':
      return (
        <>
          {repos(46, 1)}
          <ellipse cx="128" cy="130" rx="11" ry="26" fill={AILE} transform="rotate(-58 128 130)" />
        </>
      )
    case 'montre':
      // L'aile tendue vers la droite, là où se trouve la bulle ou le bouton.
      return (
        <>
          {repos(46, 1)}
          <g className="chouette__pointe">
            <ellipse cx="168" cy="120" rx="12" ry="30" fill={AILE} transform="rotate(-64 168 120)" />
          </g>
        </>
      )
    case 'cherche':
      // L'aile qui tient le manche de la loupe.
      return (
        <>
          {repos(46, 1)}
          <ellipse cx="160" cy="138" rx="11" ry="24" fill={AILE} transform="rotate(-30 160 138)" />
        </>
      )
    case 'oups':
      // Les ailes écartées, basses : « désolée ».
      return (
        <>
          <ellipse cx="36" cy="134" rx="12" ry="28" fill={AILE} transform="rotate(42 36 134)" />
          <ellipse cx="164" cy="134" rx="12" ry="28" fill={AILE} transform="rotate(-42 164 134)" />
        </>
      )
    case 'lit':
    case 'chrono':
      // Les ailes tiennent l'objet, devant le corps : voir `Objet`.
      return null
    default:
      return (
        <>
          {repos(46, 1)}
          {repos(154, -1)}
        </>
      )
  }
}

/** Les yeux, selon la pose. */
function Yeux({ pose }: { pose: PoseDeChouette }) {
  const pupilles = (dx: number, dy: number, r = 9): ReactNode => (
    <g className="chouette__yeux">
      <circle cx={80 + dx} cy={96 + dy} r={r} fill={ENCRE} />
      <circle cx={83 + dx} cy={92 + dy} r={r / 3} fill="#fff" />
      <circle cx={124 + dx} cy={96 + dy} r={r} fill={ENCRE} />
      <circle cx={127 + dx} cy={92 + dy} r={r / 3} fill="#fff" />
    </g>
  )
  const trait = { stroke: ENCRE, strokeWidth: 6, fill: 'none', strokeLinecap: 'round' as const }
  switch (pose) {
    case 'bravo':
    case 'salue':
    case 'fete':
      return <path d="M66 98q12-14 24 0M110 98q12-14 24 0" {...trait} />
    case 'courage':
      return (
        <>
          <circle cx="81" cy="94" r="9" fill={ENCRE} />
          <circle cx="84" cy="90" r="3" fill="#fff" />
          <path d="M110 96q12 9 24 0" {...trait} />
        </>
      )
    case 'dort':
      return <path d="M66 94q12 9 24 0M110 94q12 9 24 0" {...trait} />
    case 'reflechit':
      return pupilles(4, -6)
    case 'lit':
    case 'chrono':
      return pupilles(0, 6)
    case 'montre':
      return pupilles(6, 3)
    case 'ecoute':
      return pupilles(-3, -3)
    case 'cherche':
      // L'œil derrière la loupe paraît plus gros.
      return (
        <g className="chouette__yeux">
          <circle cx="84" cy="96" r="9" fill={ENCRE} />
          <circle cx="87" cy="92" r="3" fill="#fff" />
          <circle cx="124" cy="95" r="14" fill={ENCRE} />
          <circle cx="129" cy="89" r="4.5" fill="#fff" />
        </g>
      )
    case 'oups':
      // De petites pupilles baissées, et des sourcils inquiets.
      return (
        <>
          {pupilles(0, 5, 6.5)}
          <path d="M62 80l26-9M138 80l-26-9" stroke={ENCRE} strokeWidth="5" fill="none" strokeLinecap="round" />
        </>
      )
    default:
      return pupilles(0, 0)
  }
}

/** Ce que la chouette tient ou porte : le livre, la loupe, le chronomètre… */
function Objet({ pose }: { pose: PoseDeChouette }) {
  switch (pose) {
    case 'lit':
      return (
        <g>
          <path d="M58 138l42 8 42-8v30l-42 8-42-8z" fill={SURLIGNEUR} stroke={ENCRE} strokeWidth="3" strokeLinejoin="round" />
          <path d="M100 146v30" stroke={ENCRE} strokeWidth="3" />
          <ellipse cx="56" cy="150" rx="10" ry="16" fill={AILE} />
          <ellipse cx="144" cy="150" rx="10" ry="16" fill={AILE} />
        </g>
      )
    case 'cherche':
      return (
        <g>
          <circle cx="124" cy="94" r="25" fill="rgba(255,255,255,.3)" stroke={ENCRE} strokeWidth="6" />
          <path d="M142 112l19 21" stroke={ENCRE} strokeWidth="8" strokeLinecap="round" />
        </g>
      )
    case 'chrono':
      return (
        <g>
          <rect x="95" y="121" width="10" height="9" rx="2" fill={ENCRE} />
          <circle cx="100" cy="152" r="23" fill="#fff" stroke={ENCRE} strokeWidth="4" />
          <path d="M100 133v5M100 166v5M81 152h5M114 152h5" stroke={ENCRE} strokeWidth="2.5" strokeLinecap="round" />
          <path className="chouette__aiguille" d="M100 152V137" stroke="#ce2d3b" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="100" cy="152" r="3" fill={ENCRE} />
          <ellipse cx="72" cy="154" rx="10" ry="17" fill={AILE} transform="rotate(18 72 154)" />
          <ellipse cx="128" cy="154" rx="10" ry="17" fill={AILE} transform="rotate(-18 128 154)" />
        </g>
      )
    case 'fete':
      return (
        <g>
          <path d="M91 120l9 14 9-14" stroke="#ce2d3b" strokeWidth="6" fill="none" strokeLinejoin="round" />
          <circle cx="100" cy="144" r="13" fill="#f2bd1d" stroke="#9a7200" strokeWidth="3" />
          <path d="M100 136l2.4 5 5.4.6-4 3.8 1.1 5.4-4.9-2.8-4.9 2.8 1.1-5.4-4-3.8 5.4-.6z" fill="#fff" />
        </g>
      )
    case 'oups':
      return (
        <path
          className="chouette__goutte"
          d="M160 54q9 13 0 20q-9-7 0-20z"
          fill="#8fdcec"
          stroke={ENCRE}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )
    default:
      return null
  }
}

/** Le casque d'écoute : l'arceau passe sous la toque, les coques sur les côtés. */
function Casque() {
  return (
    <g>
      <path d="M48 94C48 46 152 46 152 94" fill="none" stroke={ENCRE} strokeWidth="6" strokeLinecap="round" />
      <rect x="36" y="80" width="19" height="34" rx="9" fill={SURLIGNEUR} stroke={ENCRE} strokeWidth="3" />
      <rect x="145" y="80" width="19" height="34" rx="9" fill={SURLIGNEUR} stroke={ENCRE} strokeWidth="3" />
    </g>
  )
}

export function Chouette({
  pose = 'bonjour',
  taille = 96,
}: {
  pose?: PoseDeChouette
  taille?: number
}) {
  return (
    <svg
      className={`chouette chouette--${pose}`}
      width={taille}
      height={taille}
      viewBox="0 0 200 200"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="100" cy="190" rx="46" ry="7" fill="rgba(30,26,58,.14)" />
      {/* `key` : changer de pose rejoue le saut du bravo. */}
      <g className="chouette__corps" key={pose}>
        <ellipse cx="84" cy="180" rx="11" ry="5" fill={SURLIGNEUR} />
        <ellipse cx="116" cy="180" rx="11" ry="5" fill={SURLIGNEUR} />
        <Ailes pose={pose} />
        <path
          d="M100 42C140 42 158 74 158 112C158 152 132 178 100 178C68 178 42 152 42 112C42 74 60 42 100 42Z"
          fill={VIOLETTE}
        />
        <ellipse cx="100" cy="134" rx="36" ry="38" fill="#ece9fb" />
        <path d="M86 124q6 6 12 0M102 124q6 6 12 0M94 140q6 6 12 0" stroke="#c4bfff" strokeWidth="3" fill="none" strokeLinecap="round" />
        {pose === 'ecoute' ? <Casque /> : null}
        <circle cx="78" cy="94" r="22" fill="#fff" />
        <circle cx="122" cy="94" r="22" fill="#fff" />
        <Yeux pose={pose} />
        <path d="M91 110h18l-9 14z" fill={SURLIGNEUR} stroke="#d9b400" strokeWidth="2" strokeLinejoin="round" />
        <Objet pose={pose} />
        {/* La toque du diplôme. */}
        <g transform={pose === 'dort' ? 'rotate(-12 100 34)' : undefined}>
          <path d="M82 38v10q18 8 36 0V38" fill={ENCRE} />
          <path d="M100 20l40 13-40 13-40-13z" fill={ENCRE} />
          <path d="M100 33l32 9v16" stroke={SURLIGNEUR} strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="132" cy="61" r="4.5" fill={SURLIGNEUR} />
        </g>
      </g>
      {pose === 'dort' ? (
        <g className="chouette__z" fill={VIOLETTE} fontFamily="Gabarito, system-ui, sans-serif" fontWeight="800">
          <text x="150" y="44" fontSize="22">z</text>
          <text x="166" y="24" fontSize="28">Z</text>
        </g>
      ) : null}
      {pose === 'reflechit' ? (
        <g className="chouette__points" fill={VIOLETTE}>
          <circle cx="158" cy="40" r="5" />
          <circle cx="174" cy="40" r="5" />
          <circle cx="190" cy="40" r="5" />
        </g>
      ) : null}
      {pose === 'ecoute' ? (
        <path
          className="chouette__ondes"
          d="M172 86q7 11 0 22M183 78q12 19 0 38"
          stroke={VIOLETTE}
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
      ) : null}
      {pose === 'fete' ? (
        <g className="chouette__cotillons">
          <rect x="24" y="34" width="9" height="5" rx="1.5" fill={SURLIGNEUR} transform="rotate(-24 28 36)" />
          <rect x="44" y="12" width="9" height="5" rx="1.5" fill="#ce2d3b" transform="rotate(32 48 14)" />
          <circle cx="158" cy="14" r="4" fill="#1e7a4c" />
          <rect x="170" y="40" width="9" height="5" rx="1.5" fill={VIOLETTE} transform="rotate(18 174 42)" />
          <circle cx="18" cy="78" r="4" fill="#ce2d3b" />
          <rect x="178" y="82" width="9" height="5" rx="1.5" fill={SURLIGNEUR} transform="rotate(-36 182 84)" />
        </g>
      ) : null}
    </svg>
  )
}

/**
 * La chouette qui parle : la mascotte et sa bulle. Une phrase à la fois,
 * vraie et courte ; rien quand il n'y a rien à dire.
 */
export function MotDeChouette({
  pose,
  children,
  action,
}: {
  pose: PoseDeChouette
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="mot-chouette" role="status">
      <Chouette pose={pose} taille={72} />
      <div className="mot-chouette__bulle">
        {/* Les espaces insécables : une bulle étroite coupait après « et avant « : ». */}
        <p>{Children.map(children, (enfant) => (typeof enfant === 'string' ? typographie(enfant) : enfant))}</p>
        {action}
      </div>
    </div>
  )
}
