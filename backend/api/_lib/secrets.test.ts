import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'

/**
 * Chaque variable que le Worker lit a-t-elle une facon d'arriver ?
 *
 * --- Le defaut qui a fait ecrire ce fichier -------------------------------
 *
 * `scripts/put-secrets.mjs` existe pour une raison, ecrite dans son en-tete :
 * « la liste est ecrite une fois, et le script dit ce qui manque plutot que de
 * s'arreter au milieu ».
 *
 * Le 24/10, cette liste avait derive. Le Worker lisait trois variables qui n'y
 * figuraient nulle part :
 *
 *     RESEND_API_KEY        arrivee avec le lot 4 (_lib/courriel.ts)
 *     MAIL_FROM             idem
 *     R2_DOCUMENTS_BUCKET   arrivee avec le depot des pieces
 *
 * Aucune ne fait tomber le serveur. `envoyerCourriel` rend un echec et l'ecran
 * affiche le mot de passe provisoire au lieu de l'envoyer ; le depot des
 * documents retombe sur le bucket des enregistrements. Le produit marche donc,
 * en moins bien, et **rien ne dit pourquoi**.
 *
 * C'est la forme de panne que ce depot produit le plus souvent, et c'est
 * precisement ce que ce script devait empecher.
 *
 * --- Ce que ce controle lit ----------------------------------------------
 *
 * Trois sources, en texte :
 *
 *   * les `process.env.X` du Worker et de ses modules ;
 *   * les deux listes de `put-secrets.mjs` ;
 *   * les `[vars]` de `wrangler.toml`, qui ne sont pas des secrets.
 *
 * Une variable lue doit etre dans l'une des deux dernieres. Sinon, elle n'a
 * aucune facon d'arriver sur un Worker deploye.
 */

const racine = new URL('../../', import.meta.url)

/**
 * Tout le dossier `api/`, et non une liste ecrite a la main.
 *
 * La premiere version nommait huit modules. Elle en manquait un — celui qui
 * lit `SUPABASE_URL` et `SUPABASE_ANON_KEY` — et declarait donc ces deux cles
 * « posees et jamais lues ». Une liste de fichiers derive exactement comme la
 * liste de secrets que ce controle surveille.
 */
function toutLeCode(): string {
  const morceaux: string[] = []

  const descendre = (dossier: URL): void => {
    for (const entree of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = new URL(
        entree.name + (entree.isDirectory() ? '/' : ''),
        dossier,
      )
      if (entree.isDirectory()) {
        descendre(chemin)
      } else if (entree.name.endsWith('.ts') && !entree.name.endsWith('.test.ts')) {
        morceaux.push(readFileSync(chemin, 'utf-8'))
      }
    }
  }

  descendre(new URL('api/', racine))
  return morceaux.join('\n')
}

const code = toutLeCode()

const script = readFileSync(new URL('scripts/put-secrets.mjs', racine), 'utf-8')
const wrangler = readFileSync(new URL('wrangler.toml', racine), 'utf-8')

/** Tout ce que le code lit dans l'environnement. */
function lues(): string[] {
  const noms = new Set<string>()
  for (const m of code.matchAll(/process\.env\.([A-Z_][A-Z0-9_]*)/g)) {
    noms.add(m[1])
  }
  return [...noms].sort()
}

/** Les noms cites dans les deux listes du script. */
function posees(): Set<string> {
  // Le script porte aussi des noms dans sa prose : on ne lit donc que les
  // chaines des deux tableaux, et non le fichier entier.
  const noms = new Set<string>()
  for (const bloc of ['const REQUIS = [', 'const FACULTATIFS = [']) {
    const debut = script.indexOf(bloc)
    assert.ok(debut > 0, `${bloc} introuvable : le script a ete reecrit`)
    const fin = script.indexOf('\n]', debut)
    const liste = script.slice(debut, fin)
    for (const m of liste.matchAll(/'([A-Z_][A-Z0-9_]*)'/g)) noms.add(m[1])
  }
  return noms
}

/** Les variables publiques, declarees dans `wrangler.toml`. */
function publiques(): Set<string> {
  const noms = new Set<string>()
  for (const m of wrangler.matchAll(/^([A-Z_][A-Z0-9_]*)\s*=/gm)) {
    noms.add(m[1])
  }
  // Pose par le moteur, jamais par nous.
  noms.add('NODE_ENV')
  return noms
}

describe('les variables d environnement', () => {
  const toutes = lues()

  it('la lecture en trouve, et la liste du script aussi', () => {
    assert.ok(toutes.length >= 20, `seulement ${toutes.length} : motif change`)
    assert.ok(posees().size >= 15, 'les listes du script sont introuvables')
  })

  it('chacune a une facon d arriver sur un Worker deploye', () => {
    const script_ = posees()
    const vars = publiques()

    const orphelines = toutes.filter(
      (nom) => !script_.has(nom) && !vars.has(nom),
    )

    assert.deepEqual(
      orphelines,
      [],
      'ces variables sont lues par le serveur et ne sont ni dans '
        + '`put-secrets.mjs` ni dans les `[vars]` de `wrangler.toml` : elles '
        + 'n arriveront jamais sur un Worker deploye, et le produit marchera '
        + 'en moins bien sans que rien ne le dise',
    )
  })

  it('et le script ne pose rien que le serveur ne lise', () => {
    /*
     * Dans l'autre sens : un secret pose et jamais lu est un secret de plus a
     * faire tourner, et personne ne saura s'il peut partir. C'est aussi le
     * signe d'un module retire dont la cle est restee.
     */
    const inutiles = [...posees()].filter((nom) => !toutes.includes(nom)).sort()
    assert.deepEqual(
      inutiles,
      [],
      'ces secrets sont poses et le serveur ne les lit pas : retirez-les du '
        + 'script, ou le module qui les lisait est parti sans eux',
    )
  })

  it('un secret n est pas une var publique, et l inverse', () => {
    /*
     * `ALLOWED_ORIGINS` et `DJOMY_ENVIRONMENT` sont dans `wrangler.toml` **a
     * dessein** : savoir qui peut appeler l'API et quelle caisse encaisse pour
     * de vrai doit se lire dans le depot. Les poser aussi en secret
     * donnerait deux sources, et celle qui gagne depend de Cloudflare.
     */
    const doublons = [...posees()].filter((nom) => publiques().has(nom)).sort()
    assert.deepEqual(
      doublons,
      [],
      'ces noms sont a la fois secrets et `[vars]` : deux sources pour une '
        + 'valeur, et c est Cloudflare qui tranche',
    )
  })
})

describe('le script ne montre jamais une valeur', () => {
  it('ni dans sa sortie, ni dans une erreur', () => {
    /*
     * Un secret recopie dans un journal de terminal est un secret qui a fuite.
     * Le script le promet dans son en-tete ; on le verifie.
     */
    const sorties = [...script.matchAll(/console\.(log|error|warn)\(([^\n]*)/g)]
    assert.ok(sorties.length > 0, 'le script ne dit plus rien')

    /*
     * On cherche une **interpolation** de la valeur, et non le mot.
     *
     * Le premier motif etait `/valeurs\.get|valeur\b/`, et il levait sur
     * « (valeur non affichee) » — la phrase meme qui promet de ne pas
     * l'afficher. Une garde qui leve sur sa propre promesse apprend a
     * desactiver les gardes.
     */
    for (const [, , argument] of sorties) {
      assert.doesNotMatch(
        argument,
        /\$\{\s*(valeurs\.get\([^)]*\)|valeur)\s*\}/,
        `une sortie du script interpole une valeur : ${argument.slice(0, 70)}`,
      )
    }
  })
})
