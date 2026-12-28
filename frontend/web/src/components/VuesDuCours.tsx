import { Link } from 'react-router-dom'

/**
 * « À lire » ou « Vidéos » : les deux faces de l'onglet Cours (28/12).
 *
 * Les cours de 10e à lire (`/lecons`) et les cours vidéo, l'ancienne
 * « Biblio » (`/cours`), partagent un onglet : on passe de l'un à l'autre ici.
 */
export function VuesDuCours({ actuelle }: { actuelle: 'lire' | 'videos' }) {
  return (
    <nav className="vues-du-cours" aria-label="Cours">
      <Link className="vues-du-cours__lien" to="/lecons" aria-current={actuelle === 'lire' ? 'page' : undefined}>
        À lire
      </Link>
      <Link className="vues-du-cours__lien" to="/cours" aria-current={actuelle === 'videos' ? 'page' : undefined}>
        Vidéos
      </Link>
    </nav>
  )
}
