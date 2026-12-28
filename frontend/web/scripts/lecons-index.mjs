// L'index des cours de 10e (28/12) : les matières et leurs chapitres, sans
// leur contenu, pour la page d'entrée de l'onglet « Cours ».
//
// À relancer après chaque changement d'un fichier de matière :
//   npm run lecons
// L'épreuve `lecons.test.ts` refuse un index qui ne suit plus les fichiers.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DOSSIER = fileURLToPath(new URL('../public/lecons/10e/', import.meta.url))
export const ORDRE = ['maths', 'physique', 'chimie', 'svt', 'francais', 'anglais', 'histoire', 'geographie', 'ecm']

const matieres = ORDRE.filter((id) => existsSync(`${DOSSIER}${id}.json`)).map((id) => {
  const cours = JSON.parse(readFileSync(`${DOSSIER}${id}.json`, 'utf-8'))
  return {
    id: cours.id,
    nom: cours.nom,
    chapitres: cours.chapitres.map((c) => ({ id: c.id, titre: c.titre, resume: c.resume, duree: c.duree })),
  }
})

writeFileSync(`${DOSSIER}index.json`, `${JSON.stringify({ niveau: '10e année', matieres }, null, 2)}\n`, 'utf-8')
console.log(`${matieres.length} matières, ${matieres.reduce((n, m) => n + m.chapitres.length, 0)} chapitres`)
