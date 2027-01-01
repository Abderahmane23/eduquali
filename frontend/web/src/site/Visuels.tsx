import type { ReactNode } from 'react'

import { Progress } from '../components/ui'
import type { Visuel } from './contenu'

/**
 * Ce que le site montre du produit : ses vrais écrans.
 *
 * --- Des écrans, pas des illustrations ----------------------------------
 *
 * Aucune preuve n'existe encore — ni témoignage, ni chiffre d'usage — et le
 * propriétaire a demandé de n'en inventer aucune. Ce qui reste à montrer est
 * le produit lui-même : on reconnaît un outil qui existe, et on cesse de se
 * demander si c'est un projet.
 *
 * Demande du propriétaire, 15/12 : de vraies captures de l'application
 * mobile, à la place des cartes dessinées. Neuf en viennent ; les autres
 * viennent de l'application web à la taille d'un téléphone : le tableau de
 * l'école et les candidatures, puis, le 22/12, le laboratoire, le quiz, la
 * bibliothèque, l'accueil de l'élève et le groupe d'une classe.
 * `scripts/ecrans_du_site.py` dit comment les refaire — à chaque fois qu'un
 * écran change.
 *
 * --- Ce qu'elles ne montrent pas -----------------------------------------
 *
 * Ni numéro, ni tutoiement, ni établissement réel. Les captures du 14/12
 * portaient les deux premiers et un prix, et avaient été écartées pour cela :
 * les données d'exemple sont maintenant choisies pour le site. Une seule
 * exception au prix, demandée le 22/12 : la bibliothèque montre des cours à
 * vendre, donc le prix de chacun, sous « vendus au prix que vous fixez ».
 *
 * --- Un exemple se dit ----------------------------------------------------
 *
 * Les noms et les nombres sont inventés, et chaque écran le dit : « Exemple ».
 * Sans ce mot, « 121 présences sur 148 » se lirait comme un résultat mesuré
 * chez un client.
 */

interface Ecran {
  alt: string
  /**
   * Une pièce de l'écran, agrandie et posée devant : c'est elle qui bouge,
   * une image ne le fait pas. Pour les écrans qui ont un chiffre à montrer.
   */
  devant?: ReactNode
}

const ECRANS: Record<Visuel, Ecran> = {
  tableau: {
    alt: 'Tableau de bord d’une école : 121 présences sur 148, sur trente jours',
    devant: (
      <>
        {[
          { nom: '10e année A', suivies: 54, places: 60 },
          { nom: 'Terminale SM', suivies: 36, places: 40 },
        ].map((classe) => (
          <div className="barres__ligne" key={classe.nom}>
            <div className="barres__tete">
              <strong>{classe.nom}</strong>
              <span>
                {classe.suivies} sur {classe.places}
              </span>
            </div>
            <Progress value={classe.suivies / classe.places} label={classe.nom} />
          </div>
        ))}
      </>
    ),
  },
  classe: {
    alt: 'La classe d’un professeur : le nom de chaque élève, « Inscrit » ou « Invité »',
  },
  direct: {
    alt: 'Un cours en direct vu par le professeur : dix élèves en salle, douze inscrits',
    devant: (
      <span className="small">
        <strong>12 inscrits</strong>, 10 en salle
      </span>
    ),
  },
  seances: {
    alt: 'Les séances d’un élève : la prochaine, et une séance passée avec son enregistrement',
  },
  preuve: {
    alt: 'La présence d’une élève : « Aïssatou était là », 52 minutes suivies sur 60',
  },
  candidature: {
    alt: 'Les candidatures reçues par une école, avec « Écarter » et « Retenir »',
  },
  annonce: {
    alt: 'Les annonces d’une école en ligne, et le nombre d’affichages de chacune',
  },
  cours: {
    alt: 'Un cours enregistré : son professeur, sa durée et ses chapitres',
  },
  catalogue: {
    alt: 'La bibliothèque des cours vidéo : chaque cours avec son professeur, son prix et ses chapitres',
  },
  offres: {
    alt: 'Les offres d’emploi publiées par des établissements, vues par un professeur',
  },
  fiche: {
    alt: 'La fiche d’une professeure : identité, diplôme et compétence vérifiés, classes enseignées',
  },
  assistant: {
    alt: 'L’assistant explique le théorème de Thalès en posant une question à l’élève',
  },
  'page-prof': {
    alt: 'La page d’un professeur : ses prochaines séances, chacune avec son prix et « Réserver »',
  },
  'tableau-prof': {
    alt: 'Le tableau de bord d’un professeur : ses élèves, ses places vendues et ce qu’il peut retirer',
  },
  studio: {
    alt: 'Le Studio IA d’un professeur : un cours sur les fonctions affines, et le plan proposé par l’IA',
  },
  'tableau-marque': {
    alt: 'Le tableau de bord d’un établissement à ses couleurs : son logo, ses boutons et ses chiffres en vert',
  },
  lecon: {
    alt: 'Un chapitre du cours de physique de 10e année, ouvert sur un téléphone',
  },
  labo: {
    alt: 'Le laboratoire d’électricité : un circuit en série, la lampe allumée et le défi du jour',
  },
  quiz: {
    alt: 'Un quiz corrigé : la bonne réponse, « Elle diminue », est en vert, avec le mot « Juste »',
  },
  classement: {
    alt: 'L’accueil d’une élève : ses points, sa place au classement, sa série et ses badges',
  },
  groupe: {
    alt: 'Le groupe d’une classe : le professeur annonce un devoir, une élève pose sa question',
  },
  rejoindre: {
    alt: 'Le lien d’une classe, aux couleurs de l’établissement : l’élève demande à rejoindre la Terminale A',
  },
  invitation: {
    alt: 'Une classe créée avec une liste collée : chaque élève sans compte reçoit un SMS avec le lien',
  },
}

export function VisuelDuSite({
  nom,
  prioritaire,
}: {
  nom: Visuel
  /** L'écran du haut de page : chargé tout de suite, pas à l'approche. */
  prioritaire?: boolean
}) {
  const ecran = ECRANS[nom]
  return (
    <div className={ecran.devant ? 'visuel visuel--devant' : 'visuel'}>
      <div className="telephone">
        {/* Deux tailles : le téléphone affiche l'écran sur 272 px, et un
            écran ordinaire n'a pas à télécharger la version dense. */}
        <img
          src={`/ecrans/${nom}.webp`}
          srcSet={`/ecrans/${nom}-280.webp 280w, /ecrans/${nom}.webp 560w`}
          sizes="272px"
          alt={ecran.alt}
          width={560}
          height={867}
          decoding="async"
          loading={prioritaire ? 'eager' : 'lazy'}
          fetchPriority={prioritaire ? 'high' : 'auto'}
        />
      </div>
      {ecran.devant ? (
        // Redite agrandie de l'écran : l'image porte déjà son texte.
        <div className="visuel__devant" aria-hidden="true">
          {ecran.devant}
        </div>
      ) : null}
    </div>
  )
}
