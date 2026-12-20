import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { useSession } from '../app/session'

/**
 * Les actions des états vides (20/12).
 *
 * Décision du propriétaire : « a screen should never appear empty ». Chaque
 * état vide dit pourquoi en une phrase, et porte le bouton qui le remplit.
 * Ces boutons vivent ici pour que tous les écrans disent la même chose de la
 * même façon.
 */

/** Un bouton-lien vers ce qui remplit l'écran. */
export function AllerA({
  vers,
  children,
  second,
}: {
  vers: string
  children: ReactNode
  /** Un bouton secondaire, à côté du principal. */
  second?: boolean
}) {
  return (
    <Link className={second ? 'btn btn--ghost' : 'btn btn--primary'} to={vers}>
      {children}
    </Link>
  )
}

/** Deux actions côte à côte, qui passent à la ligne sur un téléphone. */
export function Actions({ children }: { children: ReactNode }) {
  return (
    <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap', justifyContent: 'center' }}>
      {children}
    </div>
  )
}

/**
 * L'assistant en roue de secours (20/12) : quand rien n'est encore publié,
 * l'élève peut s'entraîner tout de suite. La demande est écrite d'avance ;
 * l'élève l'envoie lui-même, chaque envoi ayant un coût.
 */
export function SEntrainerAvecLAssistant({
  sujet,
  second,
}: {
  sujet?: string
  second?: boolean
}) {
  const demande =
    `Posez-moi 5 questions ${sujet ? `de ${sujet} ` : ''}pour m’entraîner, une à la fois, `
    + 'et corrigez chacune de mes réponses.'
  return (
    <AllerA vers={`/assistant?q=${encodeURIComponent(demande)}`} second={second}>
      S’entraîner avec l’assistant
    </AllerA>
  )
}

/** Pour le professeur : préparer un quiz avec l'assistant. */
export function PreparerAvecLAssistant({ second = true }: { second?: boolean }) {
  const demande =
    'Aidez-moi à préparer un quiz de 8 questions à choix multiples pour ma classe : '
    + 'proposez les questions, les réponses possibles et la bonne réponse de chacune.'
  return (
    <AllerA vers={`/assistant?q=${encodeURIComponent(demande)}`} second={second}>
      Préparer avec l’assistant
    </AllerA>
  )
}

/**
 * Ce qui remplit un écran partagé, selon le rôle : le professeur programme
 * une séance, l'école crée une classe, l'élève réserve un cours. Un groupe de
 * discussion, un rappel, une notification naissent de ces trois gestes.
 */
export function RemplirSelonLeRole() {
  const { session } = useSession()
  if (session?.role === 'TEACHER') {
    return <AllerA vers="/direct/nouveau">Programmer une séance</AllerA>
  }
  if (session?.role === 'INSTITUTION') {
    return <AllerA vers="/configuration">Créer une classe</AllerA>
  }
  return <AllerA vers="/direct">Voir les cours en direct</AllerA>
}

/** Un recrutement s'ouvre d'un côté par les professeurs, de l'autre par les offres. */
export function RecruterSelonLeRole() {
  const { session } = useSession()
  return session?.role === 'INSTITUTION' ? (
    <AllerA vers="/professeurs">Voir les professeurs</AllerA>
  ) : (
    <AllerA vers="/offres">Voir les offres</AllerA>
  )
}
