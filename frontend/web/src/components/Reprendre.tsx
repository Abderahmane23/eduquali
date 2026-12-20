import { Link } from 'react-router-dom'

import { examens, olympiades } from '../api/server'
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

function dernierCours(): { id: string; titre: string } | null {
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

export function Reprendre() {
  const etat = useAsync<Suite | null>(async () => {
    const [liste, moi] = await Promise.all([
      examens.liste().catch(() => null),
      olympiades.moi().catch(() => null),
    ])
    const enCours = liste?.examens.find((e) => e.commence && !e.termine)
    if (enCours) {
      const minutes = Math.ceil((enCours.secondesRestantes ?? 0) / 60)
      return {
        verbe: 'Reprendre l’examen',
        quoi: `${enCours.titre} · ${minutes} min restantes`,
        vers: `/examens/${encodeURIComponent(enCours.id)}`,
      }
    }
    if (moi?.epreuve && !moi.epreuve.faite) {
      return {
        verbe: 'Passer l’épreuve de la semaine',
        quoi: moi.epreuve.titre,
        vers: `/quiz/${encodeURIComponent(moi.epreuve.quizId)}`,
      }
    }
    const cours = dernierCours()
    if (cours) {
      return { verbe: 'Reprendre le cours', quoi: cours.titre, vers: `/cours/${encodeURIComponent(cours.id)}/lecture` }
    }
    return null
  }, [])

  const suite = etat.data
  if (!suite) return null
  return (
    <section className="reprendre card" aria-label="Reprendre">
      <p className="reprendre__quoi">{suite.quoi}</p>
      <Link className="btn btn--primary" to={suite.vers}>{suite.verbe}</Link>
    </section>
  )
}
