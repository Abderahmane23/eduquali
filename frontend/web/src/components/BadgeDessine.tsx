import type { NiveauDeBadge } from '../api/server'
import { PICTOGRAMMES, type Pictogramme } from './pictogrammes'

/**
 * Les badges d'EduQuali, dessinés (20/12).
 *
 * Demande du propriétaire : un badge montre l'activité qu'il récompense, et
 * il monte de niveau. La forme est commune (l'hexagone d'une médaille), le
 * pictogramme dit l'activité, la couleur dit le niveau (bronze, argent, or,
 * platine) et la pastille, le nombre atteint. Pas encore obtenu : la même
 * forme, en gris, avec le premier nombre à atteindre.
 */
const PICTOGRAMME: Record<string, Pictogramme> = {
  seances: 'Broadcast',
  quiz: 'ListChecks',
  serie: 'Fire',
  examens: 'Exam',
  note: 'SealCheck',
  questions: 'Lightbulb',
  labo: 'Flask',
}

/** Les couleurs d'un niveau : jetons `--bronze`, `--bronze-anneau`… */
const couleurs = (niveau: NiveauDeBadge | null) =>
  niveau
    ? { fond: `var(--${niveau})`, anneau: `var(--${niveau}-anneau)`, trait: `var(--sur-${niveau})` }
    : { fond: 'var(--filet)', anneau: 'var(--filet)', trait: 'var(--crayon)' }

/** L'hexagone de la médaille, sur une grille de 64. */
const HEXAGONE = '32,4 56,18 56,46 32,60 8,46 8,18'

export function BadgeDessine({
  id,
  niveau,
  nombre,
  taille = 48,
}: {
  id: string
  niveau: NiveauDeBadge | null
  /** Le nombre de la pastille : celui du niveau atteint, ou le premier. */
  nombre?: number
  taille?: number
}) {
  const { fond, anneau, trait } = couleurs(niveau)
  const texte = nombre === undefined ? null : String(nombre)
  return (
    <svg
      className={`badge-dessine${niveau ? '' : ' badge-dessine--a-venir'}`}
      width={taille}
      height={taille}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <polygon points={HEXAGONE} fill={fond} stroke={anneau} strokeWidth="4" strokeLinejoin="round" />
      <g transform="translate(18 17) scale(0.109)" fill={trait}>
        {PICTOGRAMMES[PICTOGRAMME[id] ?? 'SealCheck'].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {texte ? (
        <g>
          <circle cx="50" cy="50" r="11" fill="var(--feuille)" stroke={niveau ? anneau : 'var(--crayon)'} strokeWidth="2.5" />
          <text
            x="50"
            y={texte.length > 2 ? 53 : 54}
            textAnchor="middle"
            fontSize={texte.length > 2 ? 8 : texte.length > 1 ? 10 : 12}
            fontWeight="800"
            fill={niveau ? 'var(--encre)' : 'var(--crayon)'}
          >
            {texte}
          </text>
        </g>
      ) : null}
    </svg>
  )
}
