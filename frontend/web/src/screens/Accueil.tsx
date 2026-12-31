import { AccueilDuSite } from '../site/AccueilDuSite'
import { PagePublique } from '../site/PagePublique'
import { pageDe } from '../site/contenu'

/**
 * Les pages publiques du site, refaites le 14/12.
 *
 * --- Ce qu'elles remplacent ---------------------------------------------
 *
 * Une seule page, qui parlait d'abord aux élèves et donnait une carte à
 * chacun des quatre publics : chaque lecteur lisait trois quarts de texte
 * qui ne le concernaient pas.
 *
 * Le propriétaire a tranché l'ordre des lecteurs : **les écoles, centres et
 * cabinets de formation d'abord** — c'est l'accueil —, puis les élèves, puis
 * les parents. Chacun a sa page, et une porte reste ouverte aux professeurs.
 *
 * --- Où est le texte ------------------------------------------------------
 *
 * Dans `site/contenu.ts`, et la mise en page dans `site/PagePublique.tsx`.
 * Ce fichier ne fait que nommer les quatre pages pour le routeur.
 */
/** La première page du site : celle des professeurs (19/12). */
/** L'accueil (28/12) : une page, pour les élèves et les enseignants d'abord. */
export function Accueil() {
  return <AccueilDuSite />
}

/** La page des enseignants, à `/enseignants` depuis le 28/12. */
export function PageEnseignants() {
  return <PagePublique page={pageDe('professeurs')} />
}

/** La page des écoles, à `/ecoles` depuis le 19/12. */
export function PageEcoles() {
  return <PagePublique page={pageDe('ecoles')} />
}

/** La page des cabinets et centres de formation (31/12). */
export function PageCabinets() {
  return <PagePublique page={pageDe('cabinets')} />
}

export function PageEleves() {
  return <PagePublique page={pageDe('eleves')} />
}

export function PageParents() {
  return <PagePublique page={pageDe('parents')} />
}

