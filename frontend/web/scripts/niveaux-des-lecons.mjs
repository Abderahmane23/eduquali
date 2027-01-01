// Les niveaux des cours écrits (31/12) : un dossier par niveau, sous
// `public/lecons/`. Partagé par l'index et la vérification.
//
// La Terminale a trois séries (décision du 31/12) : ce qui leur est commun
// (français, anglais, histoire, géographie, philosophie) est écrit une fois,
// dans `terminale-commun/` ; chaque série a son dossier pour le reste.
export const NIVEAUX = [
  { id: '7e', nom: '7e année' },
  { id: '8e', nom: '8e année' },
  { id: '9e', nom: '9e année' },
  { id: '10e', nom: '10e année' },
  { id: '11e', nom: '11e année' },
  { id: 'terminale-se', nom: 'Terminale SE', serie: 'Sciences expérimentales', commun: 'terminale-commun' },
  { id: 'terminale-sm', nom: 'Terminale SM', serie: 'Sciences mathématiques', commun: 'terminale-commun' },
  { id: 'terminale-ss', nom: 'Terminale SS', serie: 'Sciences sociales', commun: 'terminale-commun' },
]

/** Les dossiers à vérifier : les niveaux, et le tronc commun de la Terminale. */
export const DOSSIERS = [
  ...NIVEAUX.map((n) => ({ id: n.id, nom: n.nom })),
  { id: 'terminale-commun', nom: 'Terminale' },
]

export const ORDRE = [
  'maths', 'physique', 'chimie', 'svt', 'francais', 'anglais',
  'histoire', 'geographie', 'philosophie', 'economie', 'ecm',
]

export const LABOS = [
  'ohm', 'chute', 'projectile', 'optique', 'fonctions', 'droites', 'triangle', 'balance',
  'stats', 'tangente', 'complexes', 'chimie', 'ph', 'pile', 'genetique', 'phrase',
]
