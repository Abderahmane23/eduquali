import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Les quinze premieres minutes d'un direct, en public.
 *
 * --- Ce que ces epreuves gardent ------------------------------------------
 *
 * Le lot 3 demandait « direct public 15 min, puis rediffusion privee reservee
 * aux inscrits ». Lu au pied de la lettre, cela fait entrer un compte gratuit
 * **dans la salle** pendant un quart d'heure — avec les prenoms des eleves
 * inscrits a l'ecran et leur fil de questions.
 *
 * Refuse le 23/10 : ce sont les quinze premieres minutes de
 * l'**enregistrement** qui deviennent publiques, apres la seance.
 *
 * La tentation de revenir a la lecture litterale est reelle : elle est plus
 * directe, elle n'attend pas la fin du cours, et rien dans le code ne
 * l'interdirait. C'est pourquoi ces epreuves existent.
 */

const worker = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')

const code = worker
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')

/** Le corps d'une route, de sa declaration a la suivante. */
function route(methode: string, chemin: string): string {
  const debut = code.indexOf(`app.${methode}('${chemin}'`)
  assert.ok(debut > 0, `${methode} ${chemin} introuvable`)
  const suite = code.slice(debut + 10).search(/\napp\.(get|post|patch|delete)\(/)
  return suite === -1 ? code.slice(debut) : code.slice(debut, debut + 10 + suite)
}

describe('la salle reste fermee', () => {
  const jeton = route('post', '/live/sessions/:id/token')

  it('elle exige toujours un compte', () => {
    assert.match(jeton, /if \(!userId\) return c\.json/)
  })

  it('et une place payee, ou d etre le professeur', () => {
    /*
     * Les deux conditions qui gardent la salle. Si un jour un troisieme
     * chemin y entre — « spectateur », « invite », « apercu » — cette epreuve
     * ne le verra pas, mais celle d'en dessous si.
     */
    assert.match(jeton, /estLeProfesseur/)
    assert.match(jeton, /from\('session_enrolments'\)/)
    assert.match(jeton, /'CONFIRMED'/)
  })

  it('aucun jeton de spectateur, ni de duree partielle', () => {
    /*
     * Ce qu'une lecture litterale aurait produit : un jeton sans droit de
     * publier, expirant quinze minutes apres le debut. Il n'y en a pas, et il
     * ne doit pas y en avoir — ce serait des inconnus dans une salle
     * d'enfants.
     */
    /*
     * `/15 \* 60/` figurait ici et attrapait `15 * 60_000` — la fenetre
     * d'ouverture de la salle, quinze minutes avant le debut, qui est une
     * regle legitime et sans rapport. Une garde qui leve sur ce qu'elle
     * protege apprend a desactiver les gardes.
     *
     * `EXTRAIT_DIRECT` la remplace : qui implementerait un spectateur de
     * quinze minutes emploierait la constante partagee, et non un nombre
     * recopie.
     */
    for (const motif of [
      /canPublish:\s*false/,
      /spectateur/i,
      /viewerOnly/,
      /EXTRAIT_DIRECT/,
    ]) {
      assert.doesNotMatch(
        jeton,
        motif,
        'un chemin de spectateur est apparu dans la salle : les prenoms des '
          + 'eleves y sont affiches',
      )
    }
  })
})

describe('l apercu est public, et c est un decoupage', () => {
  const apercu = route('get', '/live/sessions/:id/preview')

  it('il ne demande aucun compte', () => {
    /*
     * C'est tout son objet : un visiteur doit pouvoir juger un cours en
     * direct avant d'acheter une place. Exiger un compte ici reviendrait a
     * demander de s'inscrire pour savoir s'il y a une raison de s'inscrire.
     */
    assert.doesNotMatch(
      apercu,
      /if \(!userId\) return c\.json/,
      'l apercu exige un compte : il ne sert plus a convaincre personne',
    )
  })

  it('il decoupe, il ne borne pas un lecteur', () => {
    /*
     * La raison de la bande-annonce, mot pour mot : un lecteur qui
     * s'arreterait a quinze minutes se contourne en avancant la barre, et ce
     * qu'on y gagnerait est la seance entiere.
     */
    assert.match(apercu, /video\.createClip\(/)
    assert.match(apercu, /startSeconds: EXTRAIT_DIRECT\.debut/)
  })

  it('quinze minutes, et non quinze secondes', () => {
    /*
     * Les deux extraits du produit valent « quinze », dans deux unites
     * differentes. C'est exactement le genre de paire qu'on melange : un
     * extrait de cours de quinze minutes donnerait le cours, un apercu de
     * direct de quinze secondes ne montrerait rien.
     */
    assert.match(code, /const EXTRAIT_COURS = \{ debut: 0, duree: 15 \}/)
    assert.match(code, /const EXTRAIT_DIRECT = \{ debut: 0, duree: 15 \* 60 \}/)
    assert.match(apercu, /EXTRAIT_DIRECT/)
    assert.doesNotMatch(
      apercu,
      /EXTRAIT_COURS/,
      'l apercu d un direct emploie l extrait d un cours video',
    )
  })

  it('il ne sort pas d un cours en vente', () => {
    // Un cours en brouillon n'a pas de vitrine : son apercu non plus.
    assert.match(apercu, /status !== 'PUBLISHED'/)
  })

  it('il attend que l enregistrement soit pret', () => {
    // Decouper une video en transcodage rend un extrait noir.
    assert.match(apercu, /recording_status !== 'READY'/)
  })

  it('l etat se constate a la lecture, sans cron', () => {
    /*
     * Cloudflare ne nous rappelle pas. Sans cette verification, un apercu
     * prepare resterait TRANSFERRING pour toujours — et la fiche ne
     * montrerait jamais rien, sans qu'une erreur soit ecrite nulle part.
     */
    assert.match(apercu, /video\.videoState\(apercu\)/)
    assert.match(apercu, /preview_status: etat/)
  })

  it('rien n est decoupe avant qu on le demande', () => {
    /*
     * Une seance que personne ne regarde ne coute aucun asset chez
     * Cloudflare. C'est le bon defaut : la plupart n'en auront jamais besoin,
     * et un cron decouperait tout.
     */
    assert.match(apercu, /if \(!apercu\) \{/)
  })

  it('204 quand il n y a rien a montrer, jamais une erreur', () => {
    /*
     * Trois cas rendent 204 : pas d'enregistrement, decoupage en cours,
     * decoupage echoue. Dans les trois, la seance existe — un 404 ou un 500
     * ferait afficher une panne la ou il n'y a qu'une absence.
     */
    assert.equal(
      (apercu.match(/c\.body\(null, 204\)/g) ?? []).length,
      3,
      'les absences ne rendent plus 204 : la fiche affichera une panne la ou '
        + 'il n y a qu une absence',
    )
  })

  it('l adresse est signee, et pas pour longtemps', () => {
    // Publique ne veut pas dire ouverte.
    assert.match(apercu, /playbackUrls\(apercu, \{ ttlSeconds: 1800 \}\)/)
  })
})

describe('la rediffusion entiere reste privee', () => {
  const replay = route('get', '/live/sessions/:id/replay')

  it('elle exige un compte et une place confirmee', () => {
    assert.match(replay, /if \(!userId\) return c\.json/)
    assert.match(replay, /from\('session_enrolments'\)/)
    assert.match(replay, /'CONFIRMED'/)
    assert.match(replay, /403/)
  })

  it('elle ne sert jamais l apercu a la place', () => {
    /*
     * Deux assets, deux droits. Servir l'apercu a un inscrit lui donnerait
     * quinze minutes au lieu de quatre-vingt-dix, et servir l'enregistrement
     * sur la route publique donnerait la seance entiere.
     */
    assert.doesNotMatch(replay, /preview_video_id/)
  })
})
