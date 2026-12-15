import type { ReactNode } from 'react'

import { Anneau } from '../components/Anneau'
import { Annotation, LigneDuTemps, Quinze, Surlignage } from '../components/kit'
import { Chip, Progress } from '../components/ui'
import type { Visuel } from './contenu'

/**
 * Ce que le site montre du produit.
 *
 * --- Des écrans, pas des illustrations ----------------------------------
 *
 * Aucune preuve n'existe encore — ni témoignage, ni chiffre d'usage — et le
 * propriétaire a demandé de n'en inventer aucune. Ce qui reste à montrer est
 * le produit lui-même : on reconnaît un outil qui existe, et on cesse de se
 * demander si c'est un projet.
 *
 * Des **cartes dessinées avec les composants de l'application** — le même
 * anneau, les mêmes barres, les mêmes quinze places, les mêmes pastilles que
 * dans le produit. Elles restent nettes à toute taille et suivent la charte
 * si elle change.
 *
 * Aucune **capture**. Celles de l'application ont été écartées le 14/12 :
 * elles montraient des prix (« 25 000 GNF »), que le propriétaire ne veut pas
 * sur le site, du tutoiement, que le produit n'emploie plus, et des numéros
 * de téléphone d'exemple qui ressemblaient à des vrais. La dernière, la preuve
 * de présence, est partie le 15/12 : coupée au ras de son titre, floue sur un
 * grand écran, et la seule à ne pas dire « Exemple ».
 *
 * --- Un exemple se dit ----------------------------------------------------
 *
 * Les noms et les nombres de ces cartes sont inventés pour l'illustration, et
 * chacune le dit : « Exemple ». Sans ce mot, « 18 présences sur 20 » se
 * lirait comme un résultat mesuré chez un client.
 */

function Exemple() {
  return <span className="visuel__exemple">Exemple</span>
}

/** Le tableau de bord d'une école : l'anneau, et une barre par classe. */
function Tableau() {
  const classes = [
    { nom: '10e année A', suivies: 9, places: 10 },
    { nom: '11e année A', suivies: 6, places: 8 },
    { nom: 'Terminale SM', suivies: 3, places: 4 },
  ]
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="visuel__presence">
        <Anneau valeur={18 / 22} description="Exemple : 18 présences sur 22 places">
          <span className="anneau__nombre">18</span>
          <span className="anneau__sur">sur 22</span>
        </Anneau>
        <div className="stack stack--tight">
          <strong className="carte-titre">Présence de vos élèves</strong>
          <span className="small">sur les 7 derniers jours</span>
          <Annotation>Compté à la minute</Annotation>
        </div>
      </div>
      <ul className="barres">
        {classes.map((classe) => (
          <li className="barres__ligne" key={classe.nom}>
            <div className="barres__tete">
              <strong>{classe.nom}</strong>
              <span>
                {classe.suivies} sur {classe.places}
              </span>
            </div>
            <Progress value={classe.suivies / classe.places} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Une candidature reçue, avec ce qui a été vérifié. */
function Candidature() {
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong className="carte-titre">Mariama Condé</strong>
          <Chip tone="attente">À traiter</Chip>
        </div>
        <span className="small">
          Professeur de mathématiques, Terminale · Conakry
        </span>
        <div className="visuel__pastilles">
          <Chip tone="ok">Identité vérifiée</Chip>
          <Chip tone="ok">Diplôme vérifié</Chip>
        </div>
      </div>
    </div>
  )
}

/** La fiche d'un professeur, telle qu'une famille ou une école la lit. */
function Fiche() {
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="visuel__tete">
        <strong className="visuel__titre">Mariama Condé</strong>
        <span className="small">Professeur · Conakry</span>
        <div className="visuel__pastilles">
          <Chip tone="ok">Identité vérifiée</Chip>
          <Chip tone="ok">Diplôme vérifié</Chip>
        </div>
      </div>
      <ul className="visuel__liste">
        <li>
          <span>Mathématiques</span>
          <span>10e à Terminale</span>
        </li>
        <li>
          <span>Physique</span>
          <span>10e et 11e année</span>
        </li>
      </ul>
    </div>
  )
}

/** Une mise en avant, et le nombre de familles qui l'ont vue. */
function Annonce() {
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong className="carte-titre">Inscriptions ouvertes pour la rentrée</strong>
          <Chip tone="ok">En ligne</Chip>
        </div>
        <p className="visuel__chiffre">
          <span className="indicateur__valeur">142</span>
          <span>familles atteintes</span>
        </p>
      </div>
    </div>
  )
}

/** Une classe : ses élèves, et qui a déjà rejoint. Aucun numéro. */
function Classe() {
  const eleves = [
    { nom: 'Mariama Diallo', inscrit: true },
    { nom: 'Kadiatou Bah', inscrit: true },
    { nom: 'Ibrahima Sow', inscrit: false },
  ]
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="row row--between">
        <strong className="carte-titre">10e année A</strong>
        <span className="small">3 élèves</span>
      </div>
      <ul className="visuel__liste">
        {eleves.map((eleve) => (
          <li key={eleve.nom}>
            <span>{eleve.nom}</span>
            <Chip tone={eleve.inscrit ? 'ok' : 'attente'}>
              {eleve.inscrit ? 'Inscrit' : 'Invité'}
            </Chip>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Une séance en direct : ses quinze places, et celles qui sont prises. */
function Direct() {
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="stack stack--tight">
        <div className="row row--between">
          <strong className="carte-titre">Mathématiques</strong>
          <Chip tone="violette">En direct</Chip>
        </div>
        <span className="small">10e année · samedi, 16 h 00 · M. Diallo</span>
      </div>
      <div className="visuel__places">
        <Quinze prises={12} label="Exemple : 12 places prises sur 15" />
        <span className="small">
          <strong>12 places prises</strong> sur 15
        </span>
      </div>
    </div>
  )
}

/** Un cours enregistré : ses chapitres. Aucun prix. */
function Cours() {
  const chapitres = [
    { titre: 'Les fonctions affines', duree: '18 min' },
    { titre: 'Le sens de variation', duree: '22 min' },
    { titre: 'Exercices corrigés', duree: '15 min' },
  ]
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="stack stack--tight">
        <strong className="carte-titre">Les fonctions</strong>
        <span className="small">Mathématiques · 11e année</span>
      </div>
      <ol className="visuel__liste">
        {chapitres.map((chapitre) => (
          <li key={chapitre.titre}>
            <span>{chapitre.titre}</span>
            <span className="small">{chapitre.duree}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** La preuve de présence : les minutes suivies, au surligneur. */
function Preuve() {
  return (
    <div className="visuel visuel--carte">
      <Exemple />
      <div className="visuel__tete">
        <strong className="visuel__titre">
          Aïssatou <Surlignage>était là.</Surlignage>
        </strong>
        <span className="small">Mathématiques · 10e année · samedi, 16 h 00</span>
      </div>
      <p className="visuel__chiffre">
        <span className="indicateur__valeur">52</span>
        <span>minutes sur 60</span>
      </p>
      <LigneDuTemps minutesSuivies={52} minutesTotales={60} debutMinute={4} />
      <ul className="visuel__liste">
        <li>
          <span>Heure d’arrivée</span>
          <span>16 h 04</span>
        </li>
        <li>
          <span>Réponses au professeur</span>
          <span>3 sur 3</span>
        </li>
      </ul>
    </div>
  )
}

const VISUELS: Record<Visuel, () => ReactNode> = {
  tableau: Tableau,
  classe: Classe,
  direct: Direct,
  preuve: Preuve,
  candidature: Candidature,
  fiche: Fiche,
  annonce: Annonce,
  cours: Cours,
}

export function VisuelDuSite({ nom }: { nom: Visuel }) {
  const Carte = VISUELS[nom]
  return <Carte />
}
