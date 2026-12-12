/**
 * Quelles migrations sont réellement posées sur le serveur ?
 *
 * === La question que personne ne posait =================================
 *
 * Le 26/10, `0024_raffle.sql` n'était **pas appliquée**. `shop_items.kind`
 * n'existait pas, donc `GET /shop/items` rendait 500 et toute la boutique à
 * points était morte — depuis que cette migration a été écrite.
 *
 * Elle a été trouvée par hasard, en élargissant `check-jointures.mjs` : la
 * route nomme `kind` dans son `select`, donc la sonde des jointures l'a vue.
 * Une colonne ajoutée mais pas encore nommée dans un `select` serait passée
 * inaperçue — et le jour où quelqu'un l'emploierait, la panne serait
 * attribuée à son code, pas à une migration vieille de trois semaines.
 *
 * Les contrôles existants répondaient à côté :
 *
 *   * `check:schema` compare les tables du **téléphone** à celles du serveur
 *     — la parité de synchronisation, pas l'état des migrations ;
 *   * `check:supabase` lit une liste de tables **écrite à la main** ;
 *   * `check:jointures` et `check:fonctions` vérifient ce que le code
 *     **emploie**, donc pas ce qu'une migration a posé d'autre.
 *
 * Aucun ne disait « la 0024 n'est pas là ». Celui-ci le dit.
 *
 * === Comment il s'y prend ================================================
 *
 * Chaque migration est lue, et on en extrait des **témoins** : ce qu'elle
 * crée et qui s'observe de l'extérieur — une table, une colonne, une
 * fonction. Chacun est ensuite interrogé par PostgREST avec `limit=0`, ou
 * dans le catalogue des fonctions.
 *
 * Rien n'est exécuté, rien n'est écrit, aucune donnée ne voyage.
 *
 * === Trois états, et le deuxième est le dangereux ========================
 *
 *   * **posée** — tous ses témoins répondent ;
 *   * **à moitié** — certains répondent et d'autres non. C'est l'état qui
 *     coûte le plus cher : quelqu'un a collé la moitié d'un fichier, et le
 *     produit marche assez pour qu'on n'y pense plus ;
 *   * **absente** — aucun témoin ne répond.
 *
 * Une migration sans témoin observable — qui ne pose que des politiques, des
 * index ou des droits — est comptée à part. Elle n'est pas « posée », elle
 * est **invérifiable par ce moyen**, et c'est ce que le script dit.
 *
 *   node --env-file=.env scripts/check-migrations.mjs
 */

import { readFileSync, readdirSync } from 'node:fs'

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

const dossier = new URL('supabase/migrations/', racine)
const fichiers = readdirSync(dossier)
  .filter((f) => f.endsWith('.sql'))
  .sort()

/**
 * Le SQL privé de ses commentaires.
 *
 * Indispensable : les commentaires de ce dépôt **nomment** ce qu'ils
 * expliquent, et souvent ce qu'une autre migration a créé. Sans ce
 * dépouillement, 0047 réclamerait `promotions.visibility` parce que son
 * en-tête la cite en comparaison.
 */
function sansCommentaires(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((ligne) => {
      const coupe = ligne.indexOf('--')
      return coupe < 0 ? ligne : ligne.slice(0, coupe)
    })
    .join('\n')
}

/** Les témoins d'une migration : ce qu'elle crée et qui s'observe. */
function temoins(sql) {
  const propre = sansCommentaires(sql)
  const liste = []

  for (const m of propre.matchAll(
    /create table (?:if not exists )?([a-z_][a-z_0-9]*)\s*\(/gi,
  )) {
    liste.push({ genre: 'table', table: m[1] })
  }

  for (const m of propre.matchAll(
    /alter table ([a-z_][a-z_0-9]*)\s+add column (?:if not exists )?([a-z_][a-z_0-9]*)/gi,
  )) {
    liste.push({ genre: 'colonne', table: m[1], colonne: m[2] })
  }

  /*
   * --- Les fonctions qu'on NE PEUT PAS observer ainsi ---------------
   *
   * Deux familles n'apparaissent pas dans le catalogue de PostgREST, et
   * c'est voulu :
   *
   *   * une **fonction de declencheur** (`returns trigger`) n'est jamais
   *     exposee : elle tourne dans une transaction, pas sur une route ;
   *   * une fonction **revoquee des trois roles** — ce que ce depot fait
   *     systematiquement a ses `security definer`, voir
   *     `fonctions-fermees.test.ts` — disparait du catalogue pour la cle
   *     publique comme pour les autres.
   *
   * Les compter comme manquantes donnait **six faux positifs** a la premiere
   * version de ce script : `profiles_guard`, `compter_vue`,
   * `accorder_points_*`… toutes posees, toutes correctement fermees.
   *
   * Et une sonde qui crie au loup six fois est pire qu'aucune sonde : on
   * apprend a ignorer sa sortie, et le jour ou elle a raison, personne ne
   * lit. C'est exactement ce qui est arrive a `check-jointures` avec ses
   * quarante-quatre requetes « ignorees ».
   */
  for (const m of propre.matchAll(
    /create (?:or replace )?function ([a-z_][a-z_0-9]*)\s*\(([\s\S]{0,400}?)\)\s*returns\s+([a-z ]+)/gi,
  )) {
    if (m[3].trim().startsWith('trigger')) continue
    liste.push({ genre: 'fonction', nom: m[1] })
  }

  // Dédoublonné : une migration peut recréer la même fonction deux fois, et
  // un témoin compté deux fois fausserait le « à moitié ».
  const vus = new Set()
  return liste.filter((t) => {
    const clef = `${t.genre}:${t.table ?? ''}:${t.colonne ?? ''}:${t.nom ?? ''}`
    if (vus.has(clef)) return false
    vus.add(clef)
    return true
  })
}

/**
 * Ce qu'une migration **retire**, et a partir de quand.
 *
 * === Le faux positif que cette lecture supprime =======================
 *
 * Le 15/11, ce script signalait quatre migrations « a moitie posee » :
 * 0001 (`parents`, `children`), 0004 (`children.status`), 0006
 * (`credit_ledger`, `children.filiere_id`) et 0026
 * (`children.last_name`, `parents.region`).
 *
 * Les sept temoins manquaient bel et bien. Seulement ils ne manquaient
 * pas : ils ont ete **retires exprès**. 0008 supprime `credit_ledger`,
 * et 0064 — « l’eleve a son compte » — supprime `children` et renomme
 * `parents` en `students`.
 *
 * Agir sur ce rapport aurait ete destructeur : recoller 0001 et 0026
 * recreerait `parents` et `children`, c’est-a-dire defaire 0064.
 *
 * Et c'est le defaut que l'en-tete de ce fichier annonce : « une sonde
 * qui crie au loup six fois est pire qu'aucune sonde ». Quatre
 * avertissements faux noient le cinquième, qui lui est vrai.
 *
 * --- « Plus recente », et non « n’importe laquelle » ------------------
 *
 * Un retrait ne compte que s'il vient d'une migration **posterieure** a
 * celle qu’on juge. Les noms commencent tous par quatre chiffres, donc
 * l'ordre des fichiers est l'ordre d'application, et une comparaison de
 * chaines suffit.
 *
 * Sans cette condition, une table creee en 0050 et supprimee en 0010
 * passerait pour retiree — alors qu'elle devrait exister.
 */
function retraits(fichiers, lire) {
  // clef de temoin -> le fichier qui l’a retire
  const retires = new Map()
  const poser = (clef, fichier) => {
    if (!retires.has(clef)) retires.set(clef, fichier)
  }

  for (const fichier of fichiers) {
    const sql = sansCommentaires(lire(fichier))

    // Une table qui part emporte ses colonnes : inutile de les nommer.
    for (const m of sql.matchAll(
      /drop table (?:if exists )?([a-z_][a-z_0-9]*)/gi,
    )) {
      poser(`table:${m[1]}`, fichier)
    }

    /*
     * Un renommage retire le nom de depart, exactement comme une
     * suppression : le temoin `parents` de 0001 ne repond plus, et c'est
     * normal depuis que 0064 l’appelle `students`.
     */
    for (const m of sql.matchAll(
      /alter table ([a-z_][a-z_0-9]*)\s+rename to ([a-z_][a-z_0-9]*)/gi,
    )) {
      poser(`table:${m[1]}`, fichier)
    }

    for (const m of sql.matchAll(
      /alter table ([a-z_][a-z_0-9]*)\s+drop column (?:if exists )?([a-z_][a-z_0-9]*)/gi,
    )) {
      poser(`colonne:${m[1]}.${m[2]}`, fichier)
    }

    for (const m of sql.matchAll(
      /alter table ([a-z_][a-z_0-9]*)\s+rename column ([a-z_][a-z_0-9]*)/gi,
    )) {
      poser(`colonne:${m[1]}.${m[2]}`, fichier)
    }

    for (const m of sql.matchAll(
      /drop function (?:if exists )?([a-z_][a-z_0-9]*)/gi,
    )) {
      poser(`fonction:${m[1]}`, fichier)
    }
  }

  return retires
}

/** La clef d’un temoin, dans le vocabulaire de `retraits`. */
function clefDe(t) {
  if (t.genre === 'fonction') return `fonction:${t.nom}`
  if (t.genre === 'colonne') return `colonne:${t.table}.${t.colonne}`
  return `table:${t.table}`
}

// Le catalogue des fonctions, lu une fois.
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
const fonctions = new Set(
  Object.keys(doc.paths ?? {})
    .filter((p) => p.startsWith('/rpc/'))
    .map((p) => p.slice('/rpc/'.length)),
)

/**
 * Les fonctions que le dépôt révoque des trois rôles.
 *
 * Lues dans **toutes** les migrations, pas seulement celle qu'on examine :
 * une révocation vient souvent plus tard (0037 et 0044 l'ont fait en lot).
 */
const revoquees = new Set()
for (const fichier of fichiers) {
  const sql = readFileSync(new URL(fichier, dossier), 'utf-8')
  for (const m of sansCommentaires(sql).matchAll(
    /revoke all on function ([a-z_][a-z_0-9]*)\s*\(/gi,
  )) {
    revoquees.add(m[1])
  }
  // La forme en boucle `format()` de 0037 : elle cite les signatures en
  // chaînes, dans un bloc qui révoque des trois rôles.
  if (/revoke all on function %s from/.test(sql)) {
    for (const m of sql.matchAll(/'([a-z_][a-z_0-9]*)\([^)]*\)'/g)) {
      revoquees.add(m[1])
    }
  }
}

/** Ce témoin répond-il ? */
async function repond(t) {
  if (t.genre === 'fonction') {
    if (fonctions.has(t.nom)) return true
    /*
     * --- Absente du catalogue : deux causes, et il faut les distinguer ---
     *
     * Une fonction revoquee des trois roles n'y figure pas **par dessein**.
     * La premiere version de ce script rendait donc `true` pour elle, ce qui
     * la comptait comme posee.
     *
     * Mais une fonction peut etre revoquee **et** absente : c'est le cas de
     * `offrir_points`, que 0037 revoque et que 0025 n'a jamais posee. Le
     * script annoncait alors 0025 « a moitie posee » alors qu'elle est
     * **absente** — un adoucissement, c'est-a-dire un mensonge dans le sens
     * qui rassure.
     *
     * On rend donc un troisieme etat : `null`, « inverifiable par ce
     * moyen ». Compte a part, et dit.
     */
    return revoquees.has(t.nom) ? null : false
  }

  const colonne = t.genre === 'colonne' ? t.colonne : 'count'
  const adresse =
    t.genre === 'colonne'
      ? `${url}/rest/v1/${t.table}?select=${colonne}&limit=0`
      : `${url}/rest/v1/${t.table}?select=*&limit=0`

  const r = await fetch(adresse, {
    headers: { apikey: cle, Authorization: `Bearer ${cle}` },
  })
  return r.ok
}

const absentes = []
const aMoitie = []
const sansTemoin = []
/** Les temoins absents parce qu’une migration plus recente les a retires. */
const retiresVus = []

const retires = retraits(fichiers, (f) =>
  readFileSync(new URL(f, dossier), 'utf-8'),
)

for (const fichier of fichiers) {
  const sql = readFileSync(new URL(fichier, dossier), 'utf-8')
  const liste = temoins(sql)

  if (liste.length === 0) {
    sansTemoin.push(fichier)
    continue
  }

  const manquants = []
  let inverifiables = 0
  let retiresIci = 0
  for (const t of liste) {
    const etat = await repond(t)
    if (etat === null) {
      inverifiables += 1
      continue
    }
    if (etat !== false) continue

    /*
     * Absent, mais retire par une migration plus recente : ce n’est pas
     * un trou, c’est une decision. On le compte a part, et on ne le
     * tient pas contre la migration qui l’avait cree.
     */
    /*
     * Deux clefs, parce qu’une table qui part emporte ses colonnes.
     *
     * `drop table children` retire `table:children` et n’ecrit rien sur
     * `colonne:children.status` — il n’y a aucune instruction a lire pour
     * cette colonne-la. Sans ce repli, le temoin de colonne restait
     * compte comme manquant, et 0004, 0006 et 0026 continuaient de
     * paraitre « a moitie posees » apres que 0001 ait cesse de l’etre.
     *
     * Le repli vaut aussi pour un renommage de table : `parents.region`
     * ne repond plus depuis que `parents` s’appelle `students`.
     */
    const par =
      retires.get(clefDe(t))
      ?? (t.genre === 'colonne' ? retires.get(`table:${t.table}`) : undefined)
    if (par && par > fichier) {
      retiresIci += 1
      retiresVus.push({ fichier, quoi: clefDe(t), par })
      continue
    }

    manquants.push(t)
  }

  if (manquants.length === 0) {
    // Tous ses temoins verifiables repondent. S'il n'y en avait **aucun** de
    // verifiable, on ne sait rien : c'est dit, pas suppose.
    if (inverifiables + retiresIci === liste.length) {
      sansTemoin.push(fichier)
    }
    continue
  }
  const quoi = manquants.map((t) =>
    t.genre === 'fonction'
      ? `${t.nom}()`
      : t.genre === 'colonne'
        ? `${t.table}.${t.colonne}`
        : t.table,
  )
  /*
   * « Absente » quand **aucun** temoin verifiable ne repond, et non quand
   * tous les temoins manquent : les inverifiables ne sont pas des preuves de
   * presence. Sans cette nuance, 0025 passait pour « a moitie posee » alors
   * que ses deux fonctions sont absentes.
   */
  // Les retires sortent du denominateur : une migration dont la moitie
  // des temoins a ete retiree exprès n’est pas « a moitie posee ».
  const verifiables = liste.length - inverifiables - retiresIci
  if (manquants.length === verifiables) {
    absentes.push({ fichier, quoi, inverifiables })
  } else {
    aMoitie.push({ fichier, quoi, sur: verifiables, inverifiables })
  }
}

console.log(`${fichiers.length} migration(s) lues.`)
if (sansTemoin.length > 0) {
  console.log(
    `${sansTemoin.length} sans témoin observable (politiques, index, droits) `
      + '— invérifiables par ce moyen, et c’est dit plutôt que supposé.',
  )
}
if (retiresVus.length > 0) {
  console.log(
    `${retiresVus.length} témoin(s) absent(s) parce qu’une migration `
      + 'plus récente les a retirés — et non parce qu’il manque '
      + 'quelque chose :',
  )
  for (const r of retiresVus) {
    console.log(`   ${r.quoi} — retiré par ${r.par}`)
  }
}
console.log()

if (aMoitie.length === 0 && absentes.length === 0) {
  console.log('Toutes celles qui ont un témoin sont posées.')
  process.exit(0)
}

/*
 * « À moitié » en premier, et c'est voulu.
 *
 * Une migration absente se voit : la fonctionnalité n'existe pas. Une
 * migration à moitié posée laisse le produit marcher **presque**, et c'est
 * celle-là qu'il faut lire d'abord.
 */
for (const m of aMoitie) {
  console.error(`⚠ ${m.fichier} — À MOITIÉ POSÉE`)
  console.error(`  manque ${m.quoi.length} témoin(s) sur ${m.sur} : ${m.quoi.join(', ')}`)
  console.error(
    '  Quelqu’un a posé une partie du fichier. Le produit marche assez pour '
      + 'qu’on n’y pense plus, et casse sur le chemin qui touche le reste.',
  )
}

for (const m of absentes) {
  console.error(`✗ ${m.fichier} — ABSENTE`)
  console.error(`  aucun témoin ne répond : ${m.quoi.slice(0, 6).join(', ')}`)
  if (m.inverifiables > 0) {
    console.error(
      `  (${m.inverifiables} témoin(s) invérifiable(s) par ce moyen, et non `
        + 'compté(s) comme présent(s) : une fonction révoquée des trois rôles '
        + 'n’apparaît pas au catalogue, qu’elle existe ou non)',
    )
  }
}

console.error(
  `\n${aMoitie.length + absentes.length} migration(s) à poser dans Supabase.`,
)
process.exit(1)
