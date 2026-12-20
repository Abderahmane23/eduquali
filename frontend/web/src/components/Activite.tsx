import { activite, serveurDisponible, type Activite } from '../api/server'
import { useAsync } from '../lib/useAsync'

/**
 * Un chiffre réel d'activité, sous un état vide (20/12).
 *
 * « 12 séances en direct cette semaine sur EduQuali » : un écran vide montre
 * que la vie est ailleurs sur la plateforme. Le chiffre vient du serveur ;
 * à zéro, ou sans réponse, rien ne s'affiche — un zéro ne rassure personne.
 * Une seule lecture par page ouverte, gardée pour les autres écrans.
 */
let enCours: Promise<Activite | null> | null = null
const lire = () => {
  if (!enCours) enCours = activite.lire().catch(() => null)
  return enCours
}

const PHRASES: Record<keyof Activite, (n: number) => string> = {
  seancesCetteSemaine: (n) =>
    `${n} séance${n > 1 ? 's' : ''} en direct cette semaine sur EduQuali, toutes classes confondues.`,
  quizPublies: (n) => `${n} quiz en ligne sur EduQuali.`,
  coursEnVente: (n) => `${n} cours vidéo ${n > 1 ? 'sont' : 'est'} déjà en vente sur EduQuali.`,
  ecolesQuiRecrutent: (n) => `${n} établissement${n > 1 ? 's recrutent' : ' recrute'} sur EduQuali en ce moment.`,
}

export function ChiffreDActivite({ quoi }: { quoi: keyof Activite }) {
  const lecture = useAsync(() => (serveurDisponible ? lire() : Promise.resolve(null)), [])
  const n = lecture.data?.[quoi] ?? 0
  if (n <= 0) return null
  return <p className="muted small">{PHRASES[quoi](n)}</p>
}
