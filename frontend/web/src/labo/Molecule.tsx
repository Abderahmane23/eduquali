import type { CSSProperties } from 'react'

import { cadreDe, ELEMENTS, melange, modeleDe, type Element } from './molecules'

/**
 * Le dessin des molécules, de la flèche et des balances du labo de chimie
 * (21/12).
 *
 * Les boules sont ombrées par un dégradé SVG : c'est le relief d'un objet,
 * pas un fond de décor (ce que la charte refuse, c'est le dégradé de fond).
 * Tout est décoratif (`aria-hidden`) : les nombres d'atomes se lisent dans le
 * tableau réservé aux lecteurs d'écran, et dans les boutons + et −.
 */

const ENCRE = '#1e1a3a'

/** Les ombrages des atomes, définis une fois pour toute la scène. */
export function DefsDesAtomes() {
  return (
    <svg className="molecule-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {(Object.keys(ELEMENTS) as Element[]).map((el) => {
          const c = ELEMENTS[el].couleur
          return (
            <radialGradient key={el} id={`atome-${el}`} cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor={melange(c, '#ffffff', 0.6)} />
              <stop offset="50%" stopColor={c} />
              <stop offset="100%" stopColor={melange(c, '#000000', 0.32)} />
            </radialGradient>
          )
        })}
      </defs>
    </svg>
  )
}

/** Une boule : son ombrage, son reflet, et son symbole quand il se lit. */
function Boule({ el, x, y, symbole }: { el: Element; x: number; y: number; symbole: boolean }) {
  const e = ELEMENTS[el]
  const r = e.rayon
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={`url(#atome-${el})`} stroke={melange(e.couleur, '#000000', 0.45)} strokeWidth="1" />
      <ellipse
        className="molecule__reflet"
        cx={x - r * 0.32}
        cy={y - r * 0.4}
        rx={r * 0.3}
        ry={r * 0.17}
        fill="#ffffff"
        opacity="0.6"
        transform={`rotate(-32 ${x - r * 0.32} ${y - r * 0.4})`}
      />
      {symbole ? (
        <text
          x={x}
          y={y}
          dy="0.36em"
          textAnchor="middle"
          fontSize={r * 0.92}
          fontWeight="800"
          fill={e.clair ? ENCRE : '#ffffff'}
        >
          {el}
        </text>
      ) : null}
    </g>
  )
}

/** Les écarts des bâtons d'une liaison simple, double ou triple. */
const BATONS: Record<1 | 2 | 3, { ecarts: number[]; epaisseur: number }> = {
  1: { ecarts: [0], epaisseur: 5 },
  2: { ecarts: [-3.4, 3.4], epaisseur: 3.4 },
  3: { ecarts: [-5.2, 0, 5.2], epaisseur: 2.8 },
}

/**
 * Une molécule en boules et bâtons, à sa vraie géométrie.
 *
 * `rang` décale son mouvement : deux molécules voisines ne bougent jamais
 * ensemble. `echelle` la réduit quand le plateau se remplit ; sous 0,8, les
 * symboles ne se liraient plus et ne sont pas écrits.
 */
export function Molecule({ formule, echelle = 1, rang = 0 }: { formule: string; echelle?: number; rang?: number }) {
  const m = modeleDe(formule)
  if (!m) return null
  const cadre = cadreDe(m)
  const symbole = echelle >= 0.8
  return (
    <svg
      className={`molecule molecule--${m.etat}`}
      width={cadre.largeur * echelle}
      height={cadre.hauteur * echelle}
      viewBox={`${cadre.x} ${cadre.y} ${cadre.largeur} ${cadre.hauteur}`}
      aria-hidden="true"
      focusable="false"
      style={{ '--rang': rang } as CSSProperties}
    >
      <g className="molecule__corps">
        {m.liaisons.map(([a, b, ordre], k) => {
          if (ordre === 0) return null
          const p = m.atomes[a]!
          const q = m.atomes[b]!
          const longueur = Math.hypot(q.x - p.x, q.y - p.y) || 1
          // La normale au bâton : les liaisons doubles et triples s'écartent le long d'elle.
          const nx = -(q.y - p.y) / longueur
          const ny = (q.x - p.x) / longueur
          const { ecarts, epaisseur } = BATONS[ordre]
          return ecarts.map((ecart) => (
            <line
              key={`${k}-${ecart}`}
              className="molecule__baton"
              x1={p.x + nx * ecart}
              y1={p.y + ny * ecart}
              x2={q.x + nx * ecart}
              y2={q.y + ny * ecart}
              strokeWidth={epaisseur}
            />
          ))
        })}
        {m.atomes.map((a, k) => (
          <Boule key={k} el={a.el} x={a.x} y={a.y} symbole={symbole} />
        ))}
      </g>
    </svg>
  )
}

/** La flèche de la réaction : elle se met à couler quand l'équation est équilibrée. */
export function FlecheDeReaction({ ok }: { ok: boolean }) {
  return (
    <svg
      className={`fleche-reaction${ok ? ' fleche-reaction--ok' : ''}`}
      width="48"
      height="24"
      viewBox="0 0 48 24"
      aria-hidden="true"
      focusable="false"
    >
      <path className="fleche-reaction__trait" d="M3 12H38" />
      <path className="fleche-reaction__pointe" d="M32 5l9 7-9 7" />
    </svg>
  )
}

/**
 * Une balance par élément : les atomes des réactifs à gauche, ceux des
 * produits à droite. Le fléau penche du côté le plus lourd, et se met
 * d'aplomb quand l'élément est équilibré. Équilibrer, c'est cela.
 */
export function BalancesDesAtomes({
  symboles,
  gauche,
  droite,
}: {
  symboles: string[]
  gauche: Record<string, number>
  droite: Record<string, number>
}) {
  return (
    <div className="balances" aria-hidden="true">
      {symboles.map((s) => {
        const g = gauche[s] ?? 0
        const d = droite[s] ?? 0
        const egale = g === d
        // Cinq degrés par atome d'écart, seize au plus : le côté lourd descend.
        const angle = Math.max(-16, Math.min(16, (d - g) * 5))
        const e = ELEMENTS[s as Element]
        return (
          <div key={s} className={`balance${egale ? ' balance--egale' : ''}`}>
            <svg className="balance__dessin" viewBox="0 0 120 76" focusable="false">
              <path className="balance__pied" d="M60 30L49 66H71Z" />
              <path className="balance__socle" d="M38 66H82" />
              <g className="balance__fleau" style={{ transform: `rotate(${angle}deg)` }}>
                <path className="balance__barre" d="M14 30H106" />
                <path className="balance__plateau" d="M2 31q12 13 24 0Z" />
                <path className="balance__plateau" d="M94 31q12 13 24 0Z" />
              </g>
              <circle cx="60" cy="30" r="10" fill={`url(#atome-${s})`} stroke={e ? melange(e.couleur, '#000000', 0.45) : ENCRE} strokeWidth="1" />
              <text x="60" y="30" dy="0.36em" textAnchor="middle" fontSize="9.5" fontWeight="800" fill={e?.clair === false ? '#ffffff' : ENCRE}>
                {s}
              </text>
              <text className="balance__nombre" x="14" y="72" textAnchor="middle">{g}</text>
              <text className="balance__nombre" x="106" y="72" textAnchor="middle">{d}</text>
              {egale ? <path className="balance__coche" d="M54 56l4.5 4.5 8.5-9" /> : null}
            </svg>
            <span className="balance__nom">{e?.nom ?? s}</span>
          </div>
        )
      })}
    </div>
  )
}
