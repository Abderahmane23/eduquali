import type { CSSProperties, ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'

import { Icon, type IconName } from './ui'

/*
 * Les formes de l'application, portées sur le site (11/10).
 *
 * `ui.tsx` tient les primitives communes aux deux — carte, bouton, champ,
 * pastille. Ce fichier-ci tient celles qui viennent des maquettes de
 * référence et des écrans Flutter : en-tête en dégradé, bandeau de chiffres,
 * tuile d'icône teintée, bascule segmentée, titre à deux tons.
 *
 * Pourquoi un second fichier plutôt que d'allonger le premier : `ui.tsx` est
 * importé par tous les écrans, y compris l'accueil, qui est le seul chargé
 * d'emblée. Ces composants-ci ne servent qu'aux écrans connectés, et le
 * découpage du bundle les laisse donc hors du premier téléchargement.
 */

/**
 * Le surlignage : deux ou trois mots, ceux qu'il faut retenir.
 *
 * --- Le premier signe de la marque -------------------------------------
 *
 * « Dans un cahier, on surligne ce qu'il faut retenir. » Pour le parent, ce
 * sont les minutes où son enfant était là ; pour l'élève, sa place ; pour le
 * professeur, sa part.
 *
 * **Un seul passage par phrase, un seul par écran.** Ne pas surligner un
 * bouton, un titre entier, un paragraphe, un prix : un surlignage partout ne
 * dit plus rien. C'est la règle qui fait tenir le signe, et c'est aussi la
 * plus facile à enfreindre sans le voir.
 */
export function Surlignage({
  children,
  anime,
}: {
  children: ReactNode
  /** Se trace de gauche à droite en 300 ms, quand une preuve s'ouvre. */
  anime?: boolean
}) {
  return (
    <span className={`surlignage${anime ? ' surlignage--anime' : ''}`}>
      {children}
    </span>
  )
}

/**
 * Une affiche : une phrase courte dont un mot est surligné.
 *
 * Remplace l'ancien titre à deux tons, qui posait un mot en jaune sur un
 * dégradé. Même intention — faire lire un titre de trois lignes en entier —
 * et le geste de la marque à la place de l'effet.
 */
export function Affiche({
  before,
  accented,
  after,
  as: Tag = 'h1',
}: {
  before?: string
  accented: string
  after?: string
  as?: 'h1' | 'h2' | 'p'
}) {
  return (
    <Tag className="affiche">
      {before}
      <Surlignage>{accented}</Surlignage>
      {after}
    </Tag>
  )
}

/**
 * L'annotation du cahier : un mot ou deux.
 *
 * « Présent ! », « Vu », « Bravo ». Jamais une phrase, jamais un bouton, une
 * seule fois par écran. C'est la troisième police, et elle ne sert qu'à ça.
 */
export function Annotation({
  children,
  rouge,
}: {
  children: ReactNode
  rouge?: boolean
}) {
  return (
    <span className={`annotation${rouge ? ' annotation--rouge' : ''}`}>
      {children}
    </span>
  )
}

/**
 * La classe de quinze.
 *
 * Quinze places, trois rangs de cinq. Jamais plus, jamais moins — c'est le
 * nombre que le produit promet, et le dessin le dit avant la phrase.
 *
 * `label` n'est pas facultatif : la charte exige une phrase à côté, et un
 * carré de couleur seul ne dit pas combien de places restent. Elle sert aussi
 * de description pour qui n'voit pas l'image.
 */
export function Quinze({
  prises,
  mienne,
  label,
  mini,
}: {
  /** Combien de places sont prises, de 0 à 15. */
  prises: number
  /** Le rang de votre place, de 1 à 15, si vous en avez une. */
  mienne?: number
  label: string
  mini?: boolean
}) {
  // Borné : une séance de seize places n'existe pas, et un tableau de seize
  // carrés casserait les trois rangs de cinq.
  const n = Math.max(0, Math.min(15, Math.round(prises)))

  return (
    <div
      className={`quinze${mini ? ' quinze--mini' : ''}`}
      role="img"
      aria-label={label}
    >
      {Array.from({ length: 15 }, (_, i) => {
        const rang = i + 1
        const classe =
          rang === mienne ? 'mienne' : rang <= n ? 'prise' : ''
        // Le rang sert au site, où les places se prennent une à une.
        return <i key={rang} className={classe} style={{ '--rang': rang } as CSSProperties} />
      })}
    </div>
  )
}

/**
 * La ligne du temps d'une séance.
 *
 * --- Ce qu'elle dit ------------------------------------------------------
 *
 * Une heure de cours, et dedans les minutes réellement suivies, au
 * surligneur. Les traits verticaux sont les points de contrôle — toutes les
 * quinze minutes, le professeur demande si tout le monde suit.
 *
 * Elle répond à la question qu'un pourcentage escamote : **quand** l'élève
 * était là. « 87 % d'assiduité » et « arrivé à la vingtième minute » donnent
 * le même taux et ne disent pas la même chose.
 *
 * --- Pourquoi elle ne commente pas --------------------------------------
 *
 * Pas de rouge sur les minutes manquées, pas de mention « en retard ». La
 * charte l'écrit comme un interdit : la barre montre, l'écran à côté propose
 * le rattrapage. Un parent sait lire une barre.
 *
 * Le surligneur sert ici à marquer une durée, jamais à indiquer un état :
 * c'est le même geste que sur un cahier, passé sur ce qui compte.
 */
export function LigneDuTemps({
  minutesSuivies,
  minutesTotales,
  debutMinute = 0,
  controles = 15,
}: {
  minutesSuivies: number
  minutesTotales: number
  /** La minute d'arrivée, quand on la connaît. Zéro sinon. */
  debutMinute?: number
  /** L'intervalle entre deux points de contrôle, en minutes. */
  controles?: number
}) {
  // Bornées : un serveur qui compterait 95 minutes sur une séance de 90
  // ferait déborder la barre hors de son conteneur, et le défaut passerait
  // pour un défaut de mise en page.
  const total = Math.max(1, Math.round(minutesTotales))
  const suivies = Math.max(0, Math.min(total, Math.round(minutesSuivies)))
  const debut = Math.max(0, Math.min(total - suivies, Math.round(debutMinute)))

  const pourcent = (minutes: number) => `${(minutes / total) * 100}%`

  // Les repères : 15, 30, 45… Le dernier est exclu — un trait posé sur la
  // fin de la barre se lit comme sa bordure.
  const reperes: number[] = []
  for (let m = controles; m < total; m += controles) reperes.push(m)

  return (
    <div
      className="ligne-temps"
      role="img"
      aria-label={`${suivies} minutes suivies sur ${total}`}
    >
      <span className="ligne-temps__base" />
      {suivies > 0 ? (
        <span
          className="ligne-temps__presence"
          style={{ left: pourcent(debut), width: pourcent(suivies) }}
        />
      ) : null}
      {reperes.map((m) => (
        <span
          key={m}
          className="ligne-temps__controle"
          style={{ left: pourcent(m) }}
        />
      ))}
      {reperes.map((m) => (
        <span
          key={`l${m}`}
          className="ligne-temps__libelle"
          style={{ left: pourcent(m) }}
          aria-hidden="true"
        >
          {m} min
        </span>
      ))}
    </div>
  )
}

/**
 * Une pastille de statut : une couleur, une forme et **un mot**.
 *
 * La couleur seule ne suffit jamais. C'est la règle de la charte, et c'est
 * aussi celle de l'accessibilité : un écran en plein soleil, un daltonien, un
 * téléphone en noir et blanc pour économiser la batterie.
 */
export function Statut({
  children,
  ton = 'attente',
  icon,
}: {
  children: ReactNode
  ton?: 'ok' | 'ko' | 'attente' | 'point'
  icon?: IconName
}) {
  return (
    <span className={`statut statut--${ton}`}>
      {icon ? <Icon name={icon} size={18} /> : null}
      {children}
    </span>
  )
}

/**
 * « En direct ».
 *
 * Le seul emploi de `rouge` en aplat. S'il est à l'écran, la caméra tourne —
 * il ne décore jamais.
 */
export function EnDirect() {
  return <span className="en-direct">En direct</span>
}

/**
 * Une bascule à deux ou trois segments.
 *
 * Elle n'est pas une liste déroulante : les options sont peu nombreuses et
 * s'excluent, et les voir toutes épargne un geste. `aria-pressed` plutôt
 * qu'un groupe de boutons radio — ce sont des boutons qui agissent
 * immédiatement, pas un champ qu'on valide.
 */
export function SegmentedToggle({
  labels,
  selected,
  onSelect,
  label,
}: {
  labels: string[]
  selected: number
  onSelect: (index: number) => void
  /** Ce que la bascule choisit, pour un lecteur d'écran. */
  label: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {labels.map((texte, index) => (
        <button
          key={texte}
          type="button"
          className="segmented__item"
          aria-pressed={index === selected}
          onClick={() => onSelect(index)}
        >
          {texte}
        </button>
      ))}
    </div>
  )
}

/** Un carré de couleur très claire portant une icône de la couleur pleine. */
export function Tile({
  icon,
  tone = 'violette',
  size = 22,
}: {
  icon: IconName
  tone?: 'violette' | 'ok' | 'attente' | 'ko' | 'neutre'
  size?: number
}) {
  const suffixe = tone === 'violette' ? '' : ` tile--${tone}`
  return (
    <span className={`tile${suffixe}`} aria-hidden="true">
      <Icon name={icon} size={size} />
    </span>
  )
}

/** Une mesure du bandeau de chiffres. */
export interface Stat {
  value: ReactNode
  label: string
}

/**
 * Le bandeau de chiffres.
 *
 * Séparé par un filet et non découpé en cartes : des cartes feraient quatre
 * objets à comparer, alors qu'il s'agit d'une seule ligne de lecture.
 *
 * `plain` le pose sur du blanc au lieu du dégradé — même composant, parce que
 * deux façons de dessiner la même bande finiraient par diverger.
 */
export function StatStrip({
  stats,
  plain,
}: {
  stats: Stat[]
  plain?: boolean
}) {
  return (
    <div className={`statstrip${plain ? ' statstrip--plain' : ''}`}>
      {stats.map((stat) => (
        <div className="statstrip__cell" key={stat.label}>
          <span className="statstrip__value">{stat.value}</span>
          <span className="statstrip__label">{stat.label}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * L'en-tête d'une page connectée : dégradé, titre, sous-titre, chiffres.
 *
 * Elle remplace `AppBar` sur les pages qui ont quelque chose à annoncer. Un
 * tableau de bord doit dire « voici où vous en êtes » avant « voici quoi
 * faire », et une barre de titre de 44 px n'a pas la place de le dire.
 */
export function PageHead({
  title,
  sur,
  stats,
  action,
  onBack,
  marque,
}: {
  title: string
  /** Une ligne au-dessus du titre : à qui est cet écran. */
  sur?: string
  stats?: Stat[]
  action?: ReactNode
  /**
   * Un bouton de retour, pour un écran où l'on descend.
   *
   * Les écrans de détail portaient leur retour dans `AppBar`, et ceux qui
   * prenaient `PageHead` n'en avaient aucun : sur téléphone il fallait le
   * geste du navigateur.
   */
  onBack?: boolean | (() => void)
  /**
   * Le bandeau violet, pour l'écran d'arrivée d'un profil et lui seul.
   *
   * Jusqu'au 15/12 TOUTES les pages le portaient : vingt écrans ouvraient sur
   * un aplat qui ne contenait qu'un titre. Une couleur de marque partout ne
   * désigne plus rien. Elle désigne maintenant la page où l'on lit ses
   * chiffres ; les autres commencent par leur titre, et leur contenu remonte.
   */
  marque?: boolean
}) {
  const navigate = useNavigate()
  /*
   * Le modèle du 27/12 (le croquis du propriétaire) : un en-tête d'une ligne,
   * le titre à gauche et une seule commande à droite. Les chiffres en tête
   * (« 0 examens passés · — votre moyenne ») sont partis : un chiffre ne
   * s'affiche que là où il sert un geste. `stats` reste accepté pour le
   * bandeau de marque, qui n'est plus employé.
   */
  const chiffres = marque === true && stats !== undefined && stats.length > 0
  const classes = [
    'pagehead',
    'pagehead--ligne',
    marque ? 'pagehead--marque' : '',
    marque && chiffres ? 'pagehead--split' : '',
  ]
  return (
    <header className={classes.filter(Boolean).join(' ')}>
      <div className="pagehead__gauche">
        {onBack ? (
          <button
            type="button"
            className="pagehead__retour"
            onClick={typeof onBack === 'function' ? onBack : () => navigate(-1)}
            aria-label="Retour"
          >
            <Icon name="back" />
          </button>
        ) : null}
        {sur ? <p className="pagehead__sur">{sur}</p> : null}
        <h1 className="pagehead__title">{title}</h1>
      </div>
      {action ? <div className="pagehead__action">{action}</div> : null}
      {chiffres && marque ? <StatStrip stats={stats} /> : null}
    </header>
  )
}

/**
 * Les pages sœurs d'une même rubrique, sous leur titre.
 *
 * « Recrutement » tient en trois pages — mes offres, les candidatures, les
 * professeurs. On y allait par trois boutons empilés, et l'on en revenait par
 * une flèche. Ici elles se voient toutes les trois, et l'on sait où l'on est.
 */
export function SousOnglets({
  label,
  liens,
}: {
  label: string
  liens: { to: string; mot: string; compte?: number }[]
}) {
  return (
    <nav className="segmented" aria-label={label}>
      {liens.map((lien) => (
        <NavLink key={lien.to} to={lien.to} end className="segmented__item">
          {lien.mot}
          {lien.compte ? (
            <span className="segmented__compte">{lien.compte}</span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )
}

/**
 * Le bouton d'action majeur.
 *
 * Un seul par page : c'est ce qui lui donne son poids. Majuscules espacées et
 * pastille pleine, comme le « DÉMARRER UN COURS EN DIRECT » du téléphone.
 */
export function BigButton({
  children,
  onClick,
  icon,
  disabled,
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  icon?: IconName
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      className="bigbtn"
      onClick={onClick}
      disabled={disabled}
    >
      {icon ? <Icon name={icon} size={20} /> : null}
      {children}
    </button>
  )
}

/**
 * Une rangée : tuile, titre, sous-titre, et ce qui vient au bout.
 *
 * La forme de toutes les listes de l'application. Rendue comme un bouton
 * quand elle mène quelque part, comme une simple ligne sinon — un `div`
 * cliquable n'est pas atteignable au clavier.
 */
export function RowItem({
  icon,
  tone,
  title,
  sub,
  end,
  onClick,
}: {
  icon?: IconName
  tone?: 'violette' | 'ok' | 'attente' | 'ko' | 'neutre'
  title: ReactNode
  sub?: ReactNode
  end?: ReactNode
  onClick?: () => void
}) {
  const contenu = (
    <>
      {icon ? <Tile icon={icon} tone={tone} /> : null}
      <span className="rowitem__body">
        <span className="rowitem__title">{title}</span>
        {sub ? <span className="rowitem__sub">{sub}</span> : null}
      </span>
      <span className="rowitem__end">
        {end}
        {onClick ? <Icon name="chevron" size={18} /> : null}
      </span>
    </>
  )

  return onClick ? (
    <button type="button" className="rowitem" onClick={onClick}>
      {contenu}
    </button>
  ) : (
    <div className="rowitem">{contenu}</div>
  )
}

/**
 * Un montant en francs guinéens.
 *
 * `fr-FR` sépare les milliers par une espace insécable fine, ce qui est la
 * convention en Guinée : « 1 200 000 GNF ». En chiffres de même chasse, pour
 * qu'un montant ne change pas de largeur en passant de 900 000 à 1 000 000.
 */
export function Money({ amount, unit = 'GNF' }: { amount: number; unit?: string }) {
  return (
    <span className="money">
      {amount.toLocaleString('fr-FR')}
      <span className="money__unit">{unit}</span>
    </span>
  )
}

/** Le même montant, en ligne dans une phrase. */
export function gnf(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} GNF`
}

/**
 * Le même montant, en abrégé : « 1,2 M », « 45 k ».
 *
 * --- Pourquoi deux formats ----------------------------------------------
 *
 * Une cellule de bandeau fait un tiers de sa largeur. Sur un écran de
 * 360 px, cela laisse environ 74 px de texte utile — et « 1 200 000 GNF » en
 * Poppins 22 gras en demande 140. Le chiffre débordait de sa cellule ou se
 * cassait sur trois lignes.
 *
 * Abréger n'est pas une concession à la petite taille : une cellule de
 * bandeau porte un ordre de grandeur, qu'on lit d'un coup d'œil pour savoir
 * où l'on en est. Le montant exact a sa place dans `.money`, qui a toute la
 * largeur, et dans les lignes d'historique, où il doit être vérifiable.
 *
 * Une virgule décimale, et une seule : « 1,25 M » demande de compter les
 * chiffres pour savoir ce qu'on lit.
 */
export function gnfCourt(amount: number): string {
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000
    // Pas de « 1,0 M » : au-dessus de dix millions la décimale n'apporte
    // plus rien, et en dessous un zéro décimal est du bruit.
    const texte =
      millions >= 10 || Number.isInteger(millions)
        ? String(Math.round(millions))
        : millions.toFixed(1).replace('.', ',')
    return `${texte} M`
  }
  if (amount >= 10_000) return `${Math.round(amount / 1000)} k`
  return amount.toLocaleString('fr-FR')
}

/**
 * Les étapes d'un formulaire long.
 *
 * Elles ne sont pas cliquables : on avance en remplissant. Les montrer sert à
 * dire combien il en reste — un formulaire de quatre écrans sans compteur se
 * lit comme un formulaire sans fin.
 */
export function Steps({
  labels,
  current,
}: {
  labels: string[]
  current: number
}) {
  return (
    <ol className="steps">
      {labels.map((texte, index) => (
        <li
          className="steps__item"
          key={texte}
          data-state={
            index === current ? 'current' : index < current ? 'done' : 'todo'
          }
          aria-current={index === current ? 'step' : undefined}
        >
          {index < current ? <Icon name="check" size={14} /> : null}
          {texte}
        </li>
      ))}
    </ol>
  )
}

/**
 * Une section secondaire repliée (27/12, le modèle du croquis) : son titre et
 * un chevron ; un toucher la déplie. La page garde sa carte principale en
 * vue, et le reste à un toucher. Le titre de la section repliée remplace le
 * sien : il n'est pas dit deux fois.
 */
export function Repli({ titre, ouvert = false, children }: { titre: string; ouvert?: boolean; children: ReactNode }) {
  return (
    <details className="repli" open={ouvert}>
      <summary className="repli__titre">{titre}</summary>
      <div className="repli__corps">{children}</div>
    </details>
  )
}
