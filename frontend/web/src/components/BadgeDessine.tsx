import { PICTOGRAMMES, type Pictogramme } from './pictogrammes'

/**
 * Les badges d'EduQuali, dessinés (20/12).
 *
 * Demande du propriétaire : un badge doit montrer l'activité qu'il
 * récompense, pas une médaille générique. Une forme commune — l'hexagone
 * d'une médaille —, une couleur par famille d'activité (séances, quiz,
 * série, examens, questions du jour), le pictogramme de l'activité, et le
 * nombre à atteindre quand il y en a un. Pas encore obtenu : la même forme,
 * en gris, pour que l'élève voie ce qui l'attend.
 */
interface Dessin {
  pictogramme: Pictogramme
  fond: string
  trait: string
  nombre?: string
}

const DESSINS: Record<string, Dessin> = {
  'premiere-seance': { pictogramme: 'MonitorPlay', fond: 'var(--violette)', trait: 'var(--sur-violette)' },
  'cinq-seances': { pictogramme: 'Broadcast', fond: 'var(--violette)', trait: 'var(--sur-violette)', nombre: '5' },
  'premier-quiz': { pictogramme: 'ClipboardText', fond: 'var(--vert)', trait: '#ffffff' },
  'dix-quiz': { pictogramme: 'ListChecks', fond: 'var(--vert)', trait: '#ffffff', nombre: '10' },
  'quatre-semaines': { pictogramme: 'Fire', fond: 'var(--rouge)', trait: 'var(--sur-rouge)', nombre: '4' },
  'premier-examen': { pictogramme: 'Exam', fond: 'var(--surligneur)', trait: 'var(--sur-surligneur)' },
  'moyenne-examen': { pictogramme: 'SealCheck', fond: 'var(--surligneur)', trait: 'var(--sur-surligneur)', nombre: '10' },
  'sept-questions': { pictogramme: 'Lightbulb', fond: 'var(--violette-fonce)', trait: 'var(--sur-violette)', nombre: '7' },
}

/** L'hexagone de la médaille, sur une grille de 64. */
const HEXAGONE = '32,4 56,18 56,46 32,60 8,46 8,18'

export function BadgeDessine({
  id,
  obtenu,
  taille = 48,
}: {
  id: string
  obtenu: boolean
  taille?: number
}) {
  const dessin = DESSINS[id] ?? { pictogramme: 'SealCheck' as const, fond: 'var(--violette)', trait: '#ffffff' }
  const fond = obtenu ? dessin.fond : 'var(--filet)'
  const trait = obtenu ? dessin.trait : 'var(--crayon)'
  return (
    <svg
      className={`badge-dessine${obtenu ? '' : ' badge-dessine--a-venir'}`}
      width={taille}
      height={taille}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <polygon points={HEXAGONE} fill={fond} stroke={fond} strokeWidth="6" strokeLinejoin="round" />
      <g transform="translate(18 17) scale(0.109)" fill={trait}>
        {PICTOGRAMMES[dessin.pictogramme].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {dessin.nombre ? (
        <g>
          <circle cx="50" cy="50" r="11" fill="var(--feuille)" stroke={obtenu ? dessin.fond : 'var(--crayon)'} strokeWidth="2.5" />
          <text
            x="50"
            y="54"
            textAnchor="middle"
            fontSize={dessin.nombre.length > 1 ? 10 : 12}
            fontWeight="800"
            fill={obtenu ? 'var(--encre)' : 'var(--crayon)'}
          >
            {dessin.nombre}
          </text>
        </g>
      ) : null}
    </svg>
  )
}
