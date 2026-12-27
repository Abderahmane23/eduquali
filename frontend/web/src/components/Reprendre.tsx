import { Link } from 'react-router-dom'

import { examens, type OlympiadesMoi } from '../api/server'
import { useAsync } from '../lib/useAsync'

/**
 * « Reprendre » (20/12) : un seul bouton, en tête de l'accueil, vers la
 * dernière chose commencée. Dans l'ordre de l'urgence : un examen blanc dont
 * le chronomètre tourne, l'épreuve des Olympiades de la semaine, le dernier
 * cours vidéo ouvert. Rien de tout cela : la carte ne s'affiche pas.
 */

/** Le dernier cours vidéo ouvert, noté par le lecteur dans ce navigateur. */
export function noterDernierCours(id: string, titre: string) {
  try {
    window.localStorage.setItem('dernier-cours', JSON.stringify({ id, titre }))
  } catch {
    // Sans stockage, la carte « Reprendre » proposera autre chose.
  }
}

export function dernierCours(): { id: string; titre: string } | null {
  try {
    const brut = window.localStorage.getItem('dernier-cours')
    const v = brut ? (JSON.parse(brut) as { id?: unknown; titre?: unknown }) : null
    return v && typeof v.id === 'string' && typeof v.titre === 'string' ? { id: v.id, titre: v.titre } : null
  } catch {
    return null
  }
}

interface Suite {
  verbe: string
  quoi: string
  vers: string
}

/**
 * `moi` : les Olympiades de l'élève, lues une fois par l'accueil (21/12) ;
 * `undefined` pendant la lecture.
 *
 * `epreuveDite` : la chouette de l'accueil annonce déjà l'épreuve de la
 * semaine, avec son bouton. La carte passe alors à la suite, pour ne pas
 * dire deux fois la même chose. `undefined` tant que la chouette n'a pas
 * choisi : la carte attend, plutôt que de changer sous les yeux.
 */
export function Reprendre({
  moi,
  epreuveDite,
  enLigne = false,
}: {
  moi: OlympiadesMoi | null | undefined
  epreuveDite: boolean | undefined
  /** Une ligne dans la carte de l'élève (27/12, le croquis) : « Reprendre · … » ou « Aucun ». */
  enLigne?: boolean
}) {
  const etat = useAsync(() => examens.liste().catch(() => null), [])
  if (etat.loading || moi === undefined || epreuveDite === undefined) {
    return enLigne ? <p className="reprendre-ligne"><span className="reprendre-ligne__libelle">Reprendre</span> <span className="muted">…</span></p> : null
  }

  // Ce qui peut se reprendre, dans l'ordre de l'urgence.
  const enCours = etat.data?.examens.find((e) => e.commence && !e.termine)
  const epreuve = !epreuveDite && moi?.epreuve && !moi.epreuve.faite ? moi.epreuve : null
  const cours = dernierCours()
  const suite: Suite | null = enCours
    ? {
        verbe: 'Reprendre l’examen',
        quoi: `${enCours.titre} · ${Math.ceil((enCours.secondesRestantes ?? 0) / 60)} min restantes`,
        vers: `/examens/${encodeURIComponent(enCours.id)}`,
      }
    : epreuve
      ? {
          verbe: 'Passer l’épreuve de la semaine',
          quoi: epreuve.titre,
          vers: `/quiz/${encodeURIComponent(epreuve.quizId)}`,
        }
      : cours
        ? { verbe: 'Reprendre le cours', quoi: cours.titre, vers: `/cours/${encodeURIComponent(cours.id)}/lecture` }
        : null
  if (enLigne) {
    return (
      <p className="reprendre-ligne">
        <span className="reprendre-ligne__libelle">Reprendre</span>{' '}
        {suite ? (
          <Link to={suite.vers} aria-label={`${suite.verbe} : ${suite.quoi}`}>{suite.quoi}</Link>
        ) : (
          <span className="muted">Aucun</span>
        )}
      </p>
    )
  }
  if (!suite) return null
  return (
    <section className="reprendre card" aria-label="Reprendre">
      <p className="reprendre__quoi">{suite.quoi}</p>
      <Link className="btn btn--primary" to={suite.vers}>{suite.verbe}</Link>
    </section>
  )
}
