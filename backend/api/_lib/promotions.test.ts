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

/*
 * Le 28/12, le propriétaire change la règle : « Mon réseau » est gratuit ;
 * « toute la communauté » est comprise dans l'abonnement annonces du mois (dix
 * annonces, 500 000 GNF), sinon chaque jour coûte 300 000 GNF. La formule
 * MASTER n'est plus exigée : le prix se lit au simulateur avant de publier.
 */
describe('publier : le réseau gratuit, la communauté au prix dit', () => {
  const publier = route('post', '/promotions')

  it('les deux prix sont nommés une fois', () => {
    assert.match(code, /const ANNONCE_PRIX_PAR_JOUR = 300_000/)
    assert.match(code, /const ANNONCES_ABONNEMENT = \{ prixGnf: 500_000, annonces: 10 \}/)
  })

  it('seule la communauté se paie, au jour, hors abonnement', () => {
    assert.match(publier, /const pourTous = recu\.data\.visibility === 'PUBLIC'/)
    assert.match(publier, /if \(pourTous\)/)
    assert.match(publier, /const montantGnf = jours \* ANNONCE_PRIX_PAR_JOUR/)
    assert.match(publier, /kind: 'JOURS'/)
    assert.doesNotMatch(publier, /formule\.code !==/)
  })

  it('elle est reservee a un etablissement', () => {
    assert.match(publier, /institutionIdOf\(userId\)/)
    assert.match(publier, /Réservé à un établissement/)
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
    // Et une vidéo MP4 de cinquante mégas au plus, depuis le 28/12.
    assert.match(media, /'video\/mp4'/)
    assert.match(media, /50 \* 1024 \* 1024/)
  })
})

describe('elle part en ligne, et s arrete d elle-meme', () => {
  const publier = route('post', '/promotions')

  it('mon reseau part ACTIVE, toute la communaute attend l equipe (0121)', () => {
    /*
     * « Mon réseau » est gratuit et part tout de suite. « Toute la
     * communauté » est payante : un brouillon que l'équipe valide, et qui
     * passe en ligne validé ET payé.
     */
    assert.match(publier, /status: pourTous \? 'DRAFT' : 'ACTIVE'/)
    assert.match(publier, /starts_at:/)
    assert.match(publier, /ends_at:/)
  })

  it('sans facture enregistree, l annonce payante n existe pas', () => {
    // Sinon la validation la mettrait en ligne gratuitement.
    assert.match(publier, /\.from\('promotions'\)\.delete\(\)\.eq\('id', ligne\.id\)/)
  })

  it('le flux ne lit que les actives, et s arrete a la fin achetee', () => {
    const flux = route('get', '/promotions/feed')
    assert.match(flux, /\.eq\('status', 'ACTIVE'\)/)
    assert.match(flux, /Date\.parse\(String\(p\.ends_at\)\) > maintenant/)
  })

  it('et tout le monde les voit, comptes payants compris (28/12)', () => {
    // « Toute la communauté » se vend : la cacher aux familles abonnées
    // retirait à l'école une audience qu'elle payait.
    const flux = route('get', '/promotions/feed')
    assert.doesNotMatch(flux, /PAID_PLAN/)
    assert.doesNotMatch(flux, /formule !== 'FREE'/)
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
