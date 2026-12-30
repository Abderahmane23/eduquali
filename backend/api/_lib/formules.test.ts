import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  ESSAI,
  FORMULES,
  FORMULES_EN_VENTE,
  JOURS_DE_RELANCE,
  JOURS_ESSAI,
  PRIX_COURS_VIDEO,
  PRIX_SEANCE_DIRECT,
  STUDIO,
  FORMULES_ECOLE,
  montantEcole,
  prixMoyenParEleve,
  dansLEssai,
  debutDePeriode,
  estLEssai,
  estPayante,
  finDeLAcces,
  formuleDe,
  formuleEffective,
  jourDe,
  joursDEssaiRestants,
  relanceDue,
  verdict,
} from './formules.ts'

/**
 * Les regles d'acces, eprouvees sans base ni reseau.
 *
 * Ce module decide ce qu'un compte peut faire. Une regle d'acces qu'on ne
 * peut eprouver qu'en creant un compte et en attendant sept jours n'est
 * jamais eprouvee — et c'est precisement quand elle se trompe qu'elle coute
 * cher : soit on ferme la porte a qui a paye, soit on l'ouvre a qui n'a pas
 * paye.
 */

import { readFileSync } from 'node:fs'

/*
 * Les valeurs vendues viennent du fichier partage, pas de ce fichier.
 *
 * `shared/formules/formules.json` est lu ici et par l'epreuve jumelle du
 * mobile. Un prix change d'un seul cote ferait echouer l'autre : un ecran
 * qui annonce 100 000 GNF pendant que le serveur en demande 50 000 est
 * pire qu'un ecran sans prix.
 */
const PARTAGE = JSON.parse(
  readFileSync('../shared/formules/formules.json', 'utf-8'),
) as {
  joursEssai: number
  joursDeRelance: number
  assistantParJour: number
  essai: { quotas: Record<string, { max: number | null; periode: string }> }
  prix: {
    coursVideo: { minGnf: number; maxGnf: number }
    seanceEnDirect: { minGnf: number; maxGnf: number }
  }
  formules: {
    code: 'FREE' | 'PRO' | 'MASTER'
    nom: string
    prixGnf: number
    quotas: Record<string, { max: number | null; periode: string }>
    questionsEnDirect: boolean
    exercicesCorriges: boolean
  }[]
}

describe('Le fichier partage et le code disent la meme chose', () => {
  it('les jours d’essai, et les trois questions par jour', () => {
    assert.equal(JOURS_ESSAI, PARTAGE.joursEssai)
    /*
     * `assistantParJour` tient le plafond du **gratuit**, pas celui de
     * l'essai : depuis le 12/12 l'essai n'en a plus. La valeur partagee
     * reste utile — c'est elle qui s'applique quand les soixante jours sont
     * passes — mais elle se compare a `FORMULES.FREE`, et non a `ESSAI`.
     */
    assert.equal(FORMULES.FREE.quotas.assistant.max, PARTAGE.assistantParJour)
    // Depuis le 30/12, l'essai a son plafond : celui de `essai.quotas` du fichier.
    assert.deepEqual(ESSAI.quotas.assistant, PARTAGE.essai.quotas.assistant)
  })

  it('et la fenetre de relance', () => {
    assert.equal(JOURS_DE_RELANCE, PARTAGE.joursDeRelance)
    // Elle doit tenir DANS l'essai : une relance plus longue que l'essai
    // demanderait de souscrire des le premier jour, ce qui est exactement
    // ce que « tout est ouvert, sans jamais demander de paiement » refuse.
    assert.ok(JOURS_DE_RELANCE < JOURS_ESSAI)
  })

  it('LES BORNES D’UN PRIX SAISI A LA MAIN', () => {
    /*
     * A5. Elles vivaient a cinq endroits, et trois etaient faux : le
     * telephone sans maximum sur un cours video, le site sans maximum sur une
     * seance, et le telephone refusant le zero que le serveur accepte.
     *
     * Ce que cela donnait : un professeur tape 5 000 000, l'ecran lui annonce
     * « il te revient 4 000 000 », puis le serveur refuse. Le chiffre affiche
     * etait faux au moment ou il rassurait.
     */
    assert.deepEqual(
      { minGnf: PRIX_COURS_VIDEO.minGnf, maxGnf: PRIX_COURS_VIDEO.maxGnf },
      PARTAGE.prix.coursVideo,
    )
    assert.deepEqual(
      {
        minGnf: PRIX_SEANCE_DIRECT.minGnf,
        maxGnf: PRIX_SEANCE_DIRECT.maxGnf,
      },
      PARTAGE.prix.seanceEnDirect,
    )
  })

  it('et seule la video peut valoir zero', () => {
    /*
     * Un cours offert fait venir du monde sur les suivants. Une seance en
     * direct coute une salle de visioconference a chaque fois, et quinze
     * places offertes se remplissent sans que personne vienne.
     */
    assert.equal(PRIX_COURS_VIDEO.minGnf, 0)
    assert.ok(PRIX_SEANCE_DIRECT.minGnf > 0)
  })

  it('chaque formule porte le meme prix et les memes quotas', () => {
    for (const attendue of PARTAGE.formules) {
      const reelle = FORMULES[attendue.code]
      assert.ok(reelle, `formule ${attendue.code} absente du code`)
      assert.equal(reelle.nom, attendue.nom, attendue.code)
      assert.equal(reelle.prixGnf, attendue.prixGnf, attendue.code)
      assert.equal(
        reelle.questionsEnDirect,
        attendue.questionsEnDirect,
        attendue.code,
      )
      assert.equal(
        reelle.exercicesCorriges,
        attendue.exercicesCorriges,
        attendue.code,
      )
      for (const [ressource, quota] of Object.entries(attendue.quotas)) {
        const vrai = reelle.quotas[ressource as 'assistant']
        assert.equal(vrai.max, quota.max, `${attendue.code}.${ressource}.max`)
        assert.equal(
          vrai.periode,
          quota.periode,
          `${attendue.code}.${ressource}.periode`,
        )
      }
    }
  })
})

const LE = (iso: string) => new Date(iso)

describe('L’essai de soixante jours', () => {
  const inscription = LE('2026-10-01T10:00:00Z')

  it('dure soixante jours pleins', () => {
    /*
     * Sept jusqu'au 12/12. Decision du proprietaire : « toutes les features
     * doivent etre disponibles sans jamais demander de paiement », et
     * soixante jours est le temps qu'il a fixe avant de refermer.
     */
    assert.equal(dansLEssai(inscription, LE('2026-10-01T10:00:01Z')), true)
    assert.equal(dansLEssai(inscription, LE('2026-11-29T23:00:00Z')), true)
    assert.equal(dansLEssai(inscription, LE('2026-11-30T10:00:01Z')), false)
  })

  it('annonce ce qu’il en reste', () => {
    assert.equal(joursDEssaiRestants(inscription, inscription), JOURS_ESSAI)
    /*
     * Un jour entame compte pour un jour entier.
     *
     * Le 7 a 9 h, il reste vingt-cinq heures : on annonce deux jours, pas
     * un. Arrondir vers le bas dirait « il reste 1 jour » a quelqu'un qui en
     * a encore un et demi, et l'ecran qui pousse a s'abonner mentirait dans
     * le sens qui l'arrange.
     */
    assert.equal(
      joursDEssaiRestants(inscription, LE('2026-11-29T09:00:00Z')),
      2,
    )
    // Vingt-trois heures : un jour.
    assert.equal(
      joursDEssaiRestants(inscription, LE('2026-11-29T11:00:00Z')),
      1,
    )
    assert.equal(
      joursDEssaiRestants(inscription, LE('2026-12-20T00:00:00Z')),
      0,
    )
  })

  it('OUVRE TOUT, ASSISTANT COMPRIS', () => {
    /*
     * L'assistant gardait son plafond de trois questions par jour, parce que
     * chaque question est facturee au jeton chez le fournisseur.
     *
     * Le proprietaire a tranche le 12/12 : « toutes les features doivent
     * etre disponibles sans jamais demander de paiement ». Une regle qui
     * souffre une exception n'est plus une regle — elle devient une
     * discussion au support, un compte a la fois.
     *
     * ⚠ Ce que cela coute : soixante jours d'assistant sans plafond par
     * compte cree. A surveiller sur `AI_MONTHLY_BUDGET_USD`, qui est la
     * barriere restante.
     */
    assert.equal(ESSAI.quotas.direct.max, null)
    assert.equal(ESSAI.quotas.cours.max, null)
    // L'assistant, lui, revient à trois questions par jour (30/12).
    assert.equal(ESSAI.quotas.assistant.max, 3)
    assert.equal(ESSAI.quotas.assistant.periode, 'jour')
  })

  it('s’applique a un compte neuf, meme s’il a demande une formule payante', () => {
    // `pending_plan` est une intention, pas un paiement.
    const formule = formuleEffective({
      plan: 'FREE',
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-10-03T10:00:00Z'),
    })
    assert.equal(formule.nom, 'Essai')
  })

  it('laisse place au gratuit une fois fini', () => {
    const formule = formuleEffective({
      plan: 'FREE',
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-12-20T10:00:00Z'),
    })
    assert.equal(formule.nom, 'Gratuit')
    // Les séances se paient toujours : plus de plafond (29/12). Un cours
    // gratuit par mois ; les cours payés ne comptent pas.
    assert.equal(formule.quotas.direct.max, null)
    assert.equal(formule.quotas.cours.max, 1)
  })
})

describe('L’essai n’est pas le gratuit', () => {
  /*
   * --- Ce que ce bloc tient, et pourquoi il existe ----------------------
   *
   * `ESSAI.code` valait `'FREE'`, parce qu'aucun compte n'ecrit « ESSAI »
   * dans `profiles.plan` : l'essai se deduit de `created_at`. Mais `code`
   * n'est pas qu'une relecture de colonne, c'est ce que les portes
   * comparent — et **trois portes refusaient donc l'essai en croyant
   * refuser le gratuit** :
   *
   *   * `GET /videos/:itemId/url` fermait la lecture d'un cours video
   *     pendant les soixante jours ;
   *   * `POST /institution/promotions` repondait « La mise en avant fait
   *     partie de la formule Illimite », contre son propre commentaire ;
   *   * `relanceDue` se taisait pendant l'essai, le seul moment ou elle
   *     sert.
   *
   * Les deux predicats disent desormais la chose exacte, et ce bloc refuse
   * qu'on les reconfonde.
   */

  const LE = (iso: string) => new Date(iso)
  const inscription = LE('2026-10-01T08:00:00Z')

  it('porte son propre code', () => {
    assert.equal(ESSAI.code, 'ESSAI')
    assert.equal(FORMULES.FREE.code, 'FREE')
    assert.notEqual(ESSAI.code, FORMULES.FREE.code)
  })

  it('n’est jamais ce qu’une colonne `plan` contient', () => {
    // `formuleDe` relit la base, qui ne connait que les trois codes vendus.
    assert.equal(formuleDe('ESSAI').code, 'FREE')
    assert.equal(formuleDe('FREE').code, 'FREE')
    assert.equal(formuleDe('PRO').code, 'PRO')
  })

  it('se reconnait, et ne se confond pas avec un compte qui paie', () => {
    const pendant = formuleEffective({
      plan: 'FREE',
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-10-03T10:00:00Z'),
    })
    assert.equal(estLEssai(pendant), true)
    assert.equal(estPayante(pendant), false)

    const apres = formuleEffective({
      plan: 'FREE',
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-12-20T10:00:00Z'),
    })
    assert.equal(estLEssai(apres), false)
    assert.equal(estPayante(apres), false)

    assert.equal(estPayante(FORMULES.PRO), true)
    assert.equal(estPayante(FORMULES.MASTER), true)
    assert.equal(estLEssai(FORMULES.MASTER), false)
  })

  it('ouvre la lecture d’un cours video, que le gratuit ferme', () => {
    /*
     * `GET /videos/:itemId/url` juge sur le quota de cours de la formule
     * effective (19/12) : l'essai n'en a pas, le gratuit en a un par mois.
     * Si l'essai retombait au gratuit, un compte de deux jours ne lirait
     * qu'un seul des cours qu'il vient d'acheter.
     */
    const pendant = formuleEffective({
      plan: 'FREE',
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-10-03T10:00:00Z'),
    })
    assert.notEqual(pendant.code, 'FREE')

    const apres = formuleEffective({
      plan: 'FREE',
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-12-20T10:00:00Z'),
    })
    assert.equal(apres.code, 'FREE')
  })

  it('laisse la relance partir pendant l’essai, et pas apres un paiement', () => {
    const base = {
      renouvelleLe: null,
      creeLe: inscription,
      maintenant: LE('2026-11-26T10:00:00Z'),
      derniereVue: null,
    }
    // Dans les dix derniers jours de l'essai : elle part.
    assert.equal(relanceDue({ ...base, plan: 'FREE' }), true)
    // Le meme jour, pour un compte qui paie : jamais.
    assert.equal(
      relanceDue({
        ...base,
        plan: 'PRO',
        renouvelleLe: LE('2027-01-15T00:00:00Z'),
      }),
      false,
    )
  })
})

describe('La fin de l’acces a toujours une date', () => {
  /*
   * Le mur lisait `plan_renews_at`, nul pour qui n'a jamais paye : aucun
   * decompte, et « ton abonnement est arrive a son terme » dit a quelqu'un
   * qui n'en a jamais eu. C'etait le cas de tous les comptes au 61e jour.
   */
  const creeLe = new Date('2026-10-01T08:00:00Z')

  it('sans abonnement, c’est la fin de l’essai', () => {
    const fin = finDeLAcces({ renouvelleLe: null, creeLe })
    assert.equal(fin.essai, true)
    assert.equal(
      Math.round((fin.quand.getTime() - creeLe.getTime()) / 86_400_000),
      JOURS_ESSAI,
    )
  })

  it('avec un abonnement, c’est son echeance', () => {
    const echeance = new Date('2027-01-15T00:00:00Z')
    const fin = finDeLAcces({ renouvelleLe: echeance, creeLe })
    assert.equal(fin.essai, false)
    assert.equal(fin.quand.getTime(), echeance.getTime())
  })

  it('et elle n’abime pas la date qu’on lui passe', () => {
    const avant = creeLe.getTime()
    finDeLAcces({ renouvelleLe: undefined, creeLe })
    assert.equal(creeLe.getTime(), avant)
  })
})

describe('Les deux formules payantes', () => {
  it('portent les prix annonces', () => {
    assert.equal(FORMULES.PRO.prixGnf, 50000)
    assert.equal(FORMULES.MASTER.prixGnf, 200000)
  })

  it('Decouverte donne quatre cours et deux directs par mois', () => {
    assert.deepEqual(FORMULES.PRO.quotas.cours, { max: 4, periode: 'mois' })
    assert.deepEqual(FORMULES.PRO.quotas.direct, { max: 2, periode: 'mois' })
  })

  it('Illimite n’a aucune limite, et ouvre les deux extras', () => {
    assert.equal(FORMULES.MASTER.quotas.cours.max, null)
    assert.equal(FORMULES.MASTER.quotas.direct.max, null)
    assert.equal(FORMULES.MASTER.quotas.assistant.max, null)
    assert.equal(FORMULES.MASTER.questionsEnDirect, true)
    assert.equal(FORMULES.MASTER.exercicesCorriges, true)
  })

  it('aucune formule sous Illimite n’ouvre les extras', () => {
    for (const code of ['FREE', 'PRO'] as const) {
      assert.equal(FORMULES[code].questionsEnDirect, false, code)
      assert.equal(FORMULES[code].exercicesCorriges, false, code)
    }
  })

  it('expire a la fin du jour paye, pas a l’heure pres', () => {
    const commun = {
      creeLe: LE('2026-01-01T00:00:00Z'),
      plan: 'PRO',
      renouvelleLe: LE('2026-10-15T00:00:00Z'),
    }
    // Le jour meme de l'echeance compte encore.
    assert.equal(
      formuleEffective({ ...commun, maintenant: LE('2026-10-15T23:00:00Z') })
        .code,
      'PRO',
    )
    assert.equal(
      formuleEffective({ ...commun, maintenant: LE('2026-10-16T01:00:00Z') })
        .nom,
      'Gratuit',
    )
  })

  it('une formule payante sans echeance ne vaut rien', () => {
    // Sinon il suffirait d'ecrire `plan = 'MASTER'` pour tout ouvrir.
    const formule = formuleEffective({
      plan: 'MASTER',
      renouvelleLe: null,
      creeLe: LE('2026-01-01T00:00:00Z'),
      maintenant: LE('2026-10-15T00:00:00Z'),
    })
    assert.equal(formule.nom, 'Gratuit')
  })
})

describe('Le verdict', () => {
  it('laisse passer tant qu’il reste du quota', () => {
    const v = verdict(FORMULES.PRO, 'cours', 3)
    assert.equal(v.permis, true)
    assert.equal(v.restant, 1)
  })

  it('refuse au-dela, et dit pourquoi en chiffres', () => {
    const v = verdict(FORMULES.PRO, 'direct', 2)
    assert.equal(v.permis, false)
    assert.equal(v.restant, 0)
    assert.ok(v.message?.includes('2'))
    assert.ok(v.message?.includes('ce mois-ci'))
    assert.ok(v.message?.includes('Découverte'))
  })

  it('le compte gratuit réserve ses séances sans limite : elles se paient (29/12)', () => {
    const v = verdict(FORMULES.FREE, 'direct', 50)
    assert.equal(v.permis, true)
    assert.equal(v.restant, null)
  })

  it('SANS ABONNEMENT EN VENTE, LE REFUS NE RENVOIE PAS VERS UN ABONNEMENT (29/12)', () => {
    assert.equal(FORMULES_EN_VENTE.length, 0)
    const v = verdict(FORMULES.FREE, 'assistant', 3)
    assert.equal(v.permis, false)
    assert.doesNotMatch(v.message ?? '', /abonnement pour continuer/)
    assert.match(v.message ?? '', /Le compteur repart demain/)
  })

  it('ne refuse jamais sur une formule sans limite', () => {
    const v = verdict(FORMULES.MASTER, 'cours', 9999)
    assert.equal(v.permis, true)
    assert.equal(v.restant, null)
  })

  it('traite un compteur absurde comme zero', () => {
    // Un compteur negatif viendrait d'une soustraction ratee : il ne doit
    // pas offrir du quota en plus.
    const v = verdict(FORMULES.FREE, 'cours', -5)
    assert.equal(v.permis, true)
    assert.equal(v.restant, 1)
  })
})

describe('Les periodes', () => {
  const maintenant = LE('2026-10-18T14:30:00Z')

  it('le jour commence a minuit', () => {
    assert.equal(
      debutDePeriode('jour', maintenant)?.toISOString(),
      '2026-10-18T00:00:00.000Z',
    )
  })

  it('le mois commence le premier', () => {
    assert.equal(
      debutDePeriode('mois', maintenant)?.toISOString(),
      '2026-10-01T00:00:00.000Z',
    )
  })

  it('la quinzaine glisse, elle ne se cale pas sur le mois', () => {
    /*
     * Un decoupage fixe — « les quinze premiers jours » — donnerait deux
     * directs a qui s'inscrit le 14 (un le 14, un le 16) et un seul a qui
     * s'inscrit le 2. La fenetre glisse donc avec la date du jour.
     */
    assert.equal(
      debutDePeriode('quinzaine', maintenant)?.toISOString(),
      '2026-10-05T00:00:00.000Z',
    )
  })

  it('« jamais » n’a pas de debut', () => {
    assert.equal(debutDePeriode('jamais', maintenant), null)
  })
})

describe('Un code de formule inconnu', () => {
  it('retombe sur le gratuit, sans lever', () => {
    // Une valeur inattendue en base ne doit pas tout ouvrir, ni casser
    // l'ecran : elle doit fermer.
    assert.equal(formuleDe('PLATINE').code, 'FREE')
    assert.equal(formuleDe(null).code, 'FREE')
    assert.equal(formuleDe(undefined).code, 'FREE')
  })
})


describe('La relance des dix derniers jours', () => {
  const creeLe = new Date('2026-01-01T00:00:00.000Z')
  /** `JOURS_ESSAI` apres la creation, moins cinq jours : on est dedans. */
  const dansLaFenetre = new Date('2026-02-25T10:00:00.000Z')

  it('elle part une fois, puis plus de la journee', () => {
    /*
     * Un rappel qui revient a chaque ouverture se ferme sans se lire, et on
     * apprend le geste de le fermer avant meme de l'avoir vu.
     */
    const base = {
      plan: 'FREE',
      renouvelleLe: null,
      creeLe,
      maintenant: dansLaFenetre,
    }
    assert.equal(relanceDue({ ...base, derniereVue: null }), true)
    assert.equal(
      relanceDue({ ...base, derniereVue: jourDe(dansLaFenetre) }),
      false,
    )
    // Le lendemain, elle repart.
    assert.equal(relanceDue({ ...base, derniereVue: '2026-02-24' }), true)
  })

  it('PAS AVANT LES DIX DERNIERS JOURS', () => {
    /*
     * « Toutes les features disponibles sans jamais demander de paiement » :
     * pendant cinquante jours, on ne demande rien du tout.
     */
    assert.equal(
      relanceDue({
        plan: 'FREE',
        renouvelleLe: null,
        creeLe,
        maintenant: new Date('2026-01-15T10:00:00.000Z'),
        derniereVue: null,
      }),
      false,
    )
  })

  it('ET PLUS APRES LA FIN DE L’ESSAI', () => {
    /*
     * Il n'y a plus rien a prolonger, et l'ecran de blocage dit deja quoi
     * faire. Continuer serait repeter a quelqu'un qu'il est en retard.
     */
    assert.equal(
      relanceDue({
        plan: 'FREE',
        renouvelleLe: null,
        creeLe,
        maintenant: new Date('2026-04-01T10:00:00.000Z'),
        derniereVue: null,
      }),
      false,
    )
  })

  it('et jamais a quelqu’un qui paie', () => {
    // Demander de l'argent a qui vient d'en donner.
    assert.equal(
      relanceDue({
        plan: 'PRO',
        renouvelleLe: new Date('2027-01-01T00:00:00.000Z'),
        creeLe,
        maintenant: dansLaFenetre,
        derniereVue: null,
      }),
      false,
    )
  })
})

describe('Le Studio IA (28/12, 0124)', () => {
  it('LE PRIX ET LES PLAFONDS DU STUDIO SONT CEUX DU FICHIER PARTAGE', () => {
    const studio = (PARTAGE as unknown as { studio: Record<string, unknown> }).studio
    assert.equal(studio.code, STUDIO.code)
    assert.equal(studio.prixGnf, STUDIO.prixGnf)
    assert.equal(studio.jours, STUDIO.jours)
    assert.equal(studio.creationsDEssai, STUDIO.creationsDEssai)
    assert.equal(studio.creationsParMois, STUDIO.creationsParMois)
    assert.equal(studio.labosCompris, STUDIO.labosCompris)
    assert.equal(studio.prixLaboGnf, STUDIO.prixLaboGnf)
  })
})

describe('Les trois formules des établissements (29/12, 0126)', () => {
  it('LES PRIX ET LES LIMITES SONT CEUX DU FICHIER PARTAGE', () => {
    const partage = (PARTAGE as unknown as { ecole: { formules: Record<string, unknown>[] } }).ecole.formules
    assert.deepEqual(partage.map((f) => f.code), ['BASIC', 'PRO', 'ULTIME'])
    for (const f of partage) {
      const ici = FORMULES_ECOLE[f.code as 'BASIC' | 'PRO' | 'ULTIME'] as unknown as Record<string, unknown>
      for (const [cle, valeur] of Object.entries(f)) assert.deepEqual(ici[cle], valeur, `${f.code}.${cle}`)
    }
  })
  it('LE MINIMUM, PUIS LE PLAFOND D’ULTIME', () => {
    assert.equal(montantEcole(FORMULES_ECOLE.PRO, 10), 210_000)
    assert.equal(montantEcole(FORMULES_ECOLE.BASIC, 100), 400_000)
    assert.equal(montantEcole(FORMULES_ECOLE.ULTIME, 1000), 5_000_000)
    assert.equal(prixMoyenParEleve(FORMULES_ECOLE.ULTIME, 1000), 5000)
  })
})
