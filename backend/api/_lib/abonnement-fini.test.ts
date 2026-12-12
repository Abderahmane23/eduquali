import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import formules from '../../../shared/formules/formules.json' with { type: 'json' }
import { JOURS_AVANT_PURGE, JOURS_ESSAI } from './formules.ts'

/**
 * Ce que le serveur refuse quand l'abonnement est fini.
 *
 * Decision du proprietaire, 07/12 : « blocage immediat, 7 jours pour
 * renouveler ». Un cours achete cesse de se lire des le lendemain de
 * l'echeance, et les copies gardees sur le telephone sont effacees au
 * septieme jour.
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

describe('la lecture se ferme avec l’abonnement', () => {
  it('LA ROUTE DE LECTURE DEMANDE UN ABONNEMENT', () => {
    /*
     * Sans cette verification, le blocage se contourne en remettant la date
     * du telephone : le mur de l'application se tait, et l'URL signee part
     * comme avant.
     */
    assert.match(lecture, /formuleEffective\(/)
    assert.match(lecture, /formule\.code === 'FREE'/)
  })

  it('et elle refuse AVANT de signer', () => {
    /*
     * L'ordre est la seule chose qui compte ici. Une URL signee emise puis
     * regrettee vaut un cours offert, et elle circule : le refus doit tomber
     * avant `playbackUrls`.
     */
    const refus = lecture.indexOf("formule.code === 'FREE'")
    const signature = lecture.indexOf('playbackUrls')
    assert.ok(refus > 0, 'le refus a disparu')
    assert.ok(signature > 0, 'la signature a disparu')
    assert.ok(
      refus < signature,
      'la video est signee avant que l’abonnement soit verifie',
    )
  })

  it('l’essai lit tout', () => {
    /*
     * `formuleEffective` compte l'essai comme un abonnement. Juger sur
     * `plan` seul fermerait la lecture a qui essaie le produit — c'est-a-dire
     * exactement a qui on veut le montrer.
     */
    assert.match(lecture, /creeLe:/)
    /*
     * Soixante depuis le 12/12, sept avant. Ce qui est tenu ici n'est pas le
     * nombre — `formules.test.ts` le compare au fichier partage — mais qu'il
     * y en ait un : un essai de zero jour fermerait la lecture des la
     * premiere ouverture, et c'est exactement a qui essaie le produit.
     */
    assert.ok(JOURS_ESSAI > 0)
  })

  it('LE PROFESSEUR GARDE SES PROPRES COURS', () => {
    /*
     * Un professeur dont l'abonnement expire perdrait l'acces a son propre
     * travail : il relit ses cours pour les corriger. La vente demande deja
     * la formule Illimite ; la relecture, non.
     */
    assert.match(lecture, /teacherIdOf\(userId\)/)
    assert.match(lecture, /!estProfesseur/)
  })

  it('le refus dit combien de jours il reste, et que l’achat est garde', () => {
    /*
     * Un 403 muet fait croire a une panne ou a un achat perdu. Trois faits
     * dans la reponse : la raison, l'echeance, et le sursis — le client
     * compte les jours au lieu de les deviner.
     */
    assert.match(lecture, /reason: 'SUBSCRIPTION_ENDED'/)
    assert.match(lecture, /endedAt:/)
    assert.match(lecture, /graceDays: JOURS_AVANT_PURGE/)
    assert.match(lecture, /cours achetes sont gardes/)
  })

  it('L’ACHAT N’EST PAS SUPPRIME', () => {
    /*
     * Le test qui protege l'argent. Fermer la lecture est une decision
     * commerciale ; effacer la trace du paiement serait un vol, et la ligne
     * de `course_purchases` est la seule preuve qu'une famille a paye.
     *
     * On balaie donc le gestionnaire a la recherche d'une suppression.
     */
    assert.ok(
      !/from\('course_purchases'\)[\s\S]*?\.delete\(/.test(lecture),
      'la route de lecture touche a course_purchases',
    )
    assert.ok(
      !/\.delete\(/.test(lecture),
      'la route de lecture supprime quelque chose',
    )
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
