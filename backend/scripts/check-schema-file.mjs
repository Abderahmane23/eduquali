/**
 * Relit `eduquali_schema.sql` en cherchant ce qui casserait a l'execution.
 *
 * Different de `check-sql.mjs`, qui verifie chaque migration isolement. Ici le
 * fichier est joue **en une fois sur une base vide**, et c'est la que les
 * conflits entre migrations apparaissent : deux tables du meme nom, deux
 * politiques du meme nom sur la meme table, une cle etrangere vers une table
 * creee plus bas.
 *
 * --- Pourquoi un vrai analyseur lexical et non des expressions regulieres ---
 *
 * La premiere version de ce script nettoyait les chaines avec
 * `/'(?:[^']|'')*'/g`. Resultat : elle avalait les deux tiers du fichier — 49
 * tables devenaient 22, 81 politiques devenaient 23 — et annonçait « rien a
 * signaler » parce qu'elle ne voyait plus rien. Un controle aveugle est pire
 * qu'aucun controle : il rassure.
 *
 * SQL ne se lexe pas avec une expression reguliere. Les chaines s'echappent en
 * doublant l'apostrophe, les corps de fonction sont delimites par des
 * etiquettes a dollars imbricables (`$$`, `$f$`), et un seul desequilibre fait
 * glisser toutes les correspondances suivantes. Trente lignes de parcours
 * caractere par caractere sont justes ; une expression reguliere ne l'est pas.
 *
 * Il ne remplace pas un vrai Postgres. Il attrape la classe d'erreurs qui
 * ferait echouer le collage a la ligne 1 400, apres avoir cree la moitie du
 * schema.
 *
 * Usage : node scripts/check-schema-file.mjs
 */

import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const fichier = join(here, '..', '..', 'eduquali_schema.sql')
const brut = readFileSync(fichier, 'utf8')

/**
 * Remplace commentaires, chaines et corps de fonction par des blancs.
 *
 * Les positions sont conservees — chaque caractere retire laisse un espace —
 * pour que les numeros de ligne signales correspondent au fichier.
 */
function nettoyer(source) {
  const sortie = Array.from(source)
  /** Les corps delimites par une etiquette a dollars, tels qu'ils etaient. */
  const corps = []
  const blanchir = (debut, fin) => {
    for (let k = debut; k < fin && k < sortie.length; k++) {
      if (sortie[k] !== '\n') sortie[k] = ' '
    }
  }

  let i = 0
  while (i < source.length) {
    // Commentaire de ligne.
    if (source.startsWith('--', i)) {
      const fin = source.indexOf('\n', i)
      blanchir(i, fin < 0 ? source.length : fin)
      i = fin < 0 ? source.length : fin
      continue
    }
    // Commentaire de bloc.
    if (source.startsWith('/*', i)) {
      const fin = source.indexOf('*/', i + 2)
      const stop = fin < 0 ? source.length : fin + 2
      blanchir(i, stop)
      i = stop
      continue
    }
    // Identifiant entre guillemets : son contenu est garde — c'est le nom
    // d'une politique, et c'est precisement ce qu'on veut comparer. On le
    // traverse sans l'interpreter, parce qu'une apostrophe y est litterale :
    // « "candidatures : depot par l'enseignant" ». Sans ce cas, cette
    // apostrophe ouvrait une fausse chaine qui blanchissait les neuf
    // instructions suivantes, et le rapport annonçait tout va bien.
    if (source[i] === '"') {
      let j = i + 1
      while (j < source.length) {
        if (source[j] === '"') {
          if (source[j + 1] === '"') {
            j += 2
            continue
          }
          break
        }
        j++
      }
      i = j + 1
      continue
    }
    // Chaine : l'apostrophe se double pour s'echapper.
    if (source[i] === "'") {
      let j = i + 1
      while (j < source.length) {
        if (source[j] === "'") {
          if (source[j + 1] === "'") {
            j += 2
            continue
          }
          break
        }
        j++
      }
      blanchir(i + 1, j)
      i = j + 1
      continue
    }
    // Corps delimite par une etiquette a dollars : $$, $f$, $body$…
    const dollar = /^\$([a-z_0-9]*)\$/i.exec(source.slice(i, i + 32))
    if (dollar) {
      const marque = dollar[0]
      const fin = source.indexOf(marque, i + marque.length)
      const stop = fin < 0 ? source.length : fin + marque.length
      corps.push(source.slice(i, stop))
      blanchir(i, stop)
      i = stop
      continue
    }
    i++
  }
  return { sql: sortie.join(''), corps }
}

const { sql, corps } = nettoyer(brut)

/**
 * Les corps de fonction et les boucles `do $$ … $$`.
 *
 * Trois migrations y posent des politiques par `format()` sur une liste de
 * tables. Ce ne sont pas des instructions litterales : elles n'existent qu'a
 * l'execution, et **ce script ne peut donc pas y chercher de doublons**. C'est
 * une limite, pas un oubli — la dire vaut mieux que de laisser croire a une
 * couverture complete.
 */
const dansLesCorps = corps.join('\n')
const ligneDe = (position) => brut.slice(0, position).split('\n').length

const problemes = []
const avertissements = []

// --- Objets crees deux fois ------------------------------------------------

/**
 * Cette creation est-elle precedee d'un `drop ... if exists` du meme objet ?
 *
 * --- Le faux positif que cela ferme (27/10) -------------------------
 *
 * La politique « enseignant : fiche publique » est creee par 0009 **et** par
 * 0028. Le controleur annonçait un doublon. Or 0028 fait
 * `drop policy if exists` **deux lignes avant** : c'est un remplacement
 * voulu, et c'est la seule facon de corriger une politique en SQL — il n'y a
 * pas de `create or replace policy`.
 *
 * Accuser un remplacement de doublon n'est pas un detail : ce rapport se lit
 * avant de coller 8 500 lignes dans Supabase, et trois faux signalements
 * apprennent a l'ignorer. Une sonde qui crie au loup est pire qu'aucune
 * sonde.
 *
 * On ne regarde qu'**en arriere**, et dans une fenetre courte : un `drop`
 * pose trois cents lignes plus haut, dans une autre migration, ne protege
 * rien — entre les deux, le schema a pu etre colle a moitie.
 */
function remplaceApresUnDrop(nom, position) {
  const avant = sql.slice(Math.max(0, position - 4000), position)
  // Le nom peut etre entre guillemets ou nu. On cherche la derniere mention
  // d'un `drop` du meme objet.
  const echappe = nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(
    `drop\\s+(?:policy|table|index|view|function)\\s+if\\s+exists\\s+"?${echappe}"?`,
    'i',
  ).test(avant)
}

function doublons(motif, etiquette, cle = (m) => m[1].toLowerCase()) {
  const vus = new Map()
  for (const m of sql.matchAll(motif)) {
    const k = cle(m)
    const lignes = vus.get(k) ?? []
    // Le nom nu, pour chercher le `drop` : `m[1]` est le nom, `m[2]` la table
    // quand il y en a une.
    lignes.push({
      ligne: ligneDe(m.index),
      remplacement: remplaceApresUnDrop(m[1], m.index),
    })
    vus.set(k, lignes)
  }
  for (const [k, trouves] of vus) {
    /*
     * Un remplacement ne compte pas comme une creation en trop. La derniere
     * creation gagne, et c'est ce qu'on veut : la version la plus recente de
     * la politique.
     *
     * Ce qui reste un probleme : **deux creations dont aucune n'est precedee
     * d'un drop**. La seconde echouerait au collage, et le schema
     * s'arreterait au milieu.
     */
    const creations = trouves.filter((t) => !t.remplacement)
    if (creations.length > 1) {
      problemes.push(
        `${etiquette} ${k} : cree ${creations.length} fois sans drop prealable `
          + `(lignes ${creations.map((t) => t.ligne).join(', ')})`,
      )
    }
  }
}

doublons(/\bcreate\s+table\s+(?!if\s+not\s+exists)([a-z_0-9.]+)/gi, 'table')
doublons(
  /\bcreate\s+policy\s+"([^"]+)"\s+on\s+([a-z_0-9.]+)/gi,
  'politique',
  (m) => `"${m[1]}" sur ${m[2].toLowerCase()}`,
)
doublons(/\bcreate\s+index\s+(?!if\s+not\s+exists)([a-z_0-9]+)/gi, 'index')
doublons(
  /\bcreate\s+unique\s+index\s+(?!if\s+not\s+exists)([a-z_0-9]+)/gi,
  'index unique',
)
doublons(/\bcreate\s+view\s+(?!or\s+replace)([a-z_0-9]+)/gi, 'vue')
doublons(/\bcreate\s+function\s+([a-z_0-9]+)/gi, 'fonction (sans or replace)')
doublons(/\bcreate\s+trigger\s+([a-z_0-9]+)/gi, 'declencheur')

// --- Tables referencees avant d'exister -----------------------------------

const creationDe = new Map()
for (const m of sql.matchAll(
  /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?([a-z_0-9.]+)/gi,
)) {
  const nom = m[1].toLowerCase()
  if (!creationDe.has(nom)) creationDe.set(nom, m.index)
}

/*
 * Une table renommee existe, sous son nouveau nom (30/10).
 *
 * 0064 renomme `parents` en `students`. Sans ce passage, le controle voyait
 * deux `alter table students` sans `create table students` et annoncait
 * « jamais creee » — deux faux signalements sur une migration juste.
 *
 * Un faux signalement coute plus cher qu'il n'y parait ici : ce fichier est
 * dans la chaine `npm run check`, et un controle qui se trompe se contourne,
 * puis se desactive, puis ne protege plus de rien.
 *
 * Le nouveau nom herite de la date de creation de l'ancien : c'est bien la
 * meme table, et un `references` vers elle avant le renommage reste valide.
 */
for (const m of sql.matchAll(
  /\balter\s+table\s+(?:if\s+exists\s+)?([a-z_0-9.]+)\s+rename\s+to\s+([a-z_0-9.]+)/gi,
)) {
  const avant = m[1].toLowerCase()
  const apres = m[2].toLowerCase()
  const neeA = creationDe.get(avant)
  if (neeA !== undefined && !creationDe.has(apres)) {
    creationDe.set(apres, neeA)
  }
}

for (const m of sql.matchAll(/\breferences\s+([a-z_0-9.]+)/gi)) {
  const cible = m[1].toLowerCase()
  // `auth.users` est fourni par Supabase.
  if (cible === 'auth.users') continue
  const creeeA = creationDe.get(cible)
  if (creeeA === undefined) {
    problemes.push(
      `ligne ${ligneDe(m.index)} : reference vers ${cible}, jamais creee`,
    )
  } else if (creeeA > m.index) {
    problemes.push(
      `ligne ${ligneDe(m.index)} : reference vers ${cible} avant sa creation ` +
        `(ligne ${ligneDe(creeeA)})`,
    )
  }
}

// --- `alter table` sur une table absente ----------------------------------

for (const m of sql.matchAll(/\balter\s+table\s+([a-z_0-9.]+)/gi)) {
  const cible = m[1].toLowerCase()
  const creeeA = creationDe.get(cible)
  if (creeeA === undefined) {
    problemes.push(
      `ligne ${ligneDe(m.index)} : alter table ${cible}, jamais creee`,
    )
  } else if (creeeA > m.index) {
    problemes.push(
      `ligne ${ligneDe(m.index)} : alter table ${cible} avant sa creation`,
    )
  }
}

// --- Politiques sur une table dont RLS n'est pas active -------------------
//
// Une politique sans RLS active ne s'applique pas : la table reste
// entierement lisible. Postgres ne previent pas.

const rlsActivee = new Set()
for (const m of sql.matchAll(
  /\balter\s+table\s+([a-z_0-9.]+)\s+enable\s+row\s+level\s+security/gi,
)) {
  rlsActivee.add(m[1].toLowerCase())
}
// Les boucles `do $$ … foreach t in array[…] … %1$I … $$` activent RLS sur des
// tables nommees dans une liste : leur corps a ete blanchi, donc on relit le
// fichier brut pour ces listes.
for (const m of brut.matchAll(/enable\s+row\s+level\s+security/gi)) {
  const avant = brut.slice(Math.max(0, m.index - 1200), m.index)
  for (const t of avant.matchAll(/'([a-z_0-9]+)'/g)) rlsActivee.add(t[1])
}

const tablesAvecPolitique = new Set()
for (const m of sql.matchAll(/\bcreate\s+policy\s+"[^"]+"\s+on\s+([a-z_0-9.]+)/gi)) {
  tablesAvecPolitique.add(m[1].toLowerCase())
}
for (const t of tablesAvecPolitique) {
  if (!rlsActivee.has(t)) {
    avertissements.push(
      `${t} porte des politiques — verifier que RLS y est active, sinon elles ` +
        'ne protegent rien',
    )
  }
}

// --- Rattachement a l'authentification ------------------------------------

if (!/references\s+auth\.users/i.test(sql)) {
  problemes.push(
    'aucune reference a auth.users : le schema ne serait pas rattache a ' +
      "l'authentification de Supabase",
  )
}

// --- Equilibre des parentheses --------------------------------------------

const ouvrantes = (sql.match(/\(/g) ?? []).length
const fermantes = (sql.match(/\)/g) ?? []).length
if (ouvrantes !== fermantes) {
  problemes.push(
    `parentheses desequilibrees : ${ouvrantes} ouvrantes pour ${fermantes} fermantes`,
  )
}

// --- Garde-fou sur l'analyseur lui-meme -----------------------------------
//
// La version precedente de ce script annonçait « rien a signaler » en ayant
// avale les deux tiers du fichier. On compare donc ce qu'on voit a ce que le
// texte brut contient : un ecart signifie que l'analyse est aveugle, et c'est
// un echec, pas un detail.

/**
 * Le texte prive de ses **commentaires seulement**.
 *
 * --- Pourquoi un second nettoyeur, plus betement ---------------------
 *
 * Le garde « analyse aveugle » comparait ce que le nettoyeur complet voit a
 * ce que contient le **texte brut**. Or une instruction ecrite dans un
 * commentaire — 0028 cite l'ancienne politique qu'elle remplace, 0051 montre
 * en exemple l'index vectoriel a creer plus tard — est comptee dans le brut
 * et **correctement** retiree par le nettoyage.
 *
 * Le garde criait donc au loup pour deux commentaires parfaitement legitimes,
 * et son message disait « ne pas se fier au reste de ce rapport ». Trois faux
 * signalements et on apprend a ne plus lire le rapport du tout.
 *
 * Ce nettoyeur-ci ne fait **que** les commentaires : pas de chaines, pas
 * d'identifiants entre guillemets. Il est donc incapable du defaut que le
 * garde cherche — une apostrophe egaree qui ouvre une fausse chaine et
 * blanchit les neuf instructions suivantes. Les deux sont independants, et
 * c'est la seule facon pour que l'un surveille l'autre.
 */
function sansCommentaires(source) {
  /*
   * --- Un seul balayage, et pourquoi aucun autre ordre ne marche ------
   *
   * Première version : retirer les blocs par expression régulière, puis
   * couper chaque ligne au premier `--`. Elle a mangé deux tables.
   *
   * La cause : un commentaire de ligne du schéma cite un chemin de fichiers
   * avec une étoile — `onboarding/` puis une étoile et un point. Le motif de
   * bloc y a vu une ouverture et a tout avalé jusqu'au terminateur suivant,
   * cinq mille caractères plus loin, emportant `chat_groups` et
   * `chat_messages`.
   *
   * L'ordre inverse n'est pas meilleur : couper les lignes d'abord
   * tronquerait un bloc qui contient deux tirets, et emporterait le
   * terminateur qui le ferme — donc le bloc avalerait la suite.
   *
   * Un seul balayage, qui prend ce qui ouvre **en premier**. C'est la seule
   * forme correcte, et elle reste indépendante du nettoyeur complet : elle ne
   * connaît ni les chaînes ni les identifiants entre guillemets, donc elle ne
   * peut pas avoir le défaut que ce garde cherche.
   */
  const sortie = Array.from(source)
  const blanchir = (debut, fin) => {
    for (let k = debut; k < fin && k < sortie.length; k++) {
      if (sortie[k] !== '\n') sortie[k] = ' '
    }
  }

  let i = 0
  while (i < source.length) {
    if (source.startsWith('--', i)) {
      const fin = source.indexOf('\n', i)
      const stop = fin < 0 ? source.length : fin
      blanchir(i, stop)
      i = stop
      continue
    }
    if (source.startsWith('/*', i)) {
      const fin = source.indexOf('*/', i + 2)
      const stop = fin < 0 ? source.length : fin + 2
      blanchir(i, stop)
      i = stop
      continue
    }
    i += 1
  }
  return sortie.join('')
}

const brutSansCommentaires = sansCommentaires(brut)

const compte = (texte, motif) => (texte.match(motif) ?? []).length
for (const [etiquette, motif] of [
  ['create table', /create\s+table/gi],
  ['create policy', /create\s+policy/gi],
  ['create index', /create\s+(unique\s+)?index/gi],
]) {
  const vus = compte(sql, motif)
  // Ce qui vit dans une boucle n'est pas une instruction litterale : on ne le
  // compte pas comme manquant.
  const genere = compte(dansLesCorps, motif)
  const attendus = compte(brutSansCommentaires, motif) - genere
  if (vus !== attendus) {
    problemes.push(
      `ANALYSE AVEUGLE : ${vus} « ${etiquette} » vus sur ${attendus} attendus ` +
        `(${genere} dans des boucles). Le nettoyage a avale du SQL hors ` +
        'commentaire — une apostrophe egaree, probablement — et il ne faut pas ' +
        'se fier au reste de ce rapport.',
    )
  }
}

// --- Bilan ----------------------------------------------------------------

console.log('eduquali_schema.sql')
console.log(`  ${brut.split('\n').length} lignes`)
// Ce nombre compte les `create table` du fichier, **sans retirer les `drop`**.
// Il depasse donc d'une unite ce que `check:db` trouve dans une base reellement
// construite : `credit_ledger` est cree en 0001 et supprime en 0008, quand le
// systeme de credits a laisse la place aux formules. Les deux nombres sont justes
// et ne comptent pas la meme chose — `check:db` est celui qui decrit la base.
console.log(`  ${creationDe.size} tables declarees (voir check:db pour celles qui restent)`)
console.log(`  ${tablesAvecPolitique.size} tables avec politiques`)
console.log(
  `  ${compte(sql, /create\s+policy/gi)} politiques litterales, ` +
    `${compte(dansLesCorps, /create\s+policy/gi)} posees par une boucle`,
)
console.log(
  '  (les politiques d\'une boucle ne sont pas verifiees contre les doublons :\n' +
    "   elles n'existent qu'a l'execution)",
)

if (avertissements.length > 0) {
  console.log('')
  for (const a of avertissements) console.log(`  ~ ${a}`)
}

if (problemes.length > 0) {
  console.log('')
  for (const p of problemes) console.error(`  ! ${p}`)
  console.error(`\n${problemes.length} probleme(s).`)
  process.exit(1)
}

console.log("\nRien qui empecherait le fichier de s'executer d'un bloc.")
