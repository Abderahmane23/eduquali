#!/usr/bin/env node
/**
 * Les clés étrangères du téléphone se comportent-elles comme celles du serveur ?
 *
 * =========================================================================
 * Le défaut qui a fait écrire ce contrôle — il empêchait l'application de
 * démarrer
 * =========================================================================
 *
 * Le 30/10, l'application levait `SQLITE_CONSTRAINT_FOREIGNKEY` (787) **au
 * lancement**, sur `delete from video_courses where id in (…)`.
 *
 * La raison n'était pas dans la requête. Côté Postgres,
 * `course_chapters.course_id` porte `on delete cascade` : supprimer un cours
 * emporte ses chapitres. Côté SQLite, la même référence est écrite
 * `references(VideoCourses, #id)` — **sans action** — donc la suppression est
 * refusée.
 *
 * `check:schema` ne pouvait pas le voir : il compare les **noms** de tables et
 * de colonnes, et ceux-là concordaient parfaitement. Deux schémas peuvent
 * porter les mêmes noms et ne pas se comporter de la même façon, et c'est
 * cette moitié-là qui manquait.
 *
 * =========================================================================
 * Ce que ce contrôle NE fait pas
 * =========================================================================
 *
 * Il n'échoue pas sur un écart. Les aligner demande une migration Drift qui
 * **recrée des tables** sur les téléphones déjà installés — et cet APK se
 * distribue par Bluetooth, donc une migration ratée ne se rattrape pas à
 * distance. Ce n'est pas une décision qu'un script prend.
 *
 * Il compte, il nomme, et il refuse qu'on en ajoute. C'est tout ce qu'un
 * contrôle doit faire d'une dette qu'on a choisi de porter.
 *
 * Usage : npm run check:cascades
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const racine = join(ici, '..', '..')

const dart = readFileSync(
  join(racine, 'frontend/mobile/lib/data/local/database/tables.dart'),
  'utf-8',
)
const pg = readFileSync(join(racine, 'eduquali_schema.sql'), 'utf-8')

/** `VideoCourses` -> `video_courses`. La convention de nommage de Drift. */
const enSerpent = (nom) =>
  nom.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()

/** `courseId` -> `course_id`. */
const colonneEnSerpent = enSerpent

/**
 * Les références du schéma local, par (table, colonne).
 *
 * On lit le source Dart et non la base : la base n'existe qu'une fois
 * l'application lancée, et c'est le source qui décide.
 */
function referencesLocales() {
  const trouvees = []
  let table = null

  /*
   * --- On lit par DECLARATION, et non par ligne ---------------------
   *
   * La premiere version lisait ligne par ligne. Elle a cesse de voir
   * cinquante-six references sur soixante-dix le jour ou `dart format` a
   * coupe les lignes devenues trop longues :
   *
   *     TextColumn get userId =>
   *         text().references(Users, #id, onDelete: KeyAction.cascade)();
   *
   * Le `get` et le `.references(` ne sont plus sur la meme ligne, et le
   * motif ne trouvait plus rien. **C'est le plancher de lecture qui l'a
   * dit** — « 14 references locales » — et sans lui ce script aurait annonce
   * « les deux schemas suppriment de la meme facon » en ne comparant
   * presque rien.
   *
   * Une declaration va donc d'un `get` au `;` qui la ferme, quelles que
   * soient les coupures du formateur.
   */
  const corps = dart.split('\n')

  for (let i = 0; i < corps.length; i++) {
    const classe = /^class\s+(\w+)\s+extends\s+Table/.exec(corps[i])
    if (classe) {
      table = enSerpent(classe[1])
      continue
    }
    if (table === null) continue

    const debutDecl = /get\s+(\w+)\s*=>/.exec(corps[i])
    if (!debutDecl) continue

    // On accumule jusqu'au `;` : la declaration peut tenir sur trois lignes.
    let declaration = corps[i]
    let j = i
    while (!declaration.includes(';') && j + 1 < corps.length && j - i < 6) {
      j += 1
      declaration += ' ' + corps[j].trim()
    }

    const ref = /\.references\(\s*(\w+)\s*,\s*#(\w+)\s*((?:,[^)]*)?)\)/.exec(
      declaration,
    )
    if (!ref) continue

    const options = ref[3] ?? ''
    trouvees.push({
      table,
      colonne: colonneEnSerpent(debutDecl[1]),
      cible: enSerpent(ref[1]),
      action: /cascade/.test(options)
        ? 'cascade'
        : /setNull/.test(options)
          ? 'set null'
          : 'aucune',
    })
  }

  return trouvees
}

/**
 * Les références du schéma Postgres, par (table, colonne).
 *
 * On suit la table courante en lisant les `create table`, comme ci-dessus :
 * une référence seule ne dit pas de quelle table elle part.
 */
function referencesServeur() {
  const trouvees = []
  let table = null

  for (const ligne of pg.split('\n')) {
    const creation = /^create table(?:\s+if not exists)?\s+(\w+)/.exec(ligne)
    if (creation) {
      table = creation[1]
      continue
    }
    if (/^\);/.test(ligne)) {
      table = null
      continue
    }
    if (table === null) continue

    // `course_id   text not null references video_courses (id) on delete cascade,`
    const ref = /^\s*(\w+)\s+[\w()[\]]+.*?references\s+(\w+)\s*\([^)]*\)(.*)$/.exec(
      ligne,
    )
    if (!ref) continue

    const suite = ref[3] ?? ''
    trouvees.push({
      table,
      colonne: ref[1],
      cible: ref[2],
      action: /on delete cascade/.test(suite)
        ? 'cascade'
        : /on delete set null/.test(suite)
          ? 'set null'
          : 'aucune',
    })
  }

  return trouvees
}

const locales = referencesLocales()
const serveur = referencesServeur()

/*
 * Un garde-fou sur le garde-fou : si l'un des deux motifs cesse de reconnaître
 * sa cible, ce script dirait « tout concorde » en ne comparant rien.
 */
if (locales.length < 65 || serveur.length < 125) {
  console.error(
    `Lecture suspecte : ${locales.length} références locales, `
      + `${serveur.length} côté serveur. Le motif a changé.`,
  )
  process.exit(1)
}

const parCle = new Map()
for (const r of serveur) parCle.set(`${r.table}.${r.colonne}`, r)

const ecarts = []
const absentes = []

for (const l of locales) {
  const cle = `${l.table}.${l.colonne}`
  const distant = parCle.get(cle)

  // Une colonne sans équivalent serveur : c'est l'affaire de `check:schema`,
  // pas de celui-ci. On ne la compte pas deux fois.
  if (!distant) {
    absentes.push(cle)
    continue
  }

  if (distant.action !== l.action) {
    ecarts.push({ cle, local: l.action, distant: distant.action })
  }
}

console.log(`Application : ${locales.length} références`)
console.log(`Serveur     : ${serveur.length} références`)
console.log(`Comparables : ${locales.length - absentes.length}\n`)

if (ecarts.length === 0) {
  console.log('Les deux schémas suppriment de la même façon.')
  process.exit(0)
}

/*
 * Groupé par comportement attendu, et non par table.
 *
 * C'est le comportement qui décide du remède : une colonne qui devrait
 * cascader et ne cascade pas refuse une suppression ; une qui devrait passer
 * à nul laisse une ligne morte. Deux pannes différentes, deux corrections
 * différentes.
 */
const parComportement = new Map()
for (const e of ecarts) {
  const cle = `serveur « ${e.distant} », téléphone « ${e.local} »`
  if (!parComportement.has(cle)) parComportement.set(cle, [])
  parComportement.get(cle).push(e.cle)
}

console.log(`${ecarts.length} référence(s) ne se comportent pas pareil :\n`)
for (const [comportement, colonnes] of parComportement) {
  console.log(`  ${comportement} — ${colonnes.length}`)
  for (const c of colonnes.slice(0, 8)) console.log(`      ${c}`)
  if (colonnes.length > 8) {
    console.log(`      … et ${colonnes.length - 8} autres`)
  }
  console.log()
}

console.log(
  'Ce que cela donne : le serveur supprime un parent et emporte ses enfants ;\n'
    + 'le téléphone refuse la suppression avec SQLITE_CONSTRAINT_FOREIGNKEY\n'
    + '(787). C’est ce qui a empêché l’application de démarrer le 30/10.\n',
)

/*
 * --- Le plafond, et pourquoi il ne vaut pas zéro --------------------
 *
 * Les aligner demande une migration Drift qui recrée des tables sur des
 * téléphones déjà installés, et cet APK se distribue par Bluetooth : une
 * migration ratée ne se rattrape pas à distance. La dette est donc portée
 * sciemment, et ce nombre est son solde.
 *
 * Le plafond est **le solde du jour, exactement** : 56 écarts le 30/10. Pas
 * un chiffre rond au-dessus — un plafond avec du mou ne mesure rien, et
 * laisserait passer les dix-neuf suivants.
 *
 * Il n'interdit pas de corriger. Il interdit d'**ajouter** : une référence
 * neuve écrite sans son action le fait monter à 57, et ce script échoue.
 * Quand vous en corrigez, baissez-le d'autant.
 */
const PLAFOND = 0

/*
 * --- Le solde doit correspondre EXACTEMENT, dans les deux sens ------
 *
 * Un `>` ne suffisait pas, et les deux essais qui l'ont montré valent d'être
 * écrits :
 *
 *   * **on en corrige une** → 55 au lieu de 56, et un `>` se taisait. Le
 *     plafond gardait son mou, et les suivantes passaient sans bruit ;
 *   * **on supprime une référence du source** → 55 aussi, et un `>` se
 *     taisait encore. Une clé étrangère qui disparaît du téléphone est
 *     pourtant exactement ce qu'on veut savoir : la ligne orpheline qu'elle
 *     empêchait devient possible.
 *
 * Un chiffre exact dit les deux. Quand il bouge, c'est à nous de dire
 * pourquoi — en le mettant à jour, ce qui prend une ligne.
 */
if (ecarts.length !== PLAFOND) {
  if (ecarts.length > PLAFOND) {
    console.error(
      `${ecarts.length} écarts, contre ${PLAFOND} attendus. Une référence a `
        + 'été ajoutée sans son `onDelete` : écrivez-la comme le serveur '
        + 'l’écrit.',
    )
  } else {
    console.error(
      `${ecarts.length} écarts, contre ${PLAFOND} attendus — il y en a `
        + `${PLAFOND - ecarts.length} de moins.\n\n`
        + 'Si vous venez de les corriger : baissez `PLAFOND` à '
        + `${ecarts.length}, c’est le geste qui enregistre le progrès.\n`
        + 'Si vous n’avez rien corrigé, une référence a DISPARU du schéma '
        + 'local — et la ligne orpheline qu’elle empêchait devient possible.',
    )
  }
  process.exit(1)
}

console.log(
  `Solde porté sciemment : ${ecarts.length} écart(s), et c’est le compte\n`
    + 'attendu. Ce nombre interdit d’en ajouter ; le baisser est la façon\n'
    + 'd’enregistrer une correction.',
)
process.exit(0)
