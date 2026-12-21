import type { ContenuDesFiches } from '../api/server'

/**
 * L'exemple du site public (21/12, lot 4) : ce qu'un élève obtient à partir
 * d'un cours. Écrit à la main, et non tiré par l'IA à chaque visite : il ne
 * coûte rien, ne peut pas être détourné, et il est marqué « Exemple ».
 *
 * Le sujet est au programme de SVT du collège et du lycée. Chaque fait est
 * vérifiable dans un manuel ; rien n'est propre à un manuel en particulier.
 */
export const EXEMPLE_DE_FICHES: ContenuDesFiches = {
  titre: 'La photosynthèse',
  matiere: 'SVT',
  resume:
    'La photosynthèse est la fabrication de matière organique par les plantes vertes, à partir de l’énergie lumineuse. '
    + 'Elle se déroule dans les chloroplastes des cellules des feuilles, grâce à la chlorophylle.\n'
    + 'La plante absorbe le dioxyde de carbone de l’air par les stomates, et l’eau du sol par les racines. '
    + 'Avec l’énergie de la lumière, elle fabrique du glucose et rejette du dioxygène.\n'
    + 'L’équation bilan s’écrit : 6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂. '
    + 'Le glucose produit peut être stocké sous forme d’amidon.\n'
    + 'Sans lumière, la photosynthèse s’arrête ; la respiration de la plante, elle, continue le jour comme la nuit.',
  carte: {
    centre: 'Photosynthèse',
    branches: [
      { titre: 'Où ?', idees: ['Dans les feuilles', 'Dans les chloroplastes', 'Grâce à la chlorophylle'] },
      { titre: 'Ce qui entre', idees: ['Dioxyde de carbone, par les stomates', 'Eau, par les racines', 'Énergie lumineuse'] },
      { titre: 'Ce qui sort', idees: ['Glucose, stocké en amidon', 'Dioxygène, rejeté dans l’air'] },
      { titre: 'Équation', idees: ['6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂'] },
      { titre: 'La nuit', idees: ['Pas de lumière : la photosynthèse s’arrête', 'La respiration continue'] },
    ],
  },
  fiches: [
    { recto: 'Où se déroule la photosynthèse ?', verso: 'Dans les chloroplastes des cellules des feuilles, qui contiennent la chlorophylle.' },
    { recto: 'Quel gaz la plante absorbe-t-elle ?', verso: 'Le dioxyde de carbone (CO₂), qui entre par les stomates des feuilles.' },
    { recto: 'Quel gaz la plante rejette-t-elle ?', verso: 'Le dioxygène (O₂).' },
    { recto: 'D’où vient l’énergie de la photosynthèse ?', verso: 'De la lumière, captée par la chlorophylle.' },
    { recto: 'Quelle matière organique est fabriquée ?', verso: 'Le glucose (C₆H₁₂O₆), qui peut être stocké sous forme d’amidon.' },
    { recto: 'Que se passe-t-il la nuit ?', verso: 'La photosynthèse s’arrête faute de lumière ; la respiration continue.' },
  ],
  qcm: [
    {
      question: 'Dans quel organite a lieu la photosynthèse ?',
      reponses: ['Le noyau', 'La mitochondrie', 'Le chloroplaste', 'La vacuole'],
      juste: 2,
      explication: 'Le chloroplaste contient la chlorophylle, qui capte la lumière.',
    },
    {
      question: 'Par où le dioxyde de carbone entre-t-il dans la feuille ?',
      reponses: ['Par les racines', 'Par les stomates', 'Par la tige', 'Par les fleurs'],
      juste: 1,
      explication: 'Les stomates sont de petites ouvertures à la surface des feuilles.',
    },
    {
      question: 'Quel gaz la photosynthèse rejette-t-elle ?',
      reponses: ['Le dioxygène', 'Le diazote', 'Le dioxyde de carbone', 'Le méthane'],
      juste: 0,
      explication: 'Le dioxygène rejeté provient de l’eau absorbée par la plante.',
    },
    {
      question: 'Que fabrique la plante par la photosynthèse ?',
      reponses: ['Du glucose', 'Des sels minéraux', 'De l’eau salée', 'Du diazote'],
      juste: 0,
      explication: 'Le glucose est la matière organique de base, stockée ensuite en amidon.',
    },
    {
      question: 'Sans lumière, que devient la photosynthèse ?',
      reponses: ['Elle s’accélère', 'Elle s’arrête', 'Elle ne change pas', 'Elle passe dans les racines'],
      juste: 1,
      explication: 'La lumière fournit l’énergie : sans elle, la photosynthèse s’arrête.',
    },
  ],
}
