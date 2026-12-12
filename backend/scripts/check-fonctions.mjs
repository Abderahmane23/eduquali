/**
 * Chaque `.rpc()` du Worker existe-t-il, avec les arguments qu'on lui passe ?
 *
 * === La famille de pannes que ce script couvre ============================
 *
 * La même que `check-jointures.mjs`, sur l'autre moitié des appels : **ce qui
 * se résout à l'exécution, contre le schéma réel.**
 *
 * Un `.rpc('revenus_enseignant', { p_teacher: id })` est une chaîne et un
 * objet. Rien, localement, ne dit que la fonction existe, ni que son argument
 * s'appelle bien `p_teacher`. Une migration qui renomme un paramètre casse
 * l'appel **le jour où elle est posée**, sans qu'une ligne du Worker ne
 * change — exactement le scénario de la migration 0046 sur les jointures.
 *
 * Et le symptôme est le pire de ce dépôt : PostgREST rend `PGRST202`, « could
 * not find the function », que la route traduit en 500. Un compteur bloqué,
 * une boutique muette, des revenus à zéro.
 *
 * === Pourquoi on ne rejoue PAS les appels ================================
 *
 * `check-jointures.mjs` rejoue ses `select` avec `limit=0` : aucune donnée ne
 * voyage, et une lecture n'a pas d'effet.
 *
 * Une fonction, **si**. `redeem_shop_item` prélève des points.
 * `enregistrer_clic` incrémente un compteur. Les appeler pour vérifier
 * qu'elles existent fabriquerait des échanges et des clics qui n'ont pas eu
 * lieu — et sur un produit qui paie 10 000 GNF pour mille vues, une sonde qui
 * fabrique des vues est pire que pas de sonde.
 *
 * On lit donc le **catalogue** que PostgREST publie de lui-même
 * (`application/openapi+json`), qui nomme chaque fonction exposée et chacun
 * de ses paramètres. Rien n'est exécuté.
 *
 * === Ce que ce script ne vérifie pas ====================================
 *
 * Les **droits**. Une fonction peut exister, être appelée avec les bons
 * arguments, et refuser l'appelant parce que `grant execute` manque — c'est
 * arrivé deux fois (0037, 0044), et `roles-appelants.test.ts` garde cela en
 * comparant les appels du Worker aux `grant` des migrations.
 *
 * Les deux sont nécessaires : l'un dit « la fonction est là », l'autre « et
 * le rôle qui l'appelle peut l'appeler ».
 */

import { readFileSync } from 'node:fs'

const racine = new URL('../', import.meta.url)

function env() {
  const valeurs = {}
  for (const ligne of readFileSync(new URL('.env', racine), 'utf-8').split(
    '\n',
  )) {
    const coupe = ligne.indexOf('=')
    if (coupe <= 0 || ligne.trimStart().startsWith('#')) continue
    valeurs[ligne.slice(0, coupe).trim()] = ligne
      .slice(coupe + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
  }
  return valeurs
}

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: cle } = env()
if (!url || !cle) {
  console.error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manque dans .env.')
  process.exit(1)
}

const worker = readFileSync(new URL('api/[[...route]].ts', racine), 'utf-8')

/**
 * Chaque `.rpc('nom', { … })` du Worker, avec les noms d'arguments passés.
 *
 * L'objet d'arguments est lu par ses **clés littérales** seulement. Une clé
 * calculée — `{ [nom]: valeur }` — fait abandonner l'appel, qui est alors
 * compté : ce que la sonde ne comprend pas, elle le dit.
 */
function appels() {
  const trouves = []
  let ignores = 0
  // Le nombre d'appels PRESENTS dans le fichier. « lus + ignorés » doit le
  // retrouver : c'est ce qui empêche un appel de disparaître sans bruit.
  const total = (worker.match(/\.rpc\(/g) ?? []).length

  /** L'argument de la parenthèse ouverte à `depart`, parenthèses équilibrées. */
  function argument(depart) {
    let niveau = 0
    for (let i = depart; i < worker.length; i++) {
      const c = worker[i]
      if (c === '(') niveau += 1
      else if (c === ')') {
        niveau -= 1
        if (niveau === 0) return worker.slice(depart + 1, i)
      }
    }
    return null
  }

  for (const m of worker.matchAll(/\.rpc\(\s*'([a-z_0-9]+)'/g)) {
    const nom = m[1]
    const ligne = worker.slice(0, m.index).split('\n').length

    const brut = argument(m.index + '.rpc'.length)
    if (brut === null) {
      ignores += 1
      continue
    }

    // Ce qui suit le nom : soit rien, soit `, { … }`.
    const apresNom = brut.slice(brut.indexOf(`'${nom}'`) + nom.length + 2)
    const sansEspaces = apresNom.trim()

    if (sansEspaces === '' || sansEspaces === ',') {
      trouves.push({ nom, ligne, arguments: [] })
      continue
    }

    const ouvre = sansEspaces.indexOf('{')
    const ferme = sansEspaces.lastIndexOf('}')
    if (ouvre < 0 || ferme < ouvre) {
      ignores += 1
      continue
    }

    const corps = sansEspaces.slice(ouvre + 1, ferme)

    const clefs = clesDe(corps)
    if (clefs === null) {
      ignores += 1
      continue
    }

    trouves.push({ nom, ligne, arguments: clefs })
  }

  return { trouves, ignores, vus: total }
}

/**
 * Les clés de premier niveau d'un objet d'arguments, ou `null`.
 *
 * === Pourquoi cette fonction a été réécrite le 30/10 ====================
 *
 * La version d'avant suivait la profondeur des parenthèses et retenait un
 * `nom:` à la profondeur nulle. Elle avait **deux défauts, et le second
 * annulait le script entier.**
 *
 * **Un, elle ne voyait pas les chaînes.** Un `:` dans une valeur littérale —
 * `{ p_url: 'https://…' }`, un `02:00`, un `text:` dans un message — était lu
 * comme une séparation de clé, et la clé trouvée était `'https`.
 *
 * **Deux, et c'est le vrai problème : elle faisait `return` sur cette clé
 * illisible.** Pas `continue` sur l'appel en cours — `return` sur la boucle
 * entière. Le premier appel mal compris abandonnait **tous les suivants**, et
 * ils n'étaient même pas comptés comme ignorés : ils disparaissaient.
 *
 * Le 30/10, le Worker portait **35** appels. Ce script en lisait **3**, en
 * ignorait 1, et ne disait rien des 31 autres. Trente et un appels pouvant
 * rendre 500 en production, par un script écrit pour l'empêcher.
 *
 * Le garde-fou `liste.length < 5` est la seule raison pour laquelle cela s'est
 * vu. Il n'a pas été écrit pour attraper ça — il a été écrit au cas où le
 * motif de lecture changerait — et c'est lui qui a parlé.
 *
 * Donc, désormais : on saute les chaînes en bloc, on ne lit une clé qu'à une
 * position où une clé peut commencer, et **un appel incompris est ignoré, lui
 * seul**, puis compté. Et `vus` compte les `.rpc(` du fichier, pour que
 * « lus + ignorés » doive faire le total.
 */
function clesDe(corps) {
  const clefs = []
  let i = 0
  let profondeur = 0
  // Vrai au départ du corps, et après chaque virgule de niveau zéro : les
  // seules positions où une clé peut commencer.
  let attendClef = true

  while (i < corps.length) {
    const c = corps[i]

    if (c === "'" || c === '"' || c === '`') {
      const fin = finDeChaine(corps, i)
      if (fin < 0) return null
      i = fin
      attendClef = false
      continue
    }

    if ('({['.includes(c)) {
      profondeur += 1
      i += 1
      attendClef = false
      continue
    }
    if (')}]'.includes(c)) {
      profondeur -= 1
      i += 1
      continue
    }

    if (c === ',' && profondeur === 0) {
      attendClef = true
      i += 1
      continue
    }

    if (/\s/.test(c)) {
      i += 1
      continue
    }

    if (attendClef && profondeur === 0) {
      const reste = corps.slice(i)

      // `{ p_user: x }`
      const avecDeuxPoints = /^([A-Za-z_$][\w$]*)\s*:/.exec(reste)
      if (avecDeuxPoints) {
        clefs.push(avecDeuxPoints[1])
        i += avecDeuxPoints[0].length
        attendClef = false
        continue
      }

      // `{ p_user }` — la forme abrégée, où la clé EST le nom de la variable.
      const abregee = /^([A-Za-z_$][\w$]*)\s*(,|$)/.exec(reste)
      if (abregee) {
        clefs.push(abregee[1])
        i += abregee[1].length
        attendClef = false
        continue
      }

      // Un `...autres`, un calcul, une clé entre crochets : on ne comprend
      // pas, donc on le dit au lieu de deviner.
      return null
    }

    i += 1
  }

  return clefs
}

/**
 * L'indice juste après la chaîne qui commence à `depart`, ou -1.
 *
 * Les trois formes de guillemets, les échappements, et `${…}` dans un
 * gabarit — qui peut contenir une autre chaîne, donc on redescend.
 */
function finDeChaine(texte, depart) {
  const guillemet = texte[depart]
  let i = depart + 1

  while (i < texte.length) {
    const c = texte[i]

    if (c === '\\') {
      i += 2
      continue
    }
    if (c === guillemet) return i + 1

    if (guillemet === '`' && c === '$' && texte[i + 1] === '{') {
      let niveau = 1
      i += 2
      while (i < texte.length && niveau > 0) {
        const d = texte[i]
        if (d === "'" || d === '"' || d === '`') {
          const fin = finDeChaine(texte, i)
          if (fin < 0) return -1
          i = fin
          continue
        }
        if (d === '{') niveau += 1
        else if (d === '}') niveau -= 1
        i += 1
      }
      continue
    }

    i += 1
  }

  return -1
}

const { trouves: liste, ignores, vus } = appels()
console.log(
  `${liste.length} appel(s) de fonction lus, ${ignores} ignoré(s), `
    + `${vus} présent(s) dans le Worker.`,
)
console.log()

/*
 * Le compte doit boucler.
 *
 * Un plancher fixe — « au moins cinq » — ne dit pas si le script lit tout le
 * fichier : il dit qu'il en lit un peu. Le 30/10 il en lisait 4 sur 35, et
 * passait ce plancher de justesse en ne vérifiant rien.
 *
 * Le fichier porte `vus` appels. Si « lus + ignorés » ne le retrouve pas, des
 * appels ont disparu du balayage, et le script ne protège pas ce qu'il
 * prétend protéger.
 */
if (liste.length + ignores !== vus) {
  console.error(
    `${vus} appel(s) dans le Worker, ${liste.length + ignores} comptabilisé(s)`
      + ` : ${vus - liste.length - ignores} ont disparu du balayage.`,
  )
  console.error(
    'Un appel qui disparaît n’est pas un appel vérifié. Corrigez la lecture '
      + 'avant de vous fier à ce script.',
  )
  process.exit(1)
}

if (vus === 0) {
  console.error(
    'Aucun `.rpc(` dans le Worker : soit le motif a changé, soit le fichier '
      + 'n’est plus celui-là. Dans les deux cas ce script ne vérifie rien.',
  )
  process.exit(1)
}

if (ignores > 0) {
  console.error(
    `${ignores} appel(s) ignoré(s) — donc **non vérifiés**. Un appel non `
      + 'vérifié peut rendre 500 en production sans que rien ne le signale.',
  )
  process.exit(1)
}

// Le catalogue que PostgREST publie. Rien n'est exécuté.
const reponse = await fetch(`${url}/rest/v1/`, {
  headers: {
    apikey: cle,
    Authorization: `Bearer ${cle}`,
    Accept: 'application/openapi+json',
  },
})
if (!reponse.ok) {
  console.error(`Le catalogue est illisible : ${reponse.status}.`)
  process.exit(1)
}

const doc = await reponse.json()

/** Les fonctions exposées, et les paramètres de chacune. */
const catalogue = new Map()
for (const [chemin, formes] of Object.entries(doc.paths ?? {})) {
  if (!chemin.startsWith('/rpc/')) continue
  const nom = chemin.slice('/rpc/'.length)

  const parametres = new Set()
  for (const forme of Object.values(formes)) {
    for (const p of forme.parameters ?? []) {
      // Les paramètres d'une fonction arrivent dans un schéma de corps ; les
      // en-têtes et la pagination n'en font pas partie.
      if (p.in === 'body' && p.schema?.properties) {
        for (const clef of Object.keys(p.schema.properties)) parametres.add(clef)
      } else if (p.in === 'query' && p.name) {
        parametres.add(p.name)
      }
    }
  }
  catalogue.set(nom, parametres)
}

console.log(`${catalogue.size} fonction(s) exposée(s) par le serveur.\n`)

const fautifs = []
for (const appel of liste) {
  if (!catalogue.has(appel.nom)) {
    fautifs.push({ ...appel, quoi: 'absente' })
    continue
  }
  const connus = catalogue.get(appel.nom)
  const inconnus = appel.arguments.filter((a) => !connus.has(a))
  if (inconnus.length > 0) {
    fautifs.push({ ...appel, quoi: `argument(s) inconnu(s) : ${inconnus.join(', ')}` })
  }
}

if (fautifs.length === 0) {
  console.log('Tous répondent au catalogue du serveur.')
  process.exit(0)
}

for (const f of fautifs) {
  console.error(`✗ ligne ${f.ligne} — ${f.nom}() — ${f.quoi}`)
  if (f.quoi === 'absente') {
    console.error(
      '  La fonction n’est pas exposée : la migration qui la crée n’est pas '
        + 'posée, ou elle a été renommée. PostgREST rendra `PGRST202`, que la '
        + 'route traduira en 500.',
    )
  } else {
    console.error(
      '  Le nom d’un paramètre a changé. L’appel partira et sera refusé : '
        + 'PostgREST ne devine pas.',
    )
  }
}

console.error(
  `\n${fautifs.length} appel(s) ne correspondent pas au serveur.`,
)
process.exit(1)
