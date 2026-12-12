/**
 * Chaque `select` du Worker répond-il sur le schéma réel ?
 *
 * === Le défaut qui a fait écrire ce script ================================
 *
 * La migration 0046 a créé `teacher_profile_views(teacher_id, viewer_id)`,
 * dont les deux colonnes référencent `teachers` et `profiles`. PostgREST y a
 * vu un **second chemin** entre ces deux tables et a refusé de choisir :
 * `PGRST201`, « more than one relationship was found ».
 *
 * Six requêtes du Worker écrivaient `teachers ( profiles ( ... ) )`. Les six
 * ont cessé de répondre **le jour où la migration a été posée**, avec un 300
 * que les routes traduisent en 500. Le catalogue a rendu « Le catalogue est
 * indisponible » en production, et **rien dans le code du Worker n'avait
 * changé**.
 *
 * === Pourquoi aucune épreuve ne pouvait le voir ===========================
 *
 * Les 364 épreuves du dépôt lisent du **texte** : elles vérifient qu'une
 * route existe, qu'elle filtre, qu'elle refuse un appelant sans compte. Elles
 * étaient toutes vertes.
 *
 * PostgREST, lui, résout les relations **à l'exécution**, contre le schéma
 * réel. Un `select` parfaitement écrit devient ambigu le jour où quelqu'un
 * ajoute une table à côté — sans que ni le code ni les épreuves ne bougent.
 *
 * C'est la seule famille de pannes de ce dépôt qu'un test local ne peut pas
 * attraper, et elle demande donc autre chose : une sonde qui parle à la vraie
 * base.
 *
 * === Ce que ce script fait ===============================================
 *
 * Il extrait chaque `select('...')` du Worker, le rejoue contre Supabase avec
 * `limit=0` — aucune donnée ne voyage, seule la résolution des relations est
 * exercée — et signale tout ce qui ne rend pas 200.
 *
 * `limit=0` est le point : on ne vérifie pas les données, on vérifie que la
 * requête est **exprimable** sur ce schéma-là.
 *
 * Usage :
 *     node scripts/check-jointures.mjs
 */
import { readFileSync } from 'node:fs'

const racine = new URL('../', import.meta.url)

/** Les variables de `.env`, sans dépendance. */
function env() {
  const valeurs = {}
  for (const ligne of readFileSync(new URL('.env', racine), 'utf-8').split('\n')) {
    if (!ligne.includes('=') || ligne.trim().startsWith('#')) continue
    const coupe = ligne.indexOf('=')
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

/*
 * === Deux sources, et non une (26/10) ==================================
 *
 * Cette sonde ne lisait que le Worker. Or **le site parle a Supabase
 * directement**, avec la cle publique, et il a donc son propre jeu de
 * requetes — que rien ne verifiait.
 *
 * Deux d'entre elles etaient cassees depuis la migration 0046, par la meme
 * ambiguite que les six du Worker corrigees le 25/10 :
 *
 *   * la **vitrine des cours** du site — `PGRST201`, vide en production ;
 *   * l'**annuaire des professeurs** du site — idem.
 *
 * Personne ne l'a vu parce que personne ne regardait. Une sonde qui couvre
 * une moitie du produit donne un feu vert pour l'autre moitie, ce qui est
 * pire qu'aucune sonde : elle rassure.
 *
 * Les deux fichiers sont donc lus, et chaque faute dit **d'ou** elle vient.
 */
const sources = [
  {
    nom: 'worker',
    code: readFileSync(new URL('api/[[...route]].ts', racine), 'utf-8'),
  },
  {
    nom: 'site',
    code: readFileSync(
      new URL('../frontend/web/src/api/supabase.ts', racine),
      'utf-8',
    ),
  },
]

/**
 * Chaque `.from('table')` suivi de son `.select(...)`.
 *
 * On lit les deux ensemble parce qu'un `select` seul ne dit pas sur quelle
 * table il porte — et c'est la table qui décide quelles relations existent.
 *
 * === Pourquoi cette extraction refuse plutôt que de deviner ==============
 *
 * La première version prenait tout ce qui séparait `.from(` de `.select(`
 * avec un `[\s\S]*?`, puis recollait **tous** les littéraux de chaîne
 * trouvés. Elle a produit vingt faux positifs : des `select` composés de
 * morceaux appartenant à d'autres appels, dont un mémorable —
 * `column parents.idinstitutionsid does not exist`, recollé depuis trois
 * littéraux sans rapport.
 *
 * Une sonde qui crie au loup vingt fois est pire qu'aucune sonde : on
 * apprend à ignorer sa sortie, et le jour où elle a raison, personne ne
 * lit.
 *
 * Elle n'accepte donc qu'un argument de `select` **entièrement composé de
 * littéraux** et de `+` — ce qui couvre les deux formes du Worker, la
 * chaîne simple et la concaténation sur plusieurs lignes — et **ignore**
 * tout le reste en le comptant. Ce qu'elle ne comprend pas, elle le dit, au
 * lieu de l'inventer.
 */
/**
 * Les constantes de haut niveau faites **uniquement** de litteraux.
 *
 * --- Pourquoi elles existent, et pourquoi la sonde doit les suivre -----
 *
 * `COLONNES_DEVOIR` est une liste de colonnes lue par trois routes. La poser
 * une fois evite trois listes qui s'ecartent — mais `.select(COLONNES_DEVOIR)`
 * n'est pas un litteral, donc la sonde la comptait parmi les « ignorees ».
 *
 * Et une requete ignoree n'est pas une requete sure : c'est une requete dont
 * **personne ne verifie qu'elle resout**. Trois `select` sortaient ainsi du
 * seul garde qui attrape un `PGRST201` — exactement la famille de pannes qui
 * a mis le catalogue en 500 apres la migration 0046.
 *
 * --- Les trois formes que ce depot emploie, et pourquoi les trois ----
 *
 * Le 26/10, la sonde n'en lisait qu'une. Les deux autres faisaient ignorer
 * six requetes de plus, et **une requete ignoree n'est pas une requete sure**
 * — c'est une requete dont personne ne verifie qu'elle resout. Deux pannes de
 * production s'y cachaient (`/tutoring/offers` et `/operations/redemptions`).
 *
 *     const A = 'a, ' + 'b'          la forme simple
 *     const B =                      la valeur sur la ligne suivante
 *       'a, ' + 'b'
 *     const C = `                    un gabarit multiligne, sans ${}
 *       a, b
 *     `
 *
 * Ce qui reste ignore : un gabarit qui **interpole autre chose** qu'une
 * constante connue, et tout ce qui se construit a l'execution. Une sonde qui
 * devine est une sonde qui se tait a tort.
 */
/**
 * Une valeur a-t-elle la **forme** d'une liste de colonnes ?
 *
 * Le garde-fou de la resolution. Sans lui, la sonde substituerait n'importe
 * quelle variable dont le nom se trouve dans un `select`, et fabriquerait une
 * requete qui n'existe pas — pour la declarer ensuite valable. Un faux vert
 * est le seul resultat qu'une sonde ne doit jamais produire.
 *
 * Une liste de colonnes PostgREST ne contient que des noms, des virgules, des
 * parentheses d'embarquement, et les marqueurs `!` et `*`. Tout le reste —
 * une accolade, un point-virgule, un operateur — veut dire qu'on a lu autre
 * chose, et la requete repart dans les ignorees.
 */
function ressembleAUneListeDeColonnes(valeur) {
  return (
    valeur.includes(',')
    && /^[\s\w,().!*:-]+$/.test(valeur)
  )
}

/**
 * Les declarations de listes de colonnes, sous les quatre formes du depot.
 *
 * --- Pourquoi quatre, et pourquoi `this.` ----------------------------
 *
 * Le Worker pose des constantes de module ; le site pose des **champs de
 * classe** (`private readonly teacherColumns = ...`) et les lit par
 * `this.teacherColumns`. Six requetes du site sortaient de la sonde pour
 * cette seule raison, dont `teacherColumns` — l'annuaire des professeurs,
 * **casse en production** depuis la migration 0046.
 *
 * Chaque nom est donc enregistre deux fois : nu, et prefixe de `this.`.
 */
function constantesLitterales(code) {
  const table = new Map()

  const poser = (nom, valeur) => {
    if (!ressembleAUneListeDeColonnes(valeur)) return
    table.set(nom, valeur)
    table.set(`this.${nom}`, valeur)
  }

  // Formes A et B : des litteraux simples joints par `+`. `codeRecolle` a deja
  // ramene la valeur sur la ligne de la declaration.
  for (const trouve of code.matchAll(
    /^\s*(?:const|let|(?:private |public )?readonly) ([A-Za-z][A-Za-z0-9_]*) =\s*((?:\s*'[^']*'\s*\+?)+)$/gm,
  )) {
    const morceaux = [...trouve[2].matchAll(/'([^']*)'/g)].map((x) => x[1])
    const reste = trouve[2].replace(/'[^']*'/g, '').replace(/[\s+]/g, '')
    if (reste === '' && morceaux.length > 0) {
      poser(trouve[1], morceaux.join(''))
    }
  }

  // Formes C et D : un gabarit multiligne sans interpolation. `[^`$]*` exclut
  // `${`, donc un gabarit qui interpole ne passe pas ici — il sera substitue
  // plus bas, une fois les autres connues.
  for (const trouve of code.matchAll(
    /^\s*(?:const|let|(?:private |public )?readonly) ([A-Za-z][A-Za-z0-9_]*) = `([^`$]*)`/gm,
  )) {
    poser(trouve[1], trouve[2])
  }

  return table
}

/**
 * Remplace `${CONSTANTE}` par sa valeur dans un gabarit.
 *
 * Un seul passage suffit dans ce depot : `applications` interpole `JOB_FIELDS`,
 * qui est lui-meme un gabarit sans interpolation. Si une constante venait un
 * jour a interpoler une autre, ce qui reste apres un passage porterait encore
 * un `${`, et la requete serait ignoree — donc comptee, pas supposee bonne.
 */
function substituer(texte, constantes) {
  // `${JOB_FIELDS}` comme `${this.jobColumns}` : les deux formes existent, et
  // c'est la seconde qui cachait l'annuaire du site.
  return texte.replace(
    /\$\{((?:this\.)?[A-Za-z][A-Za-z0-9_]*)\}/g,
    (entier, nom) => (constantes.has(nom) ? constantes.get(nom) : entier),
  )
}

/**
 * Une constante peut s'ecrire sur plusieurs lignes, et le motif ci-dessus est
 * ancre par ligne. On recolle donc deux formes de continuation :
 *
 *   * une ligne qui finit par `+` se prolonge dans la suivante ;
 *   * une ligne qui finit par `=` aussi — `CHAMPS_PROFESSEUR` s'ecrit ainsi,
 *     et c'est pour cette seule raison qu'il etait ignore. Une requete non
 *     verifiee pour une question de mise en forme, ce qui est exactement le
 *     genre de hasard dont ce depot a appris a se mefier.
 *
 * Les gabarits ne sont pas touches : leurs retours a la ligne font partie de
 * leur valeur, et `select` les normalise ensuite.
 */
function codeRecolle(code) {
  return code
    .replace(/\+\s*\n\s*/g, '+ ')
    .replace(
      /^(\s*(?:const|let|(?:private |public )?readonly) [A-Za-z][A-Za-z0-9_]* =)\s*\n\s*(?=')/gm,
      '$1 ',
    )
}

function requetes(worker, source) {
  const trouvees = []
  let ignorees = 0

  const constantes = constantesLitterales(codeRecolle(worker))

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

  for (const m of worker.matchAll(/\.from\(\s*'([a-z_]+)'\s*\)/g)) {
    const table = m[1]

    // Le `.select(` qui suit, sans qu'un autre `.from(` s'interpose.
    const apres = worker.slice(m.index + m[0].length)
    const ouSelect = apres.search(/\.select\(/)
    if (ouSelect < 0) continue
    const entre = apres.slice(0, ouSelect)
    if (/\.from\(/.test(entre)) continue

    const brut = argument(m.index + m[0].length + ouSelect + '.select'.length)
    if (brut === null) continue

    /*
     * Un argument que cette sonde sait lire : des littéraux, des `+`, des
     * espaces, et rien d'autre. Un gabarit avec `${...}`, un objet
     * d'options, une variable — on passe, et on le compte.
     */
    /*
     * --- La virgule finale, et ce qu'elle cachait (26/10) -------------
     *
     * Prettier ferme un appel multiligne par une virgule finale :
     *
     *     .select(
     *       'id, titre, '
     *         + 'teachers ( id )',      <-- celle-ci
     *     )
     *
     * Elle survivait au retrait des litteraux, et l'argument etait donc juge
     * « compose autrement que par des litteraux » : la requete partait dans
     * les ignorees, **en silence**.
     *
     * Ce n'etait pas une requete quelconque. C'etait `GET /courses` — la
     * route dont la panne du 25/10 a fait ecrire cette sonde. Elle a trouve
     * les six requetes voisines et jamais celle-la. Si je n'avais corrige que
     * `/courses` ce jour-la, la sonde aurait ete verte avec la production
     * cassee.
     *
     * On retire donc **une** virgule, et seulement en fin d'argument. Un vrai
     * second argument — `.select('…', { count: 'exact' })` — laisse ses
     * accolades derriere lui et reste ignore, ce qui est correct : la sonde ne
     * sait pas lire un objet d'options.
     */
    let brutSansVirguleFinale = brut.replace(/,\s*$/, '')

    /*
     * --- Un objet d'options en queue (26/10) --------------------------
     *
     *     .select('id', { count: 'exact', head: true })
     *
     * Quatre comptages de ce depot s'ecrivent ainsi, et ils etaient ignores
     * pour un argument qui n'a rien a voir avec le `select`. On coupe donc a
     * la premiere accolade de premier niveau : ce qui precede est le `select`,
     * ce qui suit ne regarde pas PostgREST.
     *
     * Volontairement limite au premier niveau : un `select` qui contiendrait
     * une accolade n'existe pas, et si cela arrivait, la coupe laisserait un
     * reste et la requete serait ignoree — comptee, pas supposee bonne.
     */
    const accolade = brutSansVirguleFinale.indexOf('{')
    if (accolade > 0) {
      const tete = brutSansVirguleFinale.slice(0, accolade).replace(/,\s*$/, '')
      // On ne coupe que si la tete est, elle, faite de litteraux : sinon on
      // fabriquerait un `select` a partir d'un morceau d'expression.
      const resteTete = tete
        .replace(/'[^']*'|`[^`$]*`/g, '')
        .replace(/[\s+]/g, '')
      if (resteTete === '') brutSansVirguleFinale = tete
    }

    // Une constante connue, seule : on la remplace par son contenu.
    const seule = brutSansVirguleFinale.trim()
    const resolu = constantes.has(seule)
      ? `'${constantes.get(seule)}'`
      // Un gabarit peut interpoler une constante connue : on substitue avant
      // d'analyser, sinon le `${...}` reste et fait ignorer la requete.
      : substituer(brutSansVirguleFinale, constantes)

    const litteraux = [...resolu.matchAll(/'([^']*)'|`([^`$]*)`/g)].map(
      (x) => x[1] ?? x[2],
    )
    const sansLitteraux = resolu
      .replace(/'[^']*'|`[^`$]*`/g, '')
      .replace(/[\s+]/g, '')

    if (litteraux.length === 0 || sansLitteraux !== '') {
      ignorees += 1
      continue
    }

    const select = litteraux
      .join('')
      .replace(/\s*\n\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (select === '') {
      ignorees += 1
      continue
    }

    trouvees.push({
      table,
      select,
      source,
      ligne: worker.slice(0, m.index).split('\n').length,
    })
  }

  return { trouvees, ignorees }
}

const liste = []
let ignorees = 0
for (const { nom, code } of sources) {
  const lues = requetes(code, nom)
  liste.push(...lues.trouvees)
  ignorees += lues.ignorees
}
console.log(
  `${liste.length} requête(s) lues, ${ignorees} ignorée(s) — `
    + 'composées autrement que par des littéraux.',
)
console.log()

if (liste.length < 40) {
  console.error(
    `Seulement ${liste.length} : le motif de lecture a changé, et ce script `
      + 'ne vérifierait presque rien. Corrigez-le avant de vous y fier.',
  )
  process.exit(1)
}

/*
 * --- Zéro ignorée, et c'est une règle (26/10) --------------------------
 *
 * Une requête ignorée n'est pas une requête sûre : c'est une requête dont
 * **personne ne vérifie qu'elle résout**. Et ce n'est pas théorique — le
 * 26/10, quarante-quatre requêtes étaient ignorées, et deux d'entre elles
 * rendaient 500 en production depuis des semaines :
 *
 *   * `GET /tutoring/offers` — `PGRST201`, la septième jointure ambiguë de la
 *     migration 0046. L'onglet principal d'une famille, d'un élève, d'une
 *     école et d'un visiteur, vide ;
 *   * `GET /operations/redemptions` — `PGRST200`, une jointure **impossible
 *     par construction** : `redemptions.user_id` référence `auth.users` et
 *     non `profiles`. Cette route n'a jamais pu s'ouvrir.
 *
 * Les raisons de leur mise à l'écart étaient dérisoires : une virgule finale
 * posée par le formateur, un gabarit multiligne. Aucune n'avait de rapport
 * avec ce que la requête demandait à la base.
 *
 * Pire : `GET /courses` était ignorée **depuis le début** — la route dont la
 * panne du 25/10 a fait écrire cette sonde. Elle a trouvé les six requêtes
 * voisines et jamais celle-là. Si je n'avais corrigé que `/courses` ce
 * jour-là, elle aurait été verte avec la production cassée.
 *
 * Donc : on refuse de rendre un feu vert tant qu'il reste une ignorée. Soit
 * l'extracteur apprend la forme, soit la requête s'écrit autrement. Ce qui
 * est interdit, c'est de ne pas savoir.
 */
if (ignorees > 0) {
  console.error(
    `${ignorees} requête(s) ignorée(s) — donc **non vérifiées**. Chacune peut `
      + 'rendre 500 en production sans que rien ne le signale : cela est '
      + 'arrivé trois fois.\n'
      + 'Apprenez sa forme à l’extracteur, ou écrivez la requête avec des '
      + 'littéraux.',
  )
  process.exit(1)
}

const fautives = []
let vues = 0

for (const { table, select, ligne, source } of liste) {
  // `limit=0` : aucune donnée ne voyage. On vérifie que la requête est
  // exprimable, pas ce qu'elle rend.
  /*
   * Les espaces partent, et c'est indispensable.
   *
   * `supabase-js` retire les blancs du `select` avant de l'envoyer ; le
   * parseur de PostgREST n'accepte pas `parents ( user_id )` avec espaces,
   * il veut `parents(user_id)`. Le Worker ecrit la forme lisible, et la
   * bibliotheque la normalise pour lui.
   *
   * Sans cette ligne, la sonde signalait six requetes parfaitement valables
   * avec un `PGRST100` — « unexpected ')' » — c'est-a-dire qu'elle
   * reprochait au code un defaut qui etait dans sa propre requete. Une sonde
   * qui accuse a tort apprend a ignorer ses sorties.
   */
  const normalise = select.replace(/\s+/g, '')

  const adresse =
    `${url}/rest/v1/${table}`
    + `?select=${encodeURIComponent(normalise)}&limit=0`

  const reponse = await fetch(adresse, {
    headers: { apikey: cle, Authorization: `Bearer ${cle}` },
  })

  vues += 1
  if (reponse.ok) continue

  const corps = await reponse.text()
  let code = ''
  try {
    code = JSON.parse(corps).code ?? ''
  } catch {
    code = ''
  }

  fautives.push({ table, ligne, source, statut: reponse.status, code, corps })
}

console.log(`${vues} requête(s) rejouées contre la base.\n`)

if (fautives.length === 0) {
  console.log('Toutes répondent sur le schéma réel.')
  process.exit(0)
}

for (const f of fautives) {
  // La source, et non seulement la ligne : deux fichiers sont lus, et
  // « ligne 1552 » sans dire lequel envoie chercher dans le mauvais.
  console.error(
    `✗ ${f.source} ligne ${f.ligne} — ${f.table} — ${f.statut} ${f.code}`,
  )
  if (f.code === 'PGRST201') {
    console.error(
      '  Relation ambiguë : deux chemins mènent à la table jointe. Nommez la '
        + 'clé étrangère — `profiles!teachers_user_id_fkey ( ... )` — et la '
        + 'jointure cessera de dépendre de ce qu’on ajoutera à côté.',
    )
  } else {
    console.error(`  ${f.corps.slice(0, 200)}`)
  }
}

console.error(
  `\n${fautives.length} requête(s) ne répondent pas sur ce schéma. `
    + 'Chacune rend un 500 en production, sur une route qui a l’air correcte.',
)
process.exit(1)
