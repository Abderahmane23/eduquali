import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  GARDES,
  MATRICE,
  OUVERTES_AVEC_CLE_DE_SERVICE,
  ROLES,
  ROUTES_OUVERTES,
} from './droits.ts'

/**
 * La matrice des droits, comparee au code.
 *
 * --- Ce que ce fichier protege -------------------------------------------
 *
 * Une route qui perd sa garde devient publique **en silence**. Elle repond,
 * elle rend des donnees justes, et rien ne signale que n'importe qui les
 * lit. C'est le genre de regression qu'on decouvre par un signalement, des
 * mois plus tard.
 *
 * Les droits etaient repartis sur 163 routes : 41 appels a `teacherIdOf`,
 * 14 a `institutionIdOf`, une lecture de `students` ici, un `X-Service-Key`
 * la. Chaque route avait raison separement ; aucune ne pouvait etre lue a
 * cote des autres.
 */
const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')

/** Les routes, dans l'ordre du fichier, avec leur corps. */
const routes = (() => {
  const trouvees = [
    ...brut.matchAll(/app\.(get|post|patch|delete)\('([^']+)'/g),
  ].map((m) => ({
    pos: m.index,
    nom: `${m[1].toUpperCase()} ${m[2]}`,
  }))

  return trouvees.map((r, i) => ({
    nom: r.nom,
    corps: brut.slice(r.pos, trouvees[i + 1]?.pos ?? brut.length),
  }))
})()

describe('les routes ouvertes sont celles qu’on a declarees', () => {
  it('LA LISTE EST EXACTE, DANS LES DEUX SENS', () => {
    /*
     * Dans les deux sens, et c'est le point.
     *
     * Une route ouverte non declaree est une garde oubliee. Une route
     * declaree qui ne l'est plus est un commentaire qui ment — et un
     * commentaire qui ment sur l'autorisation est pire que pas de
     * commentaire, parce qu'on s'y fie pour ne pas relire.
     */
    /*
     * Lire la session ne suffit pas (revue de sécurité, 29/12) : une route qui
     * lit `userId` sans jamais refuser (401 ou 403) est ouverte à tous, et elle
     * doit être déclarée comme telle.
     */
    const refuse = (corps: string) => /,\s*40[13],?\s*\)/.test(corps)
    const ouvertes = routes
      .filter(
        (r) =>
          !(r.corps.includes(GARDES.session) && refuse(r.corps))
          && !r.corps.includes(GARDES.rls)
          && !r.corps.includes(GARDES.service),
      )
      .map((r) => r.nom)

    const apparues = ouvertes.filter((n) => !ROUTES_OUVERTES.includes(n))
    assert.deepEqual(
      apparues,
      [],
      'une route est ouverte sans etre declaree dans droits.ts : '
        + 'garde oubliee, ou decision que personne n’a prise a voix haute',
    )

    const disparues = ROUTES_OUVERTES.filter((n) => !ouvertes.includes(n))
    assert.deepEqual(
      disparues,
      [],
      'droits.ts declare ouverte une route qui ne l’est plus : '
        + 'retirez-la de la liste',
    )
  })

  it('celles qui lisent la cle de service sont declarees, elles aussi', () => {
    /*
     * La combinaison a l’air fautive : pas de session, et RLS contourne.
     * La premiere version de ce controle disait « jamais » — et elle a
     * trouve quatre routes, toutes legitimes : verifier qu’un numero est
     * libre, reinitialiser un mot de passe, signer une bande-annonce,
     * servir l’annuaire public.
     *
     * Il n’y a donc rien a interdire ici, seulement quelque chose a
     * **declarer**. Exact dans les deux sens : une cinquieme route qui
     * lirait la cle de service sans session tombe, et c’est le moment ou
     * quelqu’un doit dire pourquoi.
     *
     * Les deux webhooks sont ecartes : ils ecrivent sous la cle parce
     * qu’un fournisseur n’a pas de compte, et leur garde est la signature
     * du corps — verifiee par le controle suivant.
     */
    const avecCle = routes
      .filter(
        (r) =>
          ROUTES_OUVERTES.includes(r.nom)
          && !r.nom.includes('/webhook')
          && /asService\(\)/.test(r.corps),
      )
      .map((r) => r.nom)

    assert.deepEqual(
      avecCle.filter((n) => !OUVERTES_AVEC_CLE_DE_SERVICE.includes(n)),
      [],
      'une route ouverte lit la cle de service sans etre declaree dans '
        + 'OUVERTES_AVEC_CLE_DE_SERVICE : dites pourquoi, ou gardez-la',
    )
    assert.deepEqual(
      OUVERTES_AVEC_CLE_DE_SERVICE.filter((n) => !avecCle.includes(n)),
      [],
      'une route declaree ne lit plus la cle de service : retirez-la',
    )
  })

  it('les deux webhooks verifient une signature', () => {
    /*
     * C'est ce qui les garde, puisqu'ils n'ont pas de session. Sans
     * signature, n'importe qui declare un paiement recu.
     */
    for (const nom of ROUTES_OUVERTES.filter((n) => n.includes('/webhook'))) {
      const route = routes.find((r) => r.nom === nom)
      assert.ok(route, `${nom} a disparu`)
      assert.match(
        route.corps,
        /signature|Signature|hmac|Hmac|HMAC/,
        `${nom} ne verifie plus de signature : il est ouvert pour de bon`,
      )
    }
  })
})

describe('les routes du cron restent au cron', () => {
  it('ELLES NE SONT JAMAIS ATTEIGNABLES PAR UN COMPTE', () => {
    /*
     * Elles facturent les ecoles, cloturent les concours et engendrent les
     * seances. Une route qui accepterait *soit* la cle de service *soit* une
     * session serait declenchable par un compte — et facturer les ecoles
     * deux fois dans le mois est le genre d'erreur qui se paie en
     * remboursements.
     */
    const cron = routes.filter((r) => r.corps.includes(GARDES.service))
    assert.ok(cron.length >= 3, 'les routes du cron ont disparu')

    for (const r of cron) {
      assert.ok(
        !r.corps.includes(GARDES.session),
        `${r.nom} accepte aussi une session : un compte peut la declencher`,
      )
    }
  })

  it('et la cle est comparee, pas seulement presente', () => {
    // `if (!cle)` seul laisserait passer n'importe quelle valeur.
    for (const r of routes.filter((x) => x.corps.includes(GARDES.service))) {
      assert.match(
        r.corps,
        /cle !== process\.env\.SUPABASE_SERVICE_ROLE_KEY/,
        `${r.nom} ne compare pas la cle a celle du serveur`,
      )
    }
  })
})

describe('la matrice et les roles', () => {
  it('les quatre roles sont les memes dans les trois clients', () => {
    /*
     * `parent` est parti le 30/10. Un cinquieme role qui reviendrait dans un
     * seul des trois donnerait un compte que le serveur ne sait pas placer.
     */
    const dart = readFileSync(
      new URL(
        '../../../frontend/mobile/lib/core/constants/app_enums.dart',
        import.meta.url,
      ),
      'utf-8',
    )
    const types = readFileSync(
      new URL('../../../frontend/web/src/api/types.ts', import.meta.url),
      'utf-8',
    )

    for (const role of ROLES) {
      assert.match(dart, new RegExp(`'${role}'`), `${role} manque au telephone`)
      assert.match(types, new RegExp(`'${role}'`), `${role} manque au site`)
    }

    // Et l'inverse : un role de plus cote telephone.
    //
    // Borne au bloc `UserRole` : `app_enums.dart` porte aussi les etats
    // reseau (`NO_NETWORK`, `INTERNET_REACHABLE`…), ecrits de la meme
    // facon. La premiere version de ce controle les a pris pour des roles.
    const debut = dart.indexOf('enum UserRole {')
    assert.ok(debut > 0, "l'enumeration UserRole a disparu")
    const bloc = dart.slice(debut, dart.indexOf('\n}', debut))

    const cotesDart = [
      ...bloc.matchAll(/^\s{2}\w+\('([A-Z_]+)', /gm),
    ].map((m) => m[1])
    assert.deepEqual(
      cotesDart.filter((r) => !(ROLES as readonly string[]).includes(r)),
      [],
      'le telephone connait un role que droits.ts ignore',
    )
  })

  it('chaque role a des droits ecrits', () => {
    // Un role sans ligne est un role dont personne ne sait ce qu'il peut
    // faire — et c'est exactement l'etat qu'on quitte.
    for (const role of ROLES) {
      assert.ok(
        MATRICE[role].length > 0,
        `${role} n’a aucun droit ecrit dans la matrice`,
      )
    }
  })

  it('et le professeur garde ses cours quand son abonnement expire', () => {
    /*
     * La matrice le dit, et la route de lecture le fait. Les deux doivent
     * s'accorder : un professeur qui perd l'acces a son propre travail parce
     * qu'il n'a pas renouvele est un professeur qui part.
     */
    assert.ok(
      MATRICE.TEACHER.some((d) => d.includes('abonnement expir')),
      'la matrice ne dit plus que le professeur relit ses cours',
    )
    const lecture = routes.find((r) => r.nom === 'GET /videos/:itemId/url')
    assert.ok(lecture, 'la route de lecture a disparu')
    assert.match(lecture.corps, /!estProfesseur/)
  })
})
