// L'index des cours écrits (28/12, tous les niveaux depuis le 31/12) : pour
// chaque niveau, les matières et leurs chapitres, sans leur contenu ; et la
// liste des niveaux disponibles (`public/lecons/niveaux.json`).
//
// À relancer après chaque changement d'un fichier de matière :
//   npm run lecons
// L'épreuve `lecons.test.ts` refuse un index qui ne suit plus les fichiers.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { NIVEAUX, ORDRE } from './niveaux-des-lecons.mjs'

const RACINE = fileURLToPath(new URL('../public/lecons/', import.meta.url))
const disponibles = []

const matiereDe = (dossier, id) => {
  const cours = JSON.parse(readFileSync(`${RACINE}${dossier}/${id}.json`, 'utf-8'))
  return {
    id: cours.id,
    nom: cours.nom,
    ...(cours.aRelire ? { aRelire: true } : {}),
    // Le dossier, quand la matière vient du tronc commun de la Terminale.
    ...(dossier.endsWith('-commun') ? { dossier } : {}),
    chapitres: cours.chapitres.map((c) => ({ id: c.id, titre: c.titre, resume: c.resume, duree: c.duree })),
  }
}

for (const niveau of NIVEAUX) {
  const dossier = `${RACINE}${niveau.id}/`
  const matieres = ORDRE.flatMap((id) => {
    if (existsSync(`${dossier}${id}.json`)) return [matiereDe(niveau.id, id)]
    if (niveau.commun && existsSync(`${RACINE}${niveau.commun}/${id}.json`)) return [matiereDe(niveau.commun, id)]
    return []
  })
  if (matieres.length === 0) continue
  mkdirSync(dossier, { recursive: true })
  writeFileSync(`${dossier}index.json`, `${JSON.stringify({ niveau: niveau.nom, ...(niveau.serie ? { serie: niveau.serie } : {}), matieres }, null, 2)}\n`, 'utf-8')
  const chapitres = matieres.reduce((n, m) => n + m.chapitres.length, 0)
  disponibles.push({ id: niveau.id, nom: niveau.nom, ...(niveau.serie ? { serie: niveau.serie } : {}), matieres: matieres.length, chapitres })
  console.log(`${niveau.nom} : ${matieres.length} matières, ${chapitres} chapitres`)
}

writeFileSync(`${RACINE}niveaux.json`, `${JSON.stringify({ niveaux: disponibles }, null, 2)}\n`, 'utf-8')
