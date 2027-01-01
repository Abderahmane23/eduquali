// Vérifie les fichiers de cours écrits d'un ou plusieurs niveaux (31/12).
//   node scripts/verifier-lecons.mjs terminale 11e
// Sans argument : tous les niveaux. Rend 1 s'il reste une faute.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { DOSSIERS, LABOS, ORDRE } from './niveaux-des-lecons.mjs'

const RACINE = fileURLToPath(new URL('../public/lecons/', import.meta.url))
const demandes = process.argv.slice(2)
const niveaux = DOSSIERS.filter((n) => demandes.length === 0 || demandes.includes(n.id))
const fautes = []
const faute = (ou, quoi) => fautes.push(`${ou} : ${quoi}`)
const texteOk = (v) => typeof v === 'string' && v.trim().length > 0
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/
// Le produit vouvoie : pas de « tu » adressé au lecteur (hors citations et anglais).
const tutoie = /(?<![\p{L}])(tu|toi|ta|tes)(?![\p{L}\-’'])/iu

for (const niveau of niveaux) {
  const dossier = `${RACINE}${niveau.id}/`
  if (!existsSync(dossier)) continue
  for (const fichier of readdirSync(dossier).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
    const ou = `${niveau.id}/${fichier}`
    let cours
    try {
      cours = JSON.parse(readFileSync(`${dossier}${fichier}`, 'utf-8'))
    } catch (e) {
      faute(ou, `JSON illisible (${e.message})`)
      continue
    }
    const id = fichier.replace('.json', '')
    if (cours.id !== id) faute(ou, `id « ${cours.id} » au lieu de « ${id} »`)
    if (!ORDRE.includes(id)) faute(ou, `matière inconnue (attendues : ${ORDRE.join(', ')})`)
    if (cours.niveau !== niveau.nom) faute(ou, `niveau « ${cours.niveau} » au lieu de « ${niveau.nom} »`)
    if (!texteOk(cours.nom)) faute(ou, 'nom manquant')
    if (niveau.id !== '10e' && cours.aRelire !== true) faute(ou, 'aRelire: true manquant')
    if (!Array.isArray(cours.chapitres) || cours.chapitres.length < 3) faute(ou, 'moins de 3 chapitres')
    const ids = new Set()
    for (const c of cours.chapitres ?? []) {
      const ch = `${ou} › ${c.id}`
      if (!kebab.test(c.id ?? '')) faute(ch, 'id pas en minuscules-et-tirets')
      if (ids.has(c.id)) faute(ch, 'id en double')
      ids.add(c.id)
      if (!texteOk(c.titre)) faute(ch, 'titre manquant')
      if (!texteOk(c.resume)) faute(ch, 'résumé manquant')
      if (!(Number.isInteger(c.duree) && c.duree >= 3 && c.duree <= 40)) faute(ch, 'durée hors de 3 à 40 min')
      if (c.labo !== undefined && !LABOS.includes(c.labo)) faute(ch, `labo inconnu « ${c.labo} »`)
      if (!Array.isArray(c.sections) || c.sections.length < 2) faute(ch, 'moins de 2 sections')
      for (const s of c.sections ?? []) {
        if (!texteOk(s.titre)) faute(ch, 'section sans titre')
        if (!Array.isArray(s.paragraphes) || s.paragraphes.length === 0 || !s.paragraphes.every(texteOk)) faute(ch, `section « ${s.titre} » sans paragraphe`)
        if (s.exemple && !(texteOk(s.exemple.enonce) && Array.isArray(s.exemple.solution) && s.exemple.solution.every(texteOk))) faute(ch, 'exemple incomplet')
      }
      if (!Array.isArray(c.aRetenir) || c.aRetenir.length < 3) faute(ch, 'moins de 3 « à retenir »')
      if (!Array.isArray(c.exercices) || c.exercices.length < 3) faute(ch, 'moins de 3 exercices')
      for (const e of c.exercices ?? []) {
        if (!texteOk(e.question)) faute(ch, 'exercice sans question')
        if (!Array.isArray(e.choix) || e.choix.length < 3 || e.choix.length > 4) faute(ch, `« ${e.question} » : 3 ou 4 choix`)
        if (!(Number.isInteger(e.bonne) && e.bonne >= 0 && e.bonne < (e.choix?.length ?? 0))) faute(ch, `« ${e.question} » : bonne réponse hors des choix`)
        if (!texteOk(e.explication)) faute(ch, `« ${e.question} » : correction manquante`)
      }
      // Le discours rapporté cite des paroles au « tu » : c'est son sujet.
      if (id !== 'anglais' && c.id !== 'discours-rapporte') {
        const texte = JSON.stringify(c).replace(/«[^»]*»/g, '').replace(/“[^”]*”/g, '')
        if (tutoie.test(texte)) faute(ch, 'tutoie le lecteur')
      }
    }
  }
}

if (fautes.length) {
  console.log(`${fautes.length} faute(s) :\n- ${fautes.slice(0, 80).join('\n- ')}`)
  process.exit(1)
}
console.log(`Aucune faute (${niveaux.map((n) => n.id).join(', ')}).`)
