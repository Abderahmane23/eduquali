import type { ReactNode } from 'react'

/**
 * La chouette d'EduQuali (21/12, choisie par le propriétaire).
 *
 * Dessinée en SVG et animée en CSS, sans Rive : elle flotte, cligne des yeux
 * et change d'expression selon le moment. Sept poses :
 *
 *   * `bonjour`   : l'accueil, les yeux ouverts ;
 *   * `salue`     : le retour après une absence, une aile qui fait signe ;
 *   * `bravo`     : une réussite, les ailes levées ;
 *   * `courage`   : un résultat sous la moyenne, un clin d'œil ;
 *   * `reflechit` : l'assistant qui écrit, une aile au menton ;
 *   * `lit`       : un badge à venir, un cours, le livre ouvert ;
 *   * `dort`      : rien encore, les yeux fermés.
 *
 * Elle est décorative : le texte à côté dit tout (`aria-hidden`).
 */
export type PoseDeChouette =
  | 'bonjour'
  | 'salue'
  | 'bravo'
  | 'courage'
  | 'reflechit'
  | 'lit'
  | 'dort'

const ENCRE = '#1e1a3a'
const AILE = '#2a2196'

/** Les ailes, selon la pose. */
function Ailes({ pose }: { pose: PoseDeChouette }) {
  const repos = (cx: number, sens: 1 | -1) => (
    <ellipse cx={cx} cy="124" rx="12" ry="28" fill={AILE} transform={`rotate(${14 * sens} ${cx} 124)`} />
  )
  switch (pose) {
    case 'bravo':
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
    case 'lit':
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
  const pupilles = (dx: number, dy: number): ReactNode => (
    <g className="chouette__yeux">
      <circle cx={80 + dx} cy={96 + dy} r="9" fill={ENCRE} />
      <circle cx={83 + dx} cy={92 + dy} r="3" fill="#fff" />
      <circle cx={124 + dx} cy={96 + dy} r="9" fill={ENCRE} />
      <circle cx={127 + dx} cy={92 + dy} r="3" fill="#fff" />
    </g>
  )
  const trait = { stroke: ENCRE, strokeWidth: 6, fill: 'none', strokeLinecap: 'round' as const }
  switch (pose) {
    case 'bravo':
    case 'salue':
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
      return pupilles(0, 6)
    default:
      return pupilles(0, 0)
  }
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
        <ellipse cx="84" cy="180" rx="11" ry="5" fill="#ffe066" />
        <ellipse cx="116" cy="180" rx="11" ry="5" fill="#ffe066" />
        <Ailes pose={pose} />
        <path
          d="M100 42C140 42 158 74 158 112C158 152 132 178 100 178C68 178 42 152 42 112C42 74 60 42 100 42Z"
          fill="#3a2fc9"
        />
        <ellipse cx="100" cy="134" rx="36" ry="38" fill="#ece9fb" />
        <path d="M86 124q6 6 12 0M102 124q6 6 12 0M94 140q6 6 12 0" stroke="#c4bfff" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="78" cy="94" r="22" fill="#fff" />
        <circle cx="122" cy="94" r="22" fill="#fff" />
        <Yeux pose={pose} />
        <path d="M91 110h18l-9 14z" fill="#ffe066" stroke="#d9b400" strokeWidth="2" strokeLinejoin="round" />
        {pose === 'lit' ? (
          <g>
            <path d="M58 138l42 8 42-8v30l-42 8-42-8z" fill="#ffe066" stroke={ENCRE} strokeWidth="3" strokeLinejoin="round" />
            <path d="M100 146v30" stroke={ENCRE} strokeWidth="3" />
            <ellipse cx="56" cy="150" rx="10" ry="16" fill={AILE} />
            <ellipse cx="144" cy="150" rx="10" ry="16" fill={AILE} />
          </g>
        ) : null}
        {/* La toque du diplôme. */}
        <g transform={pose === 'dort' ? 'rotate(-12 100 34)' : undefined}>
          <path d="M82 38v10q18 8 36 0V38" fill={ENCRE} />
          <path d="M100 20l40 13-40 13-40-13z" fill={ENCRE} />
          <path d="M100 33l32 9v16" stroke="#ffe066" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="132" cy="61" r="4.5" fill="#ffe066" />
        </g>
      </g>
      {pose === 'dort' ? (
        <g className="chouette__z" fill="#3a2fc9" fontFamily="Gabarito, system-ui, sans-serif" fontWeight="800">
          <text x="150" y="44" fontSize="22">z</text>
          <text x="166" y="24" fontSize="28">Z</text>
        </g>
      ) : null}
      {pose === 'reflechit' ? (
        <g className="chouette__points" fill="#3a2fc9">
          <circle cx="158" cy="40" r="5" />
          <circle cx="174" cy="40" r="5" />
          <circle cx="190" cy="40" r="5" />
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
        <p>{children}</p>
        {action}
      </div>
    </div>
  )
}
