import { useSyncExternalStore } from 'react'

/**
 * « Annuler » pendant cinq secondes sur les gestes qui détruisent (lot 6, 26/12).
 *
 * Retirer un élève, supprimer un quiz, annuler une séance : l'élément
 * disparaît tout de suite, une barre dit ce qui est parti et propose
 * « Annuler », et l'appel au serveur ne part qu'au bout de cinq secondes.
 * « Annuler » rétablit l'élément sans rien envoyer. Le geste remplace la
 * confirmation sur place : un clic de moins, et une erreur se rattrape.
 *
 * --- Comment l'écran cache l'élément ------------------------------------
 *
 * Par sa clé (`eleve:<id>`, `quiz:<id>`) : les listes demandent
 * `useEnAttente()` et filtrent ce qui est en attente, en cours d'envoi ou
 * déjà supprimé (une liste encore en cache le réafficherait sinon jusqu'à
 * son prochain rechargement). Rien à rétablir à la main : « Annuler », ou un
 * refus du serveur, sort la clé du magasin et l'élément revient. Une liste
 * qu'on ouvre pendant l'attente (après une navigation) le cache aussi.
 *
 * --- Ce qui part quand même ----------------------------------------------
 *
 * Un seul geste attend à la fois : en lancer un second envoie le premier.
 * Quitter la page envoie aussi ce qui attend (`pagehide`) : on a demandé la
 * suppression, elle a lieu. Le magasin vit hors des écrans, donc changer
 * d'écran ne l'interrompt pas.
 *
 * Jamais pour un paiement, ni pour la suppression du compte : ceux-là
 * gardent leur confirmation.
 */
export const DELAI_POUR_ANNULER = 5000

export interface GesteDiffere {
  /** Ce que l'écran cache pendant l'attente. */
  cle: string
  /** Ce que dit la barre : « Élève retiré de la classe. » */
  texte: string
  /** L'appel au serveur, au bout du délai. */
  faire: () => Promise<unknown>
  /** Après un envoi réussi : relire la liste, changer d'écran. */
  apres?: () => void
}

interface Etat {
  attente: (GesteDiffere & { jusqua: number }) | null
  /** Le refus du serveur, dit dans la barre quand l'écran du geste n'est plus là. */
  refus: string | null
  /** Partis vers le serveur, ou déjà supprimés : les listes les cachent encore. */
  caches: ReadonlySet<string>
}

let etat: Etat = { attente: null, refus: null, caches: new Set() }
let minuteur: ReturnType<typeof setTimeout> | undefined
let effacerRefus: ReturnType<typeof setTimeout> | undefined
const abonnes = new Set<() => void>()

function poser(suite: Etat) {
  etat = suite
  for (const f of abonnes) f()
}

function envoyer(geste: GesteDiffere) {
  clearTimeout(minuteur)
  poser({ ...etat, attente: null, caches: new Set([...etat.caches, geste.cle]) })
  geste.faire().then(
    () => geste.apres?.(),
    (cause: unknown) => {
      clearTimeout(effacerRefus)
      const caches = new Set(etat.caches)
      caches.delete(geste.cle)
      poser({ ...etat, caches, refus: cause instanceof Error && cause.message ? cause.message : 'La suppression n’a pas abouti. Réessayez.' })
      effacerRefus = setTimeout(() => poser({ ...etat, refus: null }), 8000)
    },
  )
}

/** Cache l'élément, montre la barre, et n'envoie qu'au bout de cinq secondes. */
export function differer(geste: GesteDiffere) {
  if (etat.attente) envoyer(etat.attente)
  clearTimeout(effacerRefus)
  poser({ ...etat, attente: { ...geste, jusqua: Date.now() + DELAI_POUR_ANNULER }, refus: null })
  minuteur = setTimeout(() => {
    if (etat.attente?.cle === geste.cle) envoyer(etat.attente)
  }, DELAI_POUR_ANNULER)
}

/** « Annuler » : l'élément revient, rien n'est envoyé. */
export function annulerLeGeste() {
  clearTimeout(minuteur)
  poser({ ...etat, attente: null })
}

export function fermerLeRefus() {
  clearTimeout(effacerRefus)
  poser({ ...etat, refus: null })
}

/** Ce qui attend encore : on l'envoie (la page se ferme). */
export function envoyerCeQuiAttend() {
  if (etat.attente) envoyer(etat.attente)
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', envoyerCeQuiAttend)

function abonner(f: () => void) {
  abonnes.add(f)
  return () => {
    abonnes.delete(f)
  }
}

/** L'état, hors de React (pour les épreuves). */
export const lireLesGestes = (): Etat => etat

export function useGesteDiffere(): Etat {
  return useSyncExternalStore(abonner, () => etat, () => etat)
}

/** Pour les listes : `enAttente('eleve:42')` est vrai pendant les cinq secondes, et après la suppression. */
export function useEnAttente(): (cle: string) => boolean {
  const { attente, caches } = useGesteDiffere()
  return (cle: string) => attente?.cle === cle || caches.has(cle)
}
