/**
 * Le bandeau du dossier (28/12) : avant de programmer une séance ou de
 * retirer son argent, le professeur lit ce qui manque, au lieu de le
 * découvrir au refus du serveur, après avoir tout rempli.
 *
 * Une séance demande l'identité et le diplôme vérifiés ; un retrait,
 * l'identité seule. Le serveur tient les deux règles ; ce bandeau les dit.
 */
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { VerificationStatus } from '../api/types'
import { useSession } from '../app/session'
import { useAsync } from '../lib/useAsync'
import { Banner } from './ui'

const DEPOSEE: VerificationStatus[] = ['PENDING', 'IN_REVIEW']

export function BandeauDossier({ pour }: { pour: 'direct' | 'retrait' }) {
  const { session } = useSession()
  const fiche = useAsync(
    () =>
      session?.teacherId
        ? api.teacher(session.teacherId).catch(() => null)
        : Promise.resolve(null),
    [session?.teacherId],
  )
  if (!fiche.data) return null

  const pieces: VerificationStatus[] =
    pour === 'direct'
      ? [fiche.data.identityStatus, fiche.data.diplomaStatus]
      : [fiche.data.identityStatus]
  if (pieces.every((p) => p === 'VERIFIED')) return null

  const quoi =
    pour === 'direct'
      ? 'Pour publier une séance, votre identité et votre diplôme doivent être vérifiés.'
      : 'Pour retirer votre argent, votre identité doit être vérifiée.'
  const enCours = pieces.every((p) => p === 'VERIFIED' || DEPOSEE.includes(p))

  return (
    <div className="bandeau-dossier">
      <Banner tone="attente">
        {quoi}{' '}
        {pour === 'direct'
          ? enCours
            ? 'Vos pièces sont déposées : l’équipe les vérifie.'
            : 'Déposez-les depuis votre dossier.'
          : enCours
            ? 'Votre pièce est déposée : l’équipe la vérifie.'
            : 'Déposez votre pièce depuis votre dossier.'}
      </Banner>
      {/* Pendant la vérification, un geste qui ne l'attend pas (30/12) : un quiz
          se publie sans dossier vérifié, seul le direct l'exige. */}
      {pour === 'direct' && enCours ? (
        <Link className="btn btn--ghost" to="/quiz/types">
          En attendant, créer un quiz
        </Link>
      ) : null}
      {enCours ? null : (
        <Link className="btn btn--ghost" to="/profil/dossier">
          Ouvrir mon dossier
        </Link>
      )}
    </div>
  )
}
