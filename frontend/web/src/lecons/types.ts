/**
 * Les cours de 10e année, à lire (28/12).
 *
 * Demande du propriétaire : « Créer un onglet cours. Ajouter tous les cours de
 * la 10e. Classer par matières les sections. Le cours contient différents
 * chapitres en lecture libre comme un blog, avec tout en bas des boutons pour
 * faire les exercices. »
 *
 * Le contenu vit dans `public/lecons/10e/<matiere>.json`, un fichier par
 * matière, chargé à l'ouverture : il ne pèse rien dans le paquet du site.
 * `public/lecons/10e/index.json` liste les matières et leurs chapitres (titre,
 * résumé, durée) pour la page d'entrée.
 */
import type { IdDeLabo } from '../labo/defis'

export interface CoursDeMatiere {
  /** « maths », « physique », « chimie »… : le nom du fichier. */
  id: string
  nom: string
  niveau: '10e année'
  chapitres: Chapitre[]
}

export interface Chapitre {
  /** Unique dans la matière, en minuscules et tirets : « nombres-reels ». */
  id: string
  titre: string
  /** Une phrase : ce que le chapitre apprend. */
  resume: string
  /** Minutes de lecture, arrondies. */
  duree: number
  /** Le labo qui va avec, s'il y en a un. */
  labo?: IdDeLabo
  sections: Section[]
  /** Trois à cinq phrases à retenir. */
  aRetenir: string[]
  exercices: Exercice[]
}

export interface Section {
  titre: string
  /** Des paragraphes courts : trois phrases au plus chacun. */
  paragraphes: string[]
  /** Une formule ou une règle, en Unicode (x², √, ≤, →), sur une ligne. */
  formule?: string
  exemple?: { enonce: string; solution: string[] }
}

export interface Exercice {
  question: string
  /** Trois ou quatre réponses. */
  choix: string[]
  /** L'indice de la bonne réponse dans `choix`. */
  bonne: number
  /** Pourquoi c'est la bonne : la correction. */
  explication: string
}

/** La page d'entrée : les matières et leurs chapitres, sans leur contenu. */
export interface IndexDesCours {
  niveau: '10e année'
  matieres: {
    id: string
    nom: string
    chapitres: { id: string; titre: string; resume: string; duree: number }[]
  }[]
}
