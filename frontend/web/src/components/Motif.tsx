/**
 * L'image d'une matière (27/12, les nouveaux tableaux de bord).
 *
 * Un cours sans miniature montrait une tuile violette avec le signe
 * « lecture » : trois cours de suite faisaient trois rectangles identiques,
 * et l'accueil se lisait comme une liste de boutons. Chaque matière a
 * maintenant son dessin — une courbe au tableau pour les mathématiques, un
 * atome pour la physique, une fiole pour la chimie — dans les couleurs de la
 * charte, posées par leurs jetons pour suivre le thème.
 *
 * Toujours en 16:9 ; le dessin est coupé, jamais déformé, quand la place est
 * carrée (la tuile d'une ligne de liste).
 */
export type Matiere =
  | 'maths'
  | 'physique'
  | 'chimie'
  | 'histoire'
  | 'langues'
  | 'francais'
  | 'svt'
  | 'autre'

/** « Mathématiques », « Physique-chimie », « SVT » : la famille de dessin. */
export function matiereDe(sujet?: string | null): Matiere {
  const s = (sujet ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (s.includes('math')) return 'maths'
  if (s.includes('phys')) return 'physique'
  if (s.includes('chim')) return 'chimie'
  if (s.includes('hist') || s.includes('geo')) return 'histoire'
  if (/(angl|arab|espagn|allem|langue|chinois)/.test(s)) return 'langues'
  if (/(fran|litt|philo|lettre|lecture)/.test(s)) return 'francais'
  if (/(svt|bio|vie et|science)/.test(s)) return 'svt'
  return 'autre'
}

export function MotifDeMatiere({
  sujet,
  className = 'motif',
}: {
  sujet?: string | null
  className?: string
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 160 90"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {DESSINS[matiereDe(sujet)]}
    </svg>
  )
}

const trait = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const DESSINS: Record<Matiere, JSX.Element> = {
  maths: (
    <>
      <rect width="160" height="90" fill="var(--ardoise)" />
      <path d="M22 74h118M32 82V12" stroke="var(--craie-douce)" strokeWidth="2" {...trait} />
      <path d="M32 72c26-4 46-20 62-36s30-22 46-24" stroke="var(--craie-violette)" strokeWidth="3.5" {...trait} />
      <circle cx="94" cy="36" r="5" fill="var(--surligneur)" />
      <path d="M48 26h20M58 16v20" stroke="var(--craie-douce)" strokeWidth="2.5" {...trait} />
    </>
  ),
  physique: (
    <>
      <rect width="160" height="90" fill="var(--violette-fonce)" />
      <g stroke="var(--craie-violette)" strokeWidth="2.5" {...trait}>
        <ellipse cx="80" cy="45" rx="36" ry="12" />
        <ellipse cx="80" cy="45" rx="36" ry="12" transform="rotate(60 80 45)" />
        <ellipse cx="80" cy="45" rx="36" ry="12" transform="rotate(-60 80 45)" />
      </g>
      <circle cx="80" cy="45" r="6" fill="var(--surligneur)" />
      <circle cx="116" cy="45" r="3.5" fill="var(--sur-violette)" />
    </>
  ),
  chimie: (
    <>
      <rect width="160" height="90" fill="var(--surligneur)" />
      <path
        d="M70 14h20M74 14v20L58 64a6 6 0 0 0 5 9h34a6 6 0 0 0 5-9L86 34V14"
        fill="var(--surligneur-pale)"
        stroke="var(--marque-encre)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M62 56h36l4 8a6 6 0 0 1-5 9H63a6 6 0 0 1-5-9z" fill="var(--marque-violette)" />
      <g stroke="var(--marque-encre)" strokeWidth="2.5" {...trait}>
        <circle cx="116" cy="28" r="6" />
        <circle cx="128" cy="44" r="4" />
        <circle cx="40" cy="36" r="5" />
      </g>
    </>
  ),
  histoire: (
    <>
      <rect width="160" height="90" fill="var(--marque-violette)" />
      <circle cx="124" cy="24" r="12" fill="var(--surligneur)" />
      <g fill="var(--violette-pale)">
        <path d="M42 38h66L75 20z" />
        <rect x="48" y="42" width="7" height="22" />
        <rect x="62" y="42" width="7" height="22" />
        <rect x="76" y="42" width="7" height="22" />
        <rect x="90" y="42" width="7" height="22" />
        <rect x="40" y="66" width="70" height="6" rx="2" />
      </g>
      <rect y="80" width="160" height="10" fill="var(--violette-fonce)" />
    </>
  ),
  langues: (
    <>
      <rect width="160" height="90" fill="var(--violette-pale)" />
      <rect x="30" y="18" width="62" height="32" rx="12" fill="var(--marque-violette)" />
      <path d="M44 50l-6 12 16-12z" fill="var(--marque-violette)" />
      <path d="M42 30h38M42 39h26" stroke="var(--sur-violette)" strokeWidth="3" {...trait} />
      <rect x="72" y="40" width="58" height="30" rx="12" fill="var(--sur-violette)" stroke="var(--marque-violette)" strokeWidth="2.5" />
      <path d="M84 52h34M84 60h20" stroke="var(--marque-violette)" strokeWidth="3" {...trait} />
    </>
  ),
  francais: (
    <>
      <rect width="160" height="90" fill="var(--surligneur-pale)" />
      <rect x="44" y="16" width="72" height="60" rx="6" fill="var(--sur-violette)" stroke="var(--marque-encre)" strokeWidth="2.5" />
      <path d="M56 32h48M56 42h48M56 52h30" stroke="var(--ligne)" strokeWidth="3" {...trait} />
      <path d="m100 70 20-28 6 4-20 28-8 3z" fill="var(--marque-violette)" />
    </>
  ),
  svt: (
    <>
      <rect width="160" height="90" fill="var(--vert-pale)" />
      <path d="M80 78V40" stroke="var(--vert)" strokeWidth="3" {...trait} />
      <path d="M80 52c-18 0-28-10-30-26 18 0 28 10 30 26zM80 44c16 0 26-9 28-24-16 0-26 9-28 24z" fill="var(--vert)" />
      <ellipse cx="80" cy="80" rx="34" ry="5" fill="var(--marque-encre)" opacity="0.12" />
    </>
  ),
  autre: (
    <>
      <rect width="160" height="90" fill="var(--marque-violette)" />
      <path d="M20 70h120M20 58h120M20 46h120M20 34h120" stroke="var(--voile-sur-violette-fort)" strokeWidth="1.5" />
      <circle cx="80" cy="45" r="20" fill="var(--sur-violette)" />
      <path d="M74 35v20l17-10z" fill="var(--marque-violette)" />
    </>
  ),
}
