import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Icon, type IconName } from './ui'
import type { Session } from '../api/types'

/**
 * Le bouton (+) du tableau de bord, et son menu.
 *
 * Demande du propriétaire du 07/12 : « bouton d'ajout (+) sur l'écran
 * principal du dashboard ».
 *
 * --- Ce qu'il y a derrière, et pour qui --------------------------------
 *
 * Trois actions pour un professeur, deux pour une école, **aucune pour un
 * élève** : il ne crée rien. Un (+) posé sur son tableau serait un bouton
 * décoratif, et la charte les refuse — « jamais d'élément décoratif ».
 *
 * Les actions ne sont pas inventées : chacune mène à une route qui existe
 * déjà. `ajout-rapide.test.ts` le vérifie, parce qu'un bouton qui mène à une
 * page inexistante s'affiche très bien.
 */

/**
 * Une action du menu.
 *
 * Le libellé commence par le verbe (27/12, soir) : « Programmer un direct »,
 * « Déposer une vidéo ». « Un cours en direct » ne disait pas ce qui allait se
 * passer en touchant la ligne.
 */
export interface ActionDAjout {
  readonly to: string
  readonly label: string
  readonly icon: IconName
  /** Ce que l'action produit, en trois mots. Jamais une promesse. */
  readonly hint: string
}

/**
 * Ce que chaque rôle peut créer.
 *
 * Déclaré ici et nulle part ailleurs : un second endroit qui liste les mêmes
 * actions finirait par en lister d'autres, et le menu du téléphone ne
 * montrerait plus la même chose que celui du site.
 */
export const ACTIONS_PAR_ROLE: Readonly<
  Partial<Record<Session['role'], readonly ActionDAjout[]>>
> = {
  TEACHER: [
    {
      to: '/direct/nouveau',
      label: 'Programmer un direct',
      icon: 'clock',
      hint: 'À une date, enregistré et revendable',
    },
    {
      to: '/cours/nouveau',
      label: 'Déposer une vidéo',
      icon: 'play',
      hint: 'Un cours en chapitres, au prix que vous fixez',
    },
    {
      to: '/quiz/nouveau',
      label: 'Créer un quiz',
      icon: 'clipboard',
      hint: 'Des questions chronométrées',
    },
    // Où il enseigne, ses classes et ses collègues (28/12).
    {
      to: '/mon-etablissement',
      label: 'Mon établissement',
      icon: 'briefcase',
      hint: 'Mes classes et mes collègues',
    },
  ],
  INSTITUTION: [
    /*
     * « Une offre d'emploi » menait a `/recruter`, qui inscrit un
     * professeur : le libelle et la destination ne parlaient pas de la meme
     * chose. Chacun a maintenant sa ligne, et sa page.
     */
    {
      to: '/offres',
      label: 'Publier une offre d’emploi',
      icon: 'briefcase',
      hint: 'Un poste, et ses candidatures',
    },
    {
      to: '/configuration',
      label: 'Créer une classe',
      icon: 'users',
      hint: 'Des élèves, et leur professeur',
    },
    {
      to: '/recruter',
      label: 'Inscrire un professeur',
      icon: 'diploma',
      hint: 'Son compte, créé pour lui',
    },
  ],
  /*
   * L'élève (19/12) : il ne crée rien, mais la carte « Réviser et découvrir »
   * de son accueil passe dans ce bouton, à la demande du propriétaire. Le
   * menu ouvre ce qu'il vient réviser et découvrir.
   */
  STUDENT: [
    { to: '/cours', label: 'Ouvrir la biblio', icon: 'play', hint: 'Les cours enregistrés' },
    { to: '/quiz', label: 'Faire un quiz', icon: 'clipboard', hint: 'Une minute, des points' },
    { to: '/examens', label: 'Passer un examen blanc', icon: 'check', hint: 'Le BEPC et le BAC, chronométrés' },
    { to: '/professeurs', label: 'Trouver un professeur', icon: 'diploma', hint: 'Par matière et par ville' },
    // Son école, ses classes, ses professeurs et ses groupes (28/12).
    { to: '/mon-ecole', label: 'Mon école', icon: 'briefcase', hint: 'Mes classes, mes professeurs, mes groupes' },
    // La boutique est masquée (20/12) ; elle reviendra ici :
    // { to: '/boutique', label: 'Boutique', icon: 'gift', hint: 'Vos points en forfaits internet' },
  ],
  // ADMIN n'y figure pas : un compte d'exploitation traite des files qu'il
  // n'alimente pas.
}

/** Ce que dit le bouton, quand ce n'est pas « Ajouter ». */
const LIBELLE_PAR_ROLE: Partial<Record<Session['role'], string>> = {
  STUDENT: 'Réviser et découvrir',
}

/**
 * Le bouton flottant, et le menu qui en sort.
 *
 * Rend `null` quand le rôle n'a rien à créer. Pas un bouton grisé : un bouton
 * désactivé promet une action qui arrivera, et celle-ci n'arrivera pas.
 */
export function AjoutRapide({ role }: { role: Session['role'] | undefined }) {
  const navigate = useNavigate()
  const [ouvert, setOuvert] = useState(false)
  const menuId = useId()
  const cadre = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)

  const actions = role ? ACTIONS_PAR_ROLE[role] : undefined

  /*
   * Échap ferme, et un clic à côté aussi.
   *
   * La charte l'exige pour tout ce qui se superpose, et c'est aussi la seule
   * sortie au clavier : sans elle, le menu ouvert retient le focus et il n'y
   * a plus qu'à recharger la page.
   */
  useEffect(() => {
    if (!ouvert) return

    /*
     * Un menu se parcourt aux flèches (18/12) : il se déclarait `menu` et
     * les flèches n'y faisaient rien. Le premier choix prend le focus à
     * l'ouverture, et Échap rend le focus au bouton.
     */
    const choix = () => [
      ...(cadre.current?.querySelectorAll<HTMLButtonElement>('.ajout__item') ?? []),
    ]
    choix()[0]?.focus()
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOuvert(false)
        bouton.current?.focus()
        return
      }
      const liste = choix()
      const ici = liste.indexOf(document.activeElement as HTMLButtonElement)
      const aller = (i: number) => {
        e.preventDefault()
        liste[(i + liste.length) % liste.length]?.focus()
      }
      if (e.key === 'ArrowDown') aller(ici + 1)
      else if (e.key === 'ArrowUp') aller(ici < 0 ? liste.length - 1 : ici - 1)
      else if (e.key === 'Home') aller(0)
      else if (e.key === 'End') aller(liste.length - 1)
    }
    const dehors = (e: MouseEvent) => {
      if (!cadre.current?.contains(e.target as Node)) setOuvert(false)
    }

    document.addEventListener('keydown', touche)
    document.addEventListener('mousedown', dehors)
    return () => {
      document.removeEventListener('keydown', touche)
      document.removeEventListener('mousedown', dehors)
    }
  }, [ouvert])

  if (!actions || actions.length === 0) return null

  return (
    <div className="ajout" ref={cadre}>
      {/*
        Le menu avant le bouton dans le DOM, et placé au-dessus de lui à
        l'écran. C'est l'ordre de lecture : on ouvre le bouton, on lit les
        choix. Placé après, un lecteur d'écran annoncerait le bouton puis
        rien, et il faudrait traverser la page pour revenir aux choix.
      */}
      {ouvert ? (
        <div className="ajout__menu" id={menuId} role="menu">
          {actions.map((action) => (
            <button
              key={action.to}
              type="button"
              role="menuitem"
              className="ajout__item"
              onClick={() => {
                setOuvert(false)
                navigate(action.to)
              }}
            >
              <Icon name={action.icon} size={18} />
              <span className="stack stack--tight">
                <strong>{action.label}</strong>
                {/* Ce que l'action produit, pas ce qu'elle promet. */}
                <span className="faint micro">{action.hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <button
        ref={bouton}
        type="button"
        className="ajout__bouton"
        aria-expanded={ouvert}
        aria-haspopup="menu"
        aria-controls={ouvert ? menuId : undefined}
        /*
          Un libellé, et pas seulement un signe. « + » seul ne se lit pas :
          un lecteur d'écran annonce « plus », qui ne dit ni quoi ni où. La
          charte l'exige — jamais d'information portée par la seule icône.
        */
        aria-label={
          ouvert
            ? 'Fermer le menu'
            : (role ? LIBELLE_PAR_ROLE[role] : undefined) ?? 'Ajouter'
        }
        onClick={() => setOuvert((o) => !o)}
      >
        {/*
          Le même signe, tourné de 45°, et non une croix.

          Il n'y a pas d'icône `x` au jeu de la charte, et c'est une
          chance : un `+` qui pivote en croix dit que c’est le MÊME bouton
          qui s’est ouvert, là où deux icônes différentes laissent croire à
          deux boutons. La rotation est un `transform`, la seule propriété
          que la charte autorise à s’animer.
        */}
        <Icon name='plus' size={24} />
      </button>
    </div>
  )
}
