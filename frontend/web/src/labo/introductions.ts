import type { IdDeLabo } from './defis'

/**
 * L'entrée de chaque labo (28/12).
 *
 * Demande du propriétaire : « pour chaque exercice, commencer par une
 * définition du concept et l'objectif, ensuite demander une action simple
 * pour débuter ; ensuite cela laisse place aux 5 défis ».
 *
 * Une phrase par ligne, vingt mots au plus : le labo montrait trop de texte,
 * et la consigne du jour était de le réduire au tiers.
 */
export interface Introduction {
  /** Le concept, en une phrase. */
  definition: string
  /** Ce que l'élève saura faire en sortant. */
  objectif: string
  /** Le premier geste : simple, et fait sur le labo lui-même. */
  geste: string
}

export const INTRODUCTIONS: Record<IdDeLabo, Introduction> = {
  ohm: {
    definition: 'La loi d’Ohm relie la tension, la résistance et le courant qui traverse un circuit.',
    objectif: 'Prévoir le courant à partir de la tension et des résistances.',
    geste: 'Fermez l’interrupteur, puis regardez la lampe.',
  },
  chute: {
    definition: 'Une chute libre est le mouvement d’un objet lâché, soumis à son seul poids.',
    objectif: 'Calculer la durée et la vitesse d’une chute selon la hauteur et l’astre.',
    geste: 'Lâchez la bille.',
  },
  projectile: {
    definition: 'Un objet lancé suit une courbe, la parabole, que la pesanteur fait retomber.',
    objectif: 'Trouver l’angle et la poussée qui envoient le projectile où vous voulez.',
    geste: 'Tirez le projectile une première fois.',
  },
  optique: {
    definition: 'Une lentille convergente rassemble la lumière et forme l’image d’un objet.',
    objectif: 'Placer l’objet pour obtenir l’image voulue : réelle ou virtuelle, grande ou petite.',
    geste: 'Rapprochez l’objet de la lentille.',
  },
  fonctions: {
    definition: 'Une fonction associe à chaque nombre x un nombre f(x) ; sa courbe la dessine.',
    objectif: 'Régler une fonction affine ou du second degré et lire sa courbe.',
    geste: 'Changez le coefficient de x.',
  },
  droites: {
    definition: 'Deux points définissent une droite ; le vecteur va du premier au second.',
    objectif: 'Calculer le coefficient directeur de la droite et les coordonnées du vecteur AB.',
    geste: 'Déplacez le point B.',
  },
  triangle: {
    definition: 'Dans un triangle rectangle, sinus, cosinus et tangente relient un angle à ses côtés.',
    objectif: 'Calculer un angle à partir de deux côtés.',
    geste: 'Allongez le côté opposé.',
  },
  balance: {
    definition: 'Une équation est une balance : ce qu’on fait d’un côté, on le fait de l’autre.',
    objectif: 'Isoler x pour trouver sa valeur.',
    geste: 'Faites un premier geste sur les deux plateaux.',
  },
  stats: {
    definition: 'Les statistiques résument une série de notes : moyenne, médiane, étendue.',
    objectif: 'Voir comment chaque note change la moyenne et la médiane de la classe.',
    geste: 'Ajoutez un élève à une note.',
  },
  tangente: {
    definition: 'La tangente touche la courbe en un point ; son coefficient directeur est le nombre dérivé.',
    objectif: 'Lire le nombre dérivé en un point de la courbe.',
    geste: 'Déplacez le point sur la courbe.',
  },
  complexes: {
    definition: 'Un nombre complexe z = a + ib est un point du plan.',
    objectif: 'Lire le module et l’argument de z, et ses transformations.',
    geste: 'Changez la partie imaginaire.',
  },
  chimie: {
    definition: 'Une équation est équilibrée quand chaque atome est aussi nombreux des deux côtés.',
    objectif: 'Trouver les coefficients qui équilibrent la réaction.',
    geste: 'Ajoutez une molécule avec le bouton +.',
  },
  ph: {
    definition: 'Le pH mesure l’acidité d’une solution, de 0 (très acide) à 14 (très basique).',
    objectif: 'Reconnaître une solution acide, neutre ou basique, et l’effet d’une dilution.',
    geste: 'Choisissez une solution.',
  },
  pile: {
    definition: 'Une pile produit du courant quand deux métaux différents échangent des électrons.',
    objectif: 'Choisir les deux lames qui donnent la tension voulue.',
    geste: 'Changez la lame de droite.',
  },
  genetique: {
    definition: 'Un croisement combine un caractère de chaque parent ; l’allèle dominant s’exprime.',
    objectif: 'Prévoir la part de chaque caractère chez les descendants.',
    geste: 'Choisissez le premier parent.',
  },
  phrase: {
    definition: 'Une phrase suit un ordre : sujet, verbe, puis compléments.',
    objectif: 'Remettre les morceaux d’une phrase dans l’ordre, en français ou en anglais.',
    geste: 'Choisissez la langue, puis posez le premier morceau.',
  },
}
