import { useEffect, useId, useRef, useState } from 'react'
import { List } from '@phosphor-icons/react/dist/csr/List'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { discussion, notifications, serveurDisponible } from '../api/server'
import type { Session } from '../api/types'
import { useSession } from '../app/session'
import { useSeRefermer } from '../site/LiensDuSite'
import { Icon, type IconName } from './ui'

/**
 * Le menu du compte, en haut à droite (25/12).
 *
 * Demande du propriétaire : « dans les comptes connectés, afficher un burger
 * menu avec toutes les actions logiques et la déconnexion, dans le menu du
 * header à droite ; y ajouter les notifications et le profil ».
 *
 * Il remplace la cloche et l'icône du profil, posées côte à côte : trois
 * petits boutons sans mot, que l'on apprenait par cœur. Le menu dit tout en
 * toutes lettres. Les non-lus restent visibles sans l'ouvrir : un point sur
 * le bouton, et le compte à côté de « Notifications » et de « Messages ».
 *
 * Les destinations des onglets ne sont pas répétées : elles sont dans la
 * barre. Ici, ce qui n'a pas d'onglet.
 */
interface Entree {
  vers: string
  mot: string
  icone: IconName
  /** L'état passé à la page (30/12) : ouvrir directement un panneau. */
  etat?: unknown
}

/** Ce que chaque profil fait en dehors de ses onglets. */
export function entreesDuCompte(role: Session['role']): Entree[] {
  const communes: Entree[] = [{ vers: '/profil', mot: 'Mon profil', icone: 'user' }]
  switch (role) {
    case 'TEACHER':
      return [
        ...communes,
        { vers: '/profil/dossier', mot: 'Mon dossier', icone: 'file' },
        { vers: '/revenus', mot: 'Mes revenus', icone: 'wallet' },
        { vers: '/cours/mes-cours', mot: 'Mes cours vidéo', icone: 'play' },
        // Le catalogue et les offres d'emploi (27/12, soir) : leur carte a quitté
        // le tableau de bord, leurs portes sont ici.
        { vers: '/cours', mot: 'Le catalogue des cours', icone: 'search' },
        { vers: '/offres', mot: 'Offres d’emploi', icone: 'briefcase' },
        { vers: '/recrutement', mot: 'Offres des écoles', icone: 'diploma' },
        { vers: '/guide', mot: 'Le guide du professeur', icone: 'sparkle' },
      ]
    case 'INSTITUTION':
      return [
        ...communes,
        { vers: '/olympiades/equipe', mot: 'Olympiades : nos dix élèves', icone: 'gift' },
        { vers: '/recruter', mot: 'Recruter un professeur', icone: 'diploma' },
        // Une école a ses trois abonnements dans sa configuration (30/12) :
        // « /formules » est la page des abonnements d'un élève.
        { vers: '/configuration', etat: { ouvrir: 'abonnement' }, mot: 'Abonnement et factures', icone: 'wallet' },
      ]
    case 'STUDENT':
      return [
        ...communes,
        { vers: '/seances', mot: 'Mes séances', icone: 'clock' },
        { vers: '/fiches', mot: 'Mes fiches', icone: 'file' },
        { vers: '/olympiades', mot: 'Olympiades', icone: 'gift' },
        // La boutique est masquée de l'interface depuis le 20/12 (décision du
        // propriétaire) ; la page reste, pour la remettre d'un geste.
      ]
    default:
      return communes
  }
}

/** Le rôle, en mots, sous le nom (27/12) : on sait d'un coup d'œil dans quel compte on est. */
const ROLE_EN_MOTS: Record<string, string> = {
  STUDENT: 'Élève',
  TEACHER: 'Professeur',
  INSTITUTION: 'Établissement',
  PARENT: 'Parent',
  ADMIN: 'Équipe EduQuali',
}

export function MenuDuCompte() {
  const { session, logout } = useSession()
  const navigate = useNavigate()
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  const racine = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const [nonLues, setNonLues] = useState(0)
  const [nonLus, setNonLus] = useState(0)

  useSeRefermer(ouvert, () => setOuvert(false), racine, bouton, pathname)

  // Les non-lus, relus comme le faisait la cloche : à chaque page, chaque minute.
  useEffect(() => {
    if (!serveurDisponible || !session) return
    let vivant = true
    const relire = () => {
      if (document.visibilityState !== 'visible') return
      notifications.lire().then((r) => vivant && setNonLues(r.nonLues)).catch(() => undefined)
      discussion
        .groupes()
        .then((r) => vivant && setNonLus(r.groups.reduce((n, g) => n + (g.unread ?? 0), 0)))
        .catch(() => undefined)
    }
    relire()
    const minuterie = window.setInterval(relire, 60_000)
    document.addEventListener('visibilitychange', relire)
    return () => {
      vivant = false
      window.clearInterval(minuterie)
      document.removeEventListener('visibilitychange', relire)
    }
  }, [pathname, session])

  if (!session) return null
  const compte = (n: number) => (n > 9 ? '9+' : String(n))
  const aLire = nonLues + nonLus

  return (
    <div className="menu-compte" ref={racine}>
      <button
        ref={bouton}
        type="button"
        className="iconbtn menu-compte__bouton"
        aria-expanded={ouvert}
        aria-controls={id}
        aria-label={`${ouvert ? 'Fermer' : 'Ouvrir'} le menu du compte${aLire > 0 ? `, ${aLire} non lu${aLire > 1 ? 's' : ''}` : ''}`}
        onClick={() => setOuvert((v) => !v)}
      >
        {ouvert ? <X size={24} weight="bold" aria-hidden /> : <List size={24} weight="bold" aria-hidden />}
        {aLire > 0 && !ouvert ? <span className="menu-compte__point" aria-hidden="true" /> : null}
      </button>
      <div className="menu-compte__volet" id={id} hidden={!ouvert}>
        {/* Le nom et le rôle en tête ; les rubriques par groupes ; « Se
            déconnecter » toujours visible en bas : seule la liste défile (27/12). */}
        <div className="menu-compte__tete">
          <p className="menu-compte__nom">{session.displayName}</p>
          {ROLE_EN_MOTS[session.role] ? <p className="menu-compte__role">{ROLE_EN_MOTS[session.role]}</p> : null}
        </div>
        <nav aria-label="Mon compte" className="menu-compte__nav">
          <ul className="menu-compte__liste">
            <li>
              <Link to="/notifications" className="menu-compte__lien">
                <Icon name="bell" size={18} />
                <span>Notifications</span>
                {nonLues > 0 ? <span className="menu-compte__compte">{compte(nonLues)}<span className="sr-only"> non lues</span></span> : null}
              </Link>
            </li>
            <li>
              <Link to="/messages" className="menu-compte__lien">
                <Icon name="chat" size={18} />
                <span>Messages</span>
                {nonLus > 0 ? <span className="menu-compte__compte">{compte(nonLus)}<span className="sr-only"> non lus</span></span> : null}
              </Link>
            </li>
          </ul>
          <ul className="menu-compte__liste menu-compte__liste--groupe">
            {entreesDuCompte(session.role).map((e) => (
              <li key={e.vers}>
                <Link to={e.vers} state={e.etat} className="menu-compte__lien">
                  <Icon name={e.icone} size={18} />
                  <span>{e.mot}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <button
          type="button"
          className="menu-compte__lien menu-compte__sortie"
          onClick={() => {
            setOuvert(false)
            navigate('/', { replace: true })
            logout()
          }}
        >
          <Icon name="logout" size={18} />
          <span>Se déconnecter</span>
        </button>
      </div>
    </div>
  )
}
