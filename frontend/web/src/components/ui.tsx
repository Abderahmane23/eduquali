import { useEffect, useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { useNavigate } from 'react-router-dom'

/** Primitives d'interface, alignees sur les composants du mobile. */

/**
 * La barre d'un ecran sans rien a annoncer : un titre, un retour.
 *
 * --- Quand l'employer, et quand employer `PageHead` ---------------------
 *
 * `AppBar` est la barre mince d'une vue de detail — une fiche, un
 * formulaire, une erreur. `PageHead` est l'en-tete d'une page qui annonce
 * quelque chose : un titre en grand sur la violette, et ses chiffres.
 *
 * **Jamais les deux sur une meme vue.** Les revenus les empilaient et
 * ecrivaient « Mes revenus » deux fois ; `PageHead` porte desormais le
 * retour, et c'est lui qu'on prend des qu'il y a un chiffre a poser.
 */
export function AppBar({
  title,
  onBack,
  action,
}: {
  title: string
  onBack?: boolean | (() => void)
  action?: ReactNode
}) {
  const navigate = useNavigate()
  // Sans retour, c'est LE titre de la page. Avec, la page en porte un
  // plus bas, et deux `h1` se contrediraient pour un lecteur d'écran.
  const Titre = onBack ? 'span' : 'h1'
  const handleBack =
    typeof onBack === 'function' ? onBack : () => navigate(-1)

  return (
    <header className="appbar">
      {onBack ? (
        <button className="iconbtn" onClick={handleBack} aria-label="Retour">
          <Icon name="back" />
        </button>
      ) : null}
      <Titre className="appbar__title">{title}</Titre>
      <div className="spacer" />
      {action}
    </header>
  )
}

export function Card({
  children,
  onClick,
  accent,
}: {
  children: ReactNode
  onClick?: () => void
  accent?: boolean
}) {
  const className = `card${onClick ? ' card--tap' : ''}${accent ? ' card--accent' : ''}`
  return onClick ? (
    <button type="button" className={className} onClick={onClick}>
      {children}
    </button>
  ) : (
    <div className={className}>{children}</div>
  )
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  block,
  disabled,
  type = 'button',
  occupe,
  libelleOccupe = 'Envoi…',
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'ghost' | 'quiet'
  block?: boolean
  disabled?: boolean
  type?: 'button' | 'submit'
  /*
   * L'etat occupe, porte par le composant.
   *
   * Le motif `occupe ? 'Envoi…' : 'Envoyer'` etait recopie onze fois dans
   * les ecrans, et oublie la ou le bouton n'est qu'une icone : pendant
   * l'envoi d'un message, seule l'opacite changeait — ni mot, ni annonce.
   */
  occupe?: boolean
  libelleOccupe?: string
}) {
  return (
    <button
      type={type}
      className={`btn btn--${variant}${block ? ' btn--block' : ''}`}
      onClick={onClick}
      disabled={disabled || occupe}
      aria-busy={occupe || undefined}
    >
      {occupe ? libelleOccupe : children}
    </button>
  )
}

/**
 * Un dialogue : une action courte, qui s'ouvre sur la page et la rend.
 *
 * --- Pourquoi il existe (14/12) ----------------------------------------
 *
 * Les formulaires vivaient à plat sur les pages : la page des classes d'une
 * école en empilait cinq avant la première classe. Une action de quelques
 * champs s'ouvre derrière son bouton et se referme une fois faite — la page
 * garde ce qu'on vient y lire.
 *
 * Sur téléphone c'est une feuille qui monte du bas, là où le pouce arrive ;
 * au-dessus, un dialogue centré. Un seul composant pour les deux.
 *
 * Trois sorties : la croix, Échap, et un appui à côté. Le fond de page ne
 * défile plus pendant qu'il est ouvert, et le dialogue prend le focus pour
 * qu'un lecteur d'écran annonce son titre.
 */
/** Ce qui reçoit le focus au clavier, dans une fenêtre. */
const FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), '
  + 'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Une fenêtre modale, au clavier (18/12).
 *
 * L'audit WCAG l'a trouvé sur « Nouvelle classe » : après quatre
 * tabulations, le focus sortait de la fenêtre et passait derrière elle, sur
 * une page qu'on ne voit plus ; et Échap le laissait là, au lieu de le rendre
 * au bouton qui l'avait ouverte. Ici, la tabulation tourne dans la fenêtre,
 * Échap la ferme, et le focus revient d'où il venait.
 */
export function useFenetreModale(
  corps: RefObject<HTMLElement | null>,
  onEchap?: () => void,
) {
  const echap = useRef(onEchap)
  echap.current = onEchap

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        echap.current?.()
        return
      }
      const fenetre = corps.current
      if (e.key !== 'Tab' || !fenetre) return
      const liste = [...fenetre.querySelectorAll<HTMLElement>(FOCUSABLES)]
      if (liste.length === 0) {
        e.preventDefault()
        return
      }
      const premier = liste[0]
      const dernier = liste[liste.length - 1]
      const ici = document.activeElement
      const dehors = !fenetre.contains(ici)
      if (e.shiftKey && (ici === premier || ici === fenetre || dehors)) {
        e.preventDefault()
        dernier.focus()
      } else if (!e.shiftKey && (ici === dernier || dehors)) {
        e.preventDefault()
        premier.focus()
      }
    }
    document.addEventListener('keydown', surTouche)
    corps.current?.focus()
    return () => {
      document.removeEventListener('keydown', surTouche)
      // Un bouton disparu entre-temps (la page a changé) ne reçoit rien.
      if (avant?.isConnected) avant.focus()
    }
  }, [corps])
}

export function Dialogue({
  titre,
  onFermer,
  children,
}: {
  titre: string
  onFermer: () => void
  children: ReactNode
}) {
  const id = useId()
  const corps = useRef<HTMLDivElement>(null)
  useFenetreModale(corps, onFermer)

  useEffect(() => {
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = avant
    }
  }, [])

  return (
    <div
      className="dialogue"
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onFermer()
      }}
    >
      <div className="dialogue__corps stack" ref={corps} tabIndex={-1}>
        <div className="dialogue__tete">
          <h2 id={id} className="carte-titre">
            {titre}
          </h2>
          <button
            type="button"
            className="dialogue__fermer"
            onClick={onFermer}
            aria-label="Fermer"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Chip({
  children,
  tone = 'neutre',
}: {
  children: ReactNode
  tone?: 'neutre' | 'ok' | 'attente' | 'ko' | 'violette'
}) {
  return (
    <span className={`chip${tone === 'neutre' ? '' : ` chip--${tone}`}`}>
      {children}
    </span>
  )
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
      {/* L'aide precede l'erreur : mieux vaut prevenir la saisie fautive.
          L'erreur est annoncee — une couleur seule ne porte pas
          l'information (§7 du design_skill). */}
      {error ? (
        <span className="field__error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="field__hint">{hint}</span>
      ) : null}
    </label>
  )
}

export function TextInput(
  props: React.InputHTMLAttributes<HTMLInputElement>,
) {
  return <input {...props} className="field__input" />
}

export function Select(
  props: React.SelectHTMLAttributes<HTMLSelectElement>,
) {
  return <select {...props} className="field__input" />
}

/**
 * Une barre de progression.
 *
 * `label` est obligatoire (18/12) : sans nom, un lecteur d'écran annonçait
 * « barre de progression, 90 % » sans dire de quoi. Le scan WCAG l'a relevé
 * sur l'inscription, le tableau de l'école et la présence.
 */
export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="progress__bar" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Avatar({
  first,
  last,
  src,
}: {
  first: string
  last: string
  src?: string
}) {
  if (src) return <img className="avatar" src={src} alt="" />
  const label = `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
  return (
    <span className="avatar" aria-hidden>
      {label}
    </span>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  /*
   * Une icone du jeu, et non un glyphe libre.
   *
   * Le parametre acceptait n'importe quelle chaine, avec « — » par defaut :
   * `icon="chat"` affichait donc le mot « chat » en gros au milieu de la
   * page. Un type ferme refuse l'erreur au lieu de la dessiner.
   */
  icon?: IconName
  title: string
  /*
   * La phrase qui dit quoi faire.
   *
   * Le composant n'avait que son titre : « Rien a afficher » laissait le
   * lecteur devant un constat, sans savoir si la page est cassee, si le
   * filtre est trop etroit, ou s'il n'y a simplement rien encore.
   */
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="empty stack">
      <div className="empty__icon" aria-hidden>
        {icon ? <Icon name={icon} size={28} /> : '—'}
      </div>
      <h3>{title}</h3>
      {description ? <p className="empty__texte">{description}</p> : null}
      {action}
    </div>
  )
}

export function Banner({
  children,
  tone = 'neutre',
}: {
  children: ReactNode
  tone?: 'neutre' | 'violette' | 'attente' | 'ko'
}) {
  /*
   * Un avertissement ou une erreur est annonce au lecteur d'ecran : sans
   * `role`, il apparaissait a l'ecran sans jamais etre lu.
   *
   * Pas de `aria-live` a cote : `role="alert"` vaut deja
   * `aria-live="assertive"`, et poser « polite » par-dessus ne fait rien
   * — la valeur implicite du role gagne. Deux attributs qui se
   * contredisent donnent un seul comportement, et laissent croire que le
   * second a servi.
   */
  const alerting = tone === 'attente' || tone === 'ko'
  return (
    <div
      className={`banner${tone === 'neutre' ? '' : ` banner--${tone}`}`}
      role={alerting ? 'alert' : undefined}
    >
      {children}
    </div>
  )
}

export function Skeleton({
  height = 72,
  count = 3,
  libelle = 'Chargement…',
}: {
  height?: number
  count?: number
  libelle?: string
}) {
  /*
   * L'attente se dit, elle ne se devine pas.
   *
   * Le composant rendait un `aria-hidden` : pour qui n'a que la voix, la
   * page etait vide et rien n'annonçait qu'elle travaillait. Les pavés
   * restent décoratifs, et un mot les accompagne — dans un `role="status"`,
   * donc annoncé sans voler le focus.
   */
  return (
    <div className="stack" role="status" aria-busy="true">
      <span className="sr-only">{libelle}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" style={{ height }} aria-hidden />
      ))}
    </div>
  )
}

/**
 * Icones : traits epais et silhouette pleine, reconnues plus vite que des
 * contours fins aux petites tailles.
 */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    back: <path d="M15 5l-7 7 7 7" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </>
    ),
    home: <path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z" />,
    briefcase: (
      <>
        <rect x="3" y="8" width="18" height="12" rx="2" />
        <path d="M9 8V6a2 2 0 012-2h2a2 2 0 012 2v2" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
      </>
    ),
    check: <path d="M5 12l5 5 9-10" />,
    /*
     * Ajoutee le 14/12 : « Professeurs » et « Compte » portaient la meme
     * silhouette, a deux places de la meme barre. Un groupe se dessine a
     * plusieurs — c'est la classe, et ce n'est pas le compte.
     */
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-5.5 6.5-5.5s6.5 1.9 6.5 5.5" />
        <path d="M16 4.8a3.5 3.5 0 010 6.4" />
        <path d="M18.5 14.9c1.8.8 3 2.4 3 5.1" />
      </>
    ),
    // Ajoutees le 11/10 pour les sept ecrans du navigateur. Meme trait, meme
    // grille de 24 : une icone dessinee a une autre echelle se repere tout de
    // suite dans une rangee.
    chat: (
      <>
        <path d="M4 5h16v11H9l-5 4z" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path d="M16 12h2" />
      </>
    ),
    sparkle: (
      <>
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      </>
    ),
    gift: (
      <>
        <rect x="3" y="9" width="18" height="11" rx="2" />
        <path d="M3 13h18M12 9v11" />
        <path d="M8 9a2.5 2.5 0 110-5c2 0 4 5 4 5M16 9a2.5 2.5 0 100-5c-2 0-4 5-4 5" />
      </>
    ),
    gauge: (
      <>
        <path d="M4 18a8 8 0 1116 0" />
        <path d="M12 18l4-5" />
      </>
    ),
    pin: (
      <>
        <path d="M12 21s-6-5.5-6-10a6 6 0 1112 0c0 4.5-6 10-6 10z" />
        <circle cx="12" cy="11" r="2" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    // Fermer une carte ouverte par-dessus la page (19/12).
    close: <path d="M18 6 6 18M6 6l12 12" />,
    send: <path d="M4 12l16-7-7 16-2.5-6.5z" />,
    upload: (
      <>
        <path d="M12 16V5" />
        <path d="M7.5 9.5L12 5l4.5 4.5" />
        <path d="M5 19h14" />
      </>
    ),
    bell: (
      <>
        <path d="M6 16V11a6 6 0 1112 0v5l2 3H4z" />
        <path d="M10 22h4" />
      </>
    ),
    chevron: <path d="M9 5l7 7-7 7" />,
    logout: (
      <>
        <path d="M14 5H6v14h8" />
        <path d="M17 9l3 3-3 3M20 12h-8" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4h6v3H9z" />
      </>
    ),
    place: (
      <>
        <path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
    shield: <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" />,
    diploma: (
      <>
        <path d="M3 8l9-4 9 4-9 4-9-4z" />
        <path d="M7 10.2V15c0 1.7 2.2 3 5 3s5-1.3 5-3v-4.8" />
        <path d="M21 8v5" />
      </>
    ),
    play: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M10 8.5l6 3.5-6 3.5z" />
      </>
    ),
    file: (
      <>
        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
        <path d="M14 3v5h5" />
      </>
    ),
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[name]}
    </svg>
  )
}

export type IconName =
  | 'back'
  | 'chat'
  | 'wallet'
  | 'sparkle'
  | 'gift'
  | 'gauge'
  | 'pin'
  | 'plus'
  | 'send'
  | 'upload'
  | 'bell'
  | 'chevron'
  | 'logout'
  | 'search'
  | 'home'
  | 'briefcase'
  | 'user'
  | 'check'
  | 'users'
  | 'clipboard'
  | 'place'
  | 'clock'
  | 'shield'
  | 'diploma'
  | 'play'
  | 'file'
  | 'close'
