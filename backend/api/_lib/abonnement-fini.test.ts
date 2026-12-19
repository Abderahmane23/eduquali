import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import formules from '../../../shared/formules/formules.json' with { type: 'json' }
import { JOURS_AVANT_PURGE, JOURS_ESSAI } from './formules.ts'

/**
 * Ce que le serveur refuse quand l'abonnement est fini.
 *
 * Decision du proprietaire, 07/12 : « blocage immediat, 7 jours pour
 * renouveler ». Revue le 19/12 : le gratuit lit son cours du mois, comme
 * l'annonce son abonnement, et la video reste fermee au-dela jusqu'a
 * l'achat d'un abonnement. Le sursis des copies du telephone reste celui
 * du 07/12.
 *
 * --- Pourquoi le serveur, et pas seulement l'ecran --------------------
 *
 * Le mur affiche par l'application est une politesse. L'APK circule par
 * Bluetooth et se decompile en quelques minutes, et un blocage qui ne vit
 * que dans le client se contourne en remettant la date du telephone en
 * arriere. C'est le refus de **signer** qui tient la decision.
 */
const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/** Le corps d'un gestionnaire, commentaires retires. */
const gestionnaire = (depart: string) => {
  const debut = brut.indexOf(depart)
  assert.ok(debut > 0, `${depart} a disparu`)
  return brut
    .slice(debut, brut.indexOf('\napp.', debut + 1))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

const lecture = gestionnaire("app.get('/videos/:itemId/url'")

describe('la lecture suit le cours du mois (19/12)', () => {
  it('LA ROUTE DE LECTURE JUGE SUR LA FORMULE EFFECTIVE, ET SUR SON QUOTA', () => {
    /*
     * Decision du proprietaire, 19/12 : le gratuit lit son cours du mois,
     * comme l'annonce son abonnement ; au-dela, la video reste fermee
     * jusqu'a l'achat d'un abonnement. L'ancienne porte, qui fermait tout
     * au gratuit, ne doit pas revenir.
     */
    assert.match(lecture, /formuleEffective\(/)
    assert.match(lecture, /lectureDuCours\(/)
    assert.ok(
      !/formule\.code === 'FREE'/.test(lecture),
      'la route ferme de nouveau tout au gratuit',
    )
  })

  it('et elle refuse AVANT de signer', () => {
    /*
     * L'ordre est la seule chose qui compte ici. Une URL signee emise puis
     * regrettee vaut un cours offert, et elle circule : le refus doit tomber
     * avant `playbackUrls`.
     */
    const refus = lecture.indexOf("reason: 'QUOTA_COURS'")
    const signature = lecture.indexOf('playbackUrls')
    assert.ok(refus > 0, 'le refus a disparu')
    assert.ok(signature > 0, 'la signature a disparu')
    assert.ok(refus < signature, 'la video est signee avant que le quota soit verifie')
  })

  it('on ne compte un cours qu’a qui y a droit', () => {
    /*
     * RLS d'abord : un compte qui n'a pas achete le cours recoit 404, et
     * son cours du mois n'est pas consomme pour rien.
     */
    const rls = lecture.indexOf("from('course_items')")
    const compte = lecture.indexOf("from('usage_events').upsert(")
    assert.ok(rls > 0 && compte > 0)
    assert.ok(rls < compte, 'le quota est consomme avant de savoir si le cours est a lui')
    // Une ligne par cours : on avance sa date, on n'en ajoute pas.
    assert.match(lecture, /onConflict: 'owner_id,ressource,cible_id'/)
    assert.match(lecture, /decision\.compter/)
  })

  it('l’essai lit tout', () => {
    /*
     * `formuleEffective` compte l'essai comme un abonnement sans plafond :
     * `lectureDuCours` ne compte rien quand le quota est nul. Un essai de
     * zero jour fermerait la lecture des la premiere ouverture.
     */
    assert.match(lecture, /creeLe:/)
    assert.ok(JOURS_ESSAI > 0)
  })

  it('LE PROFESSEUR GARDE SES PROPRES COURS', () => {
    /*
     * Un professeur relit ses cours pour les corriger : son abonnement ne
     * decide pas de l'acces a son propre travail.
     */
    assert.match(lecture, /teacherIdOf\(userId\)/)
    assert.match(lecture, /!estProfesseur/)
  })

  it('le refus dit quoi faire', () => {
    /*
     * Un 403 muet fait croire a une panne ou a un achat perdu. Le motif est
     * distinct de la fin d'abonnement : le compte a un abonnement, c'est son
     * cours du mois qui est pris.
     */
    assert.match(lecture, /error: decision\.message/)
    assert.match(lecture, /reason: 'QUOTA_COURS'/)
  })

  it('L’ACHAT N’EST PAS SUPPRIME', () => {
    /*
     * Le test qui protege l'argent. Fermer la lecture est une decision
     * commerciale ; effacer la trace du paiement serait un vol, et la ligne
     * de `course_purchases` est la seule preuve qu'une famille a paye.
     */
    assert.ok(
      !/from\('course_purchases'\)[\s\S]*?\.delete\(/.test(lecture),
      'la route de lecture touche a course_purchases',
    )
    assert.ok(!/\.delete\(/.test(lecture), 'la route de lecture supprime quelque chose')
  })
})

describe('les sept jours vivent a un seul endroit', () => {
  it('le serveur et le telephone annoncent le meme sursis', () => {
    /*
     * `.sql` ne lit pas un JSON, et Dart ne lit pas TypeScript : les trois
     * declarent, et c'est cette epreuve qui les lie. Sans elle, un sursis
     * change ici laisserait le telephone effacer au septieme jour pendant
     * que le serveur en annonce dix.
     */
    const dart = readFileSync(
      new URL(
        '../../../frontend/mobile/lib/domain/usecases/subscription_rules.dart',
        import.meta.url,
      ),
      'utf-8',
    )
    const trouve = /const int joursAvantPurge = (\d+);/.exec(dart)
    assert.ok(trouve, 'joursAvantPurge a disparu du telephone')
    assert.equal(
      Number(trouve[1]),
      JOURS_AVANT_PURGE,
      'le telephone et le serveur n’annoncent pas le meme sursis',
    )
  })

  it('et il n’est recopie nulle part dans le Worker', () => {
    /*
     * La lecon de `commissionVente`, qui vivait a quatre endroits dont deux
     * se contredisaient. Un nombre recopie mentira le jour ou le delai
     * change — et il mentira **a l'ecran**, parce que c'est le client qui
     * affiche et le serveur qui refuse.
     */
    const nu = brut
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]*\/\/.*$/gm, '')
    assert.ok(
      !/graceDays:\s*7\b/.test(nu),
      'le sursis est tape en clair : passez par JOURS_AVANT_PURGE',
    )
  })

  it('l’essai et le sursis restent deux nombres distincts', () => {
    /*
     * Ils valent sept tous les deux, et c'est voulu : meme ordre de
     * grandeur, rien a expliquer. Mais ce sont deux decisions — l'une ouvre
     * un produit, l'autre ferme une porte — et les confondre en une seule
     * constante ferait bouger les deux le jour ou l'une change.
     */
    const nu = readFileSync(new URL('./formules.ts', import.meta.url), 'utf-8')
    assert.match(nu, /export const JOURS_ESSAI = \d+/)
    assert.match(nu, /export const JOURS_AVANT_PURGE = \d+/)
    assert.ok(
      !/JOURS_AVANT_PURGE = JOURS_ESSAI/.test(nu),
      'le sursis est devenu un alias de l’essai',
    )
  })
})

describe('le fichier partage porte aussi le sursis', () => {
  it('pour que les trois clients le lisent au meme endroit', () => {
    const f = formules as Record<string, unknown>
    assert.equal(
      f.joursAvantPurge,
      JOURS_AVANT_PURGE,
      'formules.json et le serveur n’annoncent pas le meme sursis',
    )
  })
})
