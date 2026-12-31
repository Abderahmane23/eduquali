import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'
import { Link, useLocation } from 'react-router-dom'

/**
 * La navigation du site public : cinq entrées au plus (23/12).
 *
 * Il y en avait six, côte à côte. À 840 px la page débordait de 86 px, à
 * 1 024 px l'enseigne se réduisait à « E… », et sur un téléphone les liens
 * prenaient deux rangées pleines. Le propriétaire a fixé la règle : cinq
 * onglets, et ce qui se ressemble sous une liste. « Activités » ouvre donc
 * les laboratoires et les Olympiades — deux choses qu'on fait, là où les
 * trois premières entrées disent à qui la page parle.
 *
 * Les trois portes (18/12) restent en tête. « Élèves et parents » mène à un
 * choix ; les deux pages gardent leur adresse et allument la même porte.
 * « Professeurs » est la première page (`/`, 19/12) — `/professeurs` est la
 * liste publique.
 */
type Lien = {
  libelle: string
  chemin: string
  /** Les pages qui allument aussi ce lien. */
  aussi: readonly string[]
}

type Groupe = { libelle: string; liens: readonly Lien[] }

export const ONGLETS_AU_PLUS = 5

export const MENU_DU_SITE: readonly (Lien | Groupe)[] = [
  /*
   * Les cabinets de formation et les écoles d'abord (31/12) : le site les
   * sert en premier. L'enseigne mène à l'accueil, qui leur parle à tous deux.
   */
  { libelle: 'Cabinets', chemin: '/cabinets', aussi: [] },
  { libelle: 'Écoles', chemin: '/ecoles', aussi: [] },
  // Toutes les fonctions sur une page (28/12, soir).
  { libelle: 'Fonctionnalités', chemin: '/fonctionnalites', aussi: [] },
  // Les tarifs, visibles (18/12) : c'est la question qu'on se pose avant
  // de s'inscrire.
  { libelle: 'Tarifs', chemin: '/tarifs', aussi: [] },
  /*
   * Les élèves et les professeurs gardent leur page (31/12), sous une liste :
   * ils ne sont plus les premiers lecteurs du site.
   */
  {
    libelle: 'Professeurs et élèves',
    liens: [
      { libelle: 'Professeurs', chemin: '/enseignants', aussi: ['/enseigner'] },
      { libelle: 'Élèves', chemin: '/eleves', aussi: ['/eleves-et-parents'] },
      { libelle: 'Parents', chemin: '/parents', aussi: [] },
      { libelle: 'Laboratoires', chemin: '/laboratoires', aussi: [] },
      { libelle: 'Olympiades', chemin: '/olympiades', aussi: [] },
    ],
  },
]

/** Toutes les pages du menu, à plat : celles des listes comprises. */
export const LIENS_DU_SITE: readonly Lien[] = MENU_DU_SITE.flatMap((entree) =>
  'liens' in entree ? entree.liens : [entree],
)

const ouverte = (lien: Lien, pathname: string) => pathname === lien.chemin || lien.aussi.includes(pathname)

export function LiensDuSite({
  className,
  lienClassName,
  aPlat = false,
}: {
  className: string
  lienClassName: string
  /** Dans le menu d'un petit écran : les pages d'une liste se lisent sans l'ouvrir. */
  aPlat?: boolean
}) {
  const { pathname } = useLocation()
  return (
    <nav className={className} aria-label="Pages du site">
      {/* Dans le menu d'un téléphone, les trois profils sous un petit titre (27/12),
          comme les rubriques groupées des applications qu'on connaît. */}
      {aPlat ? <p className="etiquette site-pages__titre">Pour qui</p> : null}
      {MENU_DU_SITE.map((entree) =>
        'liens' in entree ? (
          aPlat ? (
            <PagesAPlat key={entree.libelle} groupe={entree} lienClassName={lienClassName} pathname={pathname} />
          ) : (
            <ListeDePages key={entree.libelle} groupe={entree} lienClassName={lienClassName} pathname={pathname} />
          )
        ) : (
          <Link
            key={entree.chemin}
            to={entree.chemin}
            className={lienClassName}
            aria-current={ouverte(entree, pathname) ? 'page' : undefined}
          >
            {entree.libelle}
          </Link>
        ),
      )}
    </nav>
  )
}

/**
 * Ce qui s'ouvre se referme seul : par Échap (le focus revient au bouton),
 * par un clic ailleurs, et dès qu'une page s'ouvre. La liste « Activités »
 * et le menu des petits écrans suivent la même règle.
 */
export function useSeRefermer(
  ouvert: boolean,
  fermer: () => void,
  racine: RefObject<HTMLElement | null>,
  bouton: RefObject<HTMLElement | null>,
  pathname: string,
) {
  useEffect(() => fermer(), [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ouvert) return
    const ailleurs = (evenement: PointerEvent) => {
      if (!racine.current?.contains(evenement.target as Node)) fermer()
    }
    const touche = (evenement: KeyboardEvent) => {
      if (evenement.key !== 'Escape') return
      fermer()
      bouton.current?.focus()
    }
    document.addEventListener('pointerdown', ailleurs)
    document.addEventListener('keydown', touche)
    return () => {
      document.removeEventListener('pointerdown', ailleurs)
      document.removeEventListener('keydown', touche)
    }
  }, [ouvert]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Les pages d'une liste, sous son nom : le menu des petits écrans. */
function PagesAPlat({
  groupe,
  lienClassName,
  pathname,
}: {
  groupe: Groupe
  lienClassName: string
  pathname: string
}) {
  const id = useId()
  return (
    <div className="site-pages" role="group" aria-labelledby={id}>
      <p className="etiquette site-pages__titre" id={id}>
        {groupe.libelle}
      </p>
      <div className="site-pages__liens">
        {groupe.liens.map((lien) => (
          <Link
            key={lien.chemin}
            to={lien.chemin}
            className={lienClassName}
            aria-current={ouverte(lien, pathname) ? 'page' : undefined}
          >
            {lien.libelle}
          </Link>
        ))}
      </div>
    </div>
  )
}

/**
 * Une entrée qui ouvre une liste de pages.
 *
 * Un bouton, pas un lien : il n'y a pas de page « Activités ». La liste
 * s'ouvre au clic et non au survol, pour se comporter de la même façon au
 * doigt, à la souris et au clavier. Elle se referme par Échap (le focus
 * revient au bouton), par un clic ailleurs, en quittant le groupe au
 * clavier, et dès qu'une page s'ouvre.
 */
function ListeDePages({
  groupe,
  lienClassName,
  pathname,
}: {
  groupe: Groupe
  lienClassName: string
  pathname: string
}) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  const racine = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const dedans = groupe.liens.some((lien) => ouverte(lien, pathname))

  useSeRefermer(ouvert, () => setOuvert(false), racine, bouton, pathname)

  return (
    <div
      className="site-groupe"
      ref={racine}
      onBlur={(evenement) => {
        // Seulement quand le focus va AILLEURS. Sans destination connue
        // (Safari ne donne pas le focus à un lien cliqué), fermer ici
        // cacherait le lien avant que le clic n'arrive.
        const vers = evenement.relatedTarget
        if (vers && !evenement.currentTarget.contains(vers)) setOuvert(false)
      }}
    >
      <button
        ref={bouton}
        type="button"
        className={`${lienClassName} site-groupe__bouton${dedans ? ' site-groupe__bouton--ici' : ''}`}
        aria-expanded={ouvert}
        aria-controls={id}
        onClick={() => setOuvert((etat) => !etat)}
      >
        {groupe.libelle}
        <CaretDown size={14} weight="bold" aria-hidden />
      </button>
      <ul className="site-groupe__liste" id={id} hidden={!ouvert}>
        {groupe.liens.map((lien) => (
          <li key={lien.chemin}>
            <Link
              to={lien.chemin}
              className="site-groupe__lien"
              aria-current={ouverte(lien, pathname) ? 'page' : undefined}
              onClick={() => setOuvert(false)}
            >
              {lien.libelle}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
