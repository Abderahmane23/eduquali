import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * La mise en avant d'un etablissement.
 *
 * --- Pourquoi ces regles ont change de place le 24/10 --------------------
 *
 * Elles vivaient dans `PromotionsRepository.publish`, cote telephone, qui
 * ecrivait **en local** et nulle part ailleurs : `promotions` n'est pas dans
 * le `WRITABLE` de `sync.ts`, et le Worker n'exposait que `/promotions/feed`
 * et `/promotions/:id/view`.
 *
 * Une ecole qui publiait depuis son telephone voyait la formule verifiee, la
 * ligne ecrite, le compteur « Affichages » a zero — et aucune famille ne
 * voyait jamais rien. Une fonction **payante** qui ne faisait rien.
 *
 * La formule est desormais jugee ici, et c'est la bonne place : l'APK circule
 * par Bluetooth et se decompile en quelques minutes. Le controle du telephone
 * reste, et c'est une politesse — il evite un aller-retour pour dire non.
 */

const worker = readFileSync(
  new URL('../[[...route]].ts', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n')

const code = worker
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')

function route(methode: string, chemin: string): string {
  const debut = code.indexOf(`app.${methode}('${chemin}'`)
  assert.ok(debut > 0, `${methode} ${chemin} introuvable`)
  const suite = code.slice(debut + 10).search(/\napp\.(get|post|patch|delete)\(/)
  return suite === -1 ? code.slice(debut) : code.slice(debut, debut + 10 + suite)
}

describe('publier demande la formule, et le serveur la juge', () => {
  const publier = route('post', '/promotions')

  it('la formule exigee est nommee une fois', () => {
    /*
     * Et non ecrite en dur dans la condition : le jour ou la mise en avant
     * passera dans une autre formule, c'est une ligne.
     */
    assert.match(code, /const FORMULE_PROMOTION: CodeFormule = 'MASTER'/)
    assert.match(publier, /formule\.code !== FORMULE_PROMOTION/)
  })

  it('l essai est compte, et l echeance aussi', () => {
    /*
     * `formuleEffective` et non `profil.plan` : juger sur le plan seul
     * refuserait la mise en avant pendant l'essai — exactement quand une
     * ecole essaie le produit — et l'accorderait apres l'echeance, ce qui
     * est l'erreur qui coute.
     */
    assert.match(publier, /formuleEffective\(\{/)
    assert.match(publier, /renouvelleLe:/)
    assert.match(publier, /creeLe:/)
  })

  it('le refus rend 402 et nomme la formule', () => {
    /*
     * 402 et non 403 : ce n'est pas un droit qui manque, c'est un paiement.
     * Le telephone s'en sert pour ouvrir la feuille des formules plutot que
     * d'afficher un refus sans sortie.
     */
    assert.match(publier, /requires: FORMULE_PROMOTION/)
    assert.match(publier, /\},\s*402,/)
  })

  it('elle est reservee a un etablissement', () => {
    assert.match(publier, /institutionIdOf\(userId\)/)
    assert.match(publier, /Reserve a un etablissement/)
  })
})

describe('ce que la promotion doit porter', () => {
  it('un titre et au moins une image', () => {
    const schema = code.slice(code.indexOf('const promotionSchema = z.object({'))
    const bloc = schema.slice(0, schema.indexOf('})'))

    assert.match(bloc, /title: z\.string\(\)\.trim\(\)\.min\(1\)/)
    assert.match(bloc, /mediaKeys: z\.array\([^)]*\)[^\n]*\.min\(1\)/)
  })

  it('des cles de notre stockage, jamais une adresse exterieure', () => {
    /*
     * Une URL vers ailleurs sortirait du depot ferme, et rien ne la
     * signerait. L'ecole enverrait son image chez un tiers, et la famille la
     * telechargerait de la.
     */
    const publier = route('post', '/promotions')
    assert.doesNotMatch(
      publier,
      /mediaUrls|z\.string\(\)\.url\(\)/,
      'la route accepte une adresse exterieure',
    )
    assert.match(publier, /media_paths: recu\.data\.mediaKeys\.join\(','\)/)
  })

  it('l adresse de depot est signee, et courte', () => {
    const media = route('post', '/promotions/media')
    assert.match(media, /expiresInSeconds: 600/)
    assert.match(media, /method: 'PUT'/)
  })

  it('seulement trois types d images, et cinq megas', () => {
    /*
     * Cinq megas : une photo de telephone passe largement, et au-dela l'envoi
     * n'aboutira pas sur une connexion guineenne. Le dire avant l'envoi evite
     * de le decouvrir a la fin.
     */
    const media = route('post', '/promotions/media')
    assert.match(media, /'image\/jpeg'/)
    assert.match(media, /'image\/png'/)
    assert.match(media, /'image\/webp'/)
    assert.match(media, /5 \* 1024 \* 1024/)
  })
})

describe('elle part en ligne, et s arrete d elle-meme', () => {
  const publier = route('post', '/promotions')

  it('ACTIVE, et non un brouillon de plus a confirmer', () => {
    /*
     * Une ecole qui remplit ce formulaire veut etre vue. Un brouillon a
     * confirmer est une etape qui ne sert personne — et celle qu'on oublie
     * de confirmer ne se voit jamais, sans que rien ne le dise.
     */
    assert.match(publier, /status: 'ACTIVE'/)
    assert.match(publier, /starts_at:/)
    assert.match(publier, /ends_at:/)
  })

  it('le flux ne lit que les actives', () => {
    // Une promotion terminee ne doit plus etre servie, et son `ends_at` seul
    // ne suffirait pas : il faudrait le comparer a chaque lecture.
    assert.match(route('get', '/promotions/feed'), /\.eq\('status', 'ACTIVE'\)/)
  })

  it('et seulement aux comptes gratuits', () => {
    /*
     * Payer, c'est ne plus voir de publicite — et c'est ce qui donne une
     * raison de passer a une formule payante.
     */
    const flux = route('get', '/promotions/feed')
    assert.match(flux, /formule !== 'FREE'/)
    assert.match(flux, /PAID_PLAN/)
  })

  it('la moins vue d abord', () => {
    // Une promotion achetee ne doit pas rester derriere une autre
    // indefiniment. C'est l'etalement le plus simple qui soit juste.
    assert.match(
      route('get', '/promotions/feed'),
      /\.order\('views', \{ ascending: true \}\)/,
    )
  })
})

describe('une ecole n agit que sur les siennes', () => {
  it('arreter demande la promotion ET son proprietaire', () => {
    /*
     * Sans la seconde condition, une ecole arreterait la mise en avant d'une
     * autre — et celle-ci ne saurait meme pas pourquoi elle a disparu.
     */
    const arret = route('post', '/promotions/:id/end')
    assert.match(arret, /\.eq\('id', c\.req\.param\('id'\)\)/)
    assert.match(arret, /\.eq\('institution_id', institutionId\)/)
  })

  it('la liste ne rend que les siennes', () => {
    const miennes = route('get', '/promotions/mine')
    assert.match(miennes, /\.eq\('institution_id', institutionId\)/)
  })

  it('et elle rend les affichages, que le serveur compte', () => {
    /*
     * « Affichages » est ce qu'une ecole achete. Le telephone l'affichait
     * depuis sa base locale, ou il restait a zero pour toujours — un chiffre
     * qui ne bouge pas vaut moins qu'aucun chiffre : il dit que personne ne
     * regarde.
     */
    assert.match(route('get', '/promotions/mine'), /views/)
  })
})
