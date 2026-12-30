import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import { TRACES } from './icones'
import { Chouette, type PoseDeChouette } from './Chouette'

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
  titreDansLaPage = false,
}: {
  title: string
  onBack?: boolean | (() => void)
  action?: ReactNode
  /** La page porte son propre `h1` plus bas : la barre n'en pose pas un second. */
  titreDansLaPage?: boolean
}) {
  const navigate = useNavigate()
  // C'est LE titre de la page (30/12) : dix-sept écrans avec retour n'en
  // avaient aucun. Les quatre qui ont le leur le disent par `titreDansLaPage`.
  const Titre = titreDansLaPage ? 'span' : 'h1'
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
  // Une photo qui ne charge pas (retirée, plus montrée) rend les initiales.
  const [ratee, setRatee] = useState(false)
  if (src && !ratee) return <img className="avatar" src={src} alt="" onError={() => setRatee(true)} />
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
  action,
  chouette,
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
  /*
   * La chouette à la place de l'icône (21/12). Une règle pour tout le
   * produit : elle cherche sur un « introuvable » ou une recherche sans
   * résultat, elle dort sur l'écran vide d'un élève. Les écrans du
   * professeur et de l'école gardent leur icône, plus sobre. Une seule
   * chouette par vue : pas dans un vide de second rang.
   */
  chouette?: PoseDeChouette
}) {
  return (
    <div className="empty stack">
      {/* Le modèle du 27/12 : le titre et une seule action ; la phrase
          d'explication (`description`) n'est plus affichée. */}
      {chouette ? (
        // Plus petite (27/12) : « réduire la taille de la chouette dans Exam et autres ».
        <Chouette pose={chouette} taille={56} />
      ) : (
        icon ? (
          <div className="empty__icon" aria-hidden>
            <Icon name={icon} size={28} />
          </div>
        ) : null
      )}
      <h3>{title}</h3>
      {action}
    </div>
  )
}

export function Banner({
  children,
  tone = 'neutre',
  onReessayer,
}: {
  children: ReactNode
  tone?: 'neutre' | 'violette' | 'attente' | 'ko'
  /** Une lecture qui a échoué se relance d'ici (30/12). */
  onReessayer?: () => void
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
      {/* Une erreur se lit aussi par la forme, pas par la couleur seule (30/12). */}
      {tone === 'ko' ? <Icon name="alert" size={20} /> : null}
      <div className="banner__texte">{children}</div>
      {onReessayer ? (
        <button type="button" className="banner__reessayer" onClick={onReessayer}>
          Réessayer
        </button>
      ) : null}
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
  // Phosphor « regular » (20/12) : la même famille que l'app mobile. Les
  // tracés vivent dans `icones.ts`, copiés et non importés.
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden>
      {TRACES[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export type IconName =
  | 'alert'
  | 'broadcast'
  | 'video'
  | 'chalkboard'
  | 'student'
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
  | 'flask'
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
  | 'book'
  | 'close'
  | 'eye'
  | 'eye-off'
