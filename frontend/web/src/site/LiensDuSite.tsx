import { Link, useLocation } from 'react-router-dom'

/**
 * Les trois portes du site public (18/12).
 *
 * Il y en avait quatre, une par lecteur : « Établissements », « Élèves »,
 * « Parents », « Professeurs ». Une revue l'a dit : un élève et son parent
 * cherchent la même chose — un cours, et la preuve qu'il a été suivi —, et
 * « Enseigner » dit l'action là où « Professeurs » disait seulement qui.
 * « Élèves et parents » mène à un choix ; les deux pages restent à leur
 * adresse, et elles allument la même porte.
 *
 * « Professeurs » est revenu le 19/12, à la demande du propriétaire : trois
 * noms de lecteurs côte à côte se lisent mieux qu'un verbe parmi eux.
 * La page des professeurs est la première (`/`, 19/12) — `/professeurs` est la liste publique.
 */
export const LIENS_DU_SITE: readonly {
  libelle: string
  chemin: string
  /** Les pages qui allument aussi ce lien. */
  aussi: readonly string[]
}[] = [
  // Les professeurs d'abord, et sur la première page (19/12).
  { libelle: 'Professeurs', chemin: '/', aussi: [] },
  { libelle: 'Établissements', chemin: '/ecoles', aussi: [] },
  { libelle: 'Élèves et parents', chemin: '/eleves-et-parents', aussi: ['/eleves', '/parents'] },
  // Les tarifs, visibles (18/12) : les règles et les montants diffèrent
  // selon le lecteur, et c'est la question qu'on se pose avant de s'inscrire.
  // Les Olympiades (20/12) : un atout à part entière, demandé en avant.
  { libelle: 'Olympiades', chemin: '/olympiades', aussi: [] },
  // Les laboratoires (21/12) : on les essaie sans compte.
  { libelle: 'Laboratoires', chemin: '/laboratoires', aussi: [] },
  { libelle: 'Tarifs', chemin: '/tarifs', aussi: [] },
]

export function LiensDuSite({
  className,
  lienClassName,
}: {
  className: string
  lienClassName: string
}) {
  const { pathname } = useLocation()
  return (
    <nav className={className} aria-label="Vous êtes">
      {LIENS_DU_SITE.map((lien) => {
        const ici = pathname === lien.chemin || lien.aussi.includes(pathname)
        return (
          <Link
            key={lien.chemin}
            to={lien.chemin}
            className={lienClassName}
            aria-current={ici ? 'page' : undefined}
          >
            {lien.libelle}
          </Link>
        )
      })}
    </nav>
  )
}
