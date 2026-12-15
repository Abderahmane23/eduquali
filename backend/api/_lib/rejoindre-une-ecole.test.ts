import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Un professeur deja inscrit rejoint une ecole.
 *
 * --- Pourquoi ces trois routes existent --------------------------------
 *
 * Decision du 29/10 : l'ecole cree un compte neuf, ou elle ne fait rien.
 * Elle ne s'approprie plus un compte existant.
 *
 * Le cul-de-sac etait prevu et il est reel : un professeur deja inscrit
 * devenait hors d'atteinte pour toute ecole, puisqu'elle ne peut ni
 * l'attacher ni creer un doublon (`profiles_phone_unique`, 0054). Il
 * fallait donc un **accord** : l'ecole propose, le professeur decide.
 */

const route = (() => {
  const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  const debut = brut.indexOf("app.post('/institution/teachers/inviter'")
  assert.ok(debut > 0, 'la route d’invitation a disparu')

  /*
   * Sans ses commentaires. Celui qui precede la route explique en toutes
   * lettres que la reponse est uniforme « dans les trois cas » — un garde
   * qui chercherait cette uniformite dans la prose la trouverait toujours.
   *
   * Neuvieme fois dans ce depot.
   */
  return brut
    .slice(debut, brut.indexOf("app.get('/teacher/invitations'", debut))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

const migration = readFileSync(
  new URL('../../supabase/migrations/0057_rejoindre_une_ecole.sql', import.meta.url),
  'utf-8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*--.*$/gm, '')

describe('inviter n’apprend rien a l’ecole', () => {
  it('LA REPONSE EST LA MEME DANS LES TROIS CAS', () => {
    /*
     * **L'epreuve qui compte.** Compte professeur, compte d'un autre role,
     * numero inconnu : une seule reponse.
     *
     * Sans cette uniformite, inviter devient le moyen d'interroger
     * l'annuaire qu'on vient de fermer — une ecole tape des numeros et lit
     * la reponse. Et elle en tape des dizaines par import, donc l'oracle
     * serait exploitable sans rien faire d'anormal.
     *
     * On compte les sorties : il n'y a qu'une seule forme de reponse
     * reussie, construite une fois et rendue telle quelle.
     */
    const sorties = route.match(/return c\.json\(/g) ?? []
    const reponses = route.match(/return reponse/g) ?? []

    assert.ok(
      reponses.length >= 3,
      'les chemins ne rendent plus la meme reponse preparee',
    )

    /*
     * Les seuls `c.json` directs admis sont les refus d'entree — pas
     * connecte, pas une ecole, demande illisible, numero mal forme — et la
     * reponse preparee elle-meme. Aucun ne doit dependre de ce qu'on a
     * trouve en base.
     */
    const apres = route.slice(route.indexOf("from('profiles')"))
    assert.ok(
      !apres.includes('c.json('),
      'une reponse est construite APRES la lecture de `profiles` : elle '
        + 'depend donc de ce qui a ete trouve, et le numero devient un '
        + 'oracle',
    )
    assert.ok(sorties.length > 0)
  })

  it('et elle n’affirme pas que le professeur existe', () => {
    /*
     * « Invitation envoyee » affirmerait qu'il y a un destinataire. La
     * formule conditionnelle dit la verite dans les trois cas.
     */
    assert.match(route, /Si ce numéro correspond à un professeur/)
    assert.ok(
      !/invitation envoyée/i.test(route),
      'la reponse affirme un envoi, donc l’existence du compte',
    )
  })

  it('un professeur deja parti n’est pas reinvite en silence', () => {
    /*
     * `ENDED` est une decision — un depart, ou un refus. La reinvitation
     * doit etre possible (on se reparle), mais elle repasse par `INVITED` :
     * elle ne replace jamais quelqu'un dans l'ecole sans son accord.
     */
    assert.match(route, /lien\.status !== 'ENDED'/)
    assert.match(route, /status: 'INVITED'/)
  })
})

describe('le professeur decide, et lui seul', () => {
  const reponse = (() => {
    const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const debut = brut.indexOf("app.post('/teacher/invitations/:id'")
    assert.ok(debut > 0, 'la route de reponse a disparu')
    return brut
      .slice(debut, brut.indexOf('\napp.', debut + 1))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
  })()

  it('IL NE PEUT REPONDRE QUE POUR LUI-MEME', () => {
    /*
     * Le filtre est dans la **mise a jour**, pas dans une lecture
     * prealable. Lire puis ecrire laisserait passer deux appels simultanes,
     * et surtout obligerait a se souvenir du controle a chaque
     * modification du code.
     *
     * Ecrit ainsi, une invitation qui n'est pas la sienne ne correspond
     * simplement a aucune ligne — et la route rend 404.
     */
    assert.match(reponse, /\.eq\('teacher_id', teacherId\)/)
    assert.match(reponse, /\.eq\('status', 'INVITED'\)/)
    assert.match(reponse, /404/)
  })

  it('et une invitation deja traitee ne se rejoue pas', () => {
    // `status = 'INVITED'` dans le filtre : accepter deux fois ne fait rien
    // la seconde, et refuser apres avoir accepte non plus.
    assert.match(reponse, /\.eq\('status', 'INVITED'\)/)
  })

  it('le refus garde une trace, il n’efface pas', () => {
    /*
     * Supprimer la ligne laisserait l'ecole reinviter en boucle sans jamais
     * savoir qu'elle insiste — et le professeur recevrait la meme
     * proposition chaque semaine.
     */
    assert.match(reponse, /'ENDED'/)
    assert.ok(
      !/\.delete\(\)/.test(reponse),
      'le refus efface la ligne : l’ecole reinvitera sans le savoir',
    )
  })
})

describe('la base tient les memes regles que les routes', () => {
  it('L’ECOLE NE PEUT PAS ACCEPTER A LA PLACE DU PROFESSEUR', () => {
    /*
     * **La regle qui ferme l'appropriation pour de bon.**
     *
     * Les routes passent par la cle de service, donc RLS ne les arrete pas.
     * Mais un client d'ecole parle aussi a PostgREST en direct avec la cle
     * publique : sans cette politique, il ecrirait `status = 'ACTIVE'` sur
     * sa propre ligne `INVITED` et s'attribuerait le professeur — en
     * contournant exactement ce que la route refuse.
     */
    const gestion = migration.slice(migration.indexOf('institution_teachers_gestion'))
    assert.match(gestion, /with check \(/)
    assert.match(gestion, /status in \('INVITED', 'ENDED'\)/)
    assert.ok(
      !/with check[\s\S]{0,200}'ACTIVE'/.test(gestion),
      'l’ecole peut ecrire ACTIVE : elle s’attribue le professeur sans son '
        + 'accord',
    )
  })

  it('et le professeur ne peut pas se reactiver apres un depart', () => {
    /*
     * Sa politique ne vaut que depuis `INVITED`. Sans cette restriction, il
     * reviendrait dans un etablissement qui l'a congedie en repassant sa
     * ligne `ENDED` a `ACTIVE`.
     */
    const reponsePolitique = migration.slice(
      migration.indexOf('institution_teachers_reponse'),
      migration.indexOf('institution_teachers_gestion'),
    )
    assert.match(reponsePolitique, /using \(\s*status = 'INVITED'/)
  })

  it('et deux invitations en attente ne coexistent pas', () => {
    assert.match(
      migration,
      /create unique index if not exists institution_teachers_invite_idx/,
    )
    assert.match(migration, /where status = 'INVITED'/)
  })
})

/**
 * La promesse faite au directeur, et le code qui doit la tenir.
 *
 * --- Ce qui etait faux jusqu'au 30/10 ---------------------------------
 *
 * L'ecran de l'ecole dit, en toutes lettres : « Il verra votre invitation
 * dans son application et decide lui-meme. »
 *
 * `GET /teacher/invitations` existait. **Aucun client ne l'appelait.**
 * L'invitation partait, la ligne passait en `INVITED`, et le professeur ne
 * voyait rien — jamais. Le directeur, lui, voyait son invitation envoyee : il
 * aurait attendu une reponse impossible, et conclu que le professeur
 * l'ignore.
 *
 * Rien ne levait. Une phrase a l'ecran, et rien derriere.
 *
 * Ces epreuves gardent les deux bouts du fil : la phrase, et l'ecran qui la
 * rend vraie. Separement, chacun passerait pour correct.
 */
describe('le professeur voit vraiment ce qu’on lui envoie', () => {
  const ecranEcole = readFileSync(
    new URL('../../../frontend/web/src/screens/Configuration.tsx', import.meta.url),
    'utf-8',
  )

  const mobile = (chemin: string) =>
    readFileSync(
      new URL(`../../../frontend/mobile/lib/${chemin}`, import.meta.url),
      'utf-8',
    )

  it('L’ECRAN DE L’ECOLE PROMET QUE LE PROFESSEUR VERRA', () => {
    // Si cette phrase disparaissait, les epreuves suivantes garderaient un
    // ecran que plus rien n'exige — et on ne saurait plus pourquoi il existe.
    /*
     * Les espaces sont souples : la phrase est enveloppee par le formateur
     * au milieu du JSX, et « verra votre
 invitation » n'est pas
     * « verra votre invitation ». Un garde qui l'ignore accuse une phrase
     * presente, et c'est ce qu'il a fait au premier essai.
     */
    assert.match(
      ecranEcole.replace(/\s+/g, ' '),
      // « votre » jusqu'au 30/10, « ton » ensuite, « votre » de nouveau le
      // 14/12 : le produit vouvoie. Ce garde-fou vit dans la suite du
      // serveur et lit un fichier du site — chaque passe de ton l'a manque.
      /verra votre invitation dans son application/,
    )
  })

  it('ET UN ECRAN MOBILE LA REND VRAIE', () => {
    /*
     * Les trois morceaux du fil : l'appel, la section, et sa place dans le
     * tableau de bord. Il suffit que l'un manque pour que la phrase
     * redevienne fausse, et aucun des trois ne leve en manquant.
     */
    /*
     * Le chemin ENTIER, guillemets compris.
     *
     * `/teacher\/invitations/` sans ancre passait au vert sur
     * `/teacher/invitations-v2` : un prefixe n'est pas un chemin, et une
     * route renommee serait restee invisible.
     */
    const api = mobile('data/remote/classe_api.dart')
    assert.match(api, /'\/teacher\/invitations'/)
    // La reponse part du meme chemin : l'eleve a le sien depuis le 16/12, et
    // les deux s'ecrivent une seule fois.
    assert.match(api, /'\/eleve\/invitations'/)
    assert.match(api, /'\$\{_cheminInvitations\(eleve\)\}\/\$invitationId'/)
    assert.match(
      mobile('presentation/screens/teacher/invitations_section.dart'),
      /invitationsRecuesProvider/,
    )
    assert.match(
      mobile('presentation/screens/dashboards/teacher_dashboard.dart'),
      /InvitationsSection\(\)/,
    )
    assert.match(
      mobile('presentation/screens/dashboards/student_dashboard.dart'),
      /InvitationsSection\(eleve: true\)/,
    )
  })

  it('et le professeur peut refuser aussi facilement qu’accepter', () => {
    /*
     * Le fond de la chose : une ecole ne s'approprie pas quelqu'un en tapant
     * son numero.
     *
     * Les deux boutons ont donc le meme poids. « Refuser » en petit gris
     * serait une facon de dire que ce n'est pas une vraie reponse.
     */
    const section = mobile(
      'presentation/screens/teacher/invitations_section.dart',
    )
    assert.match(section, /accepte: true/)
    assert.match(section, /accepte: false/)

    /*
     * Les DEUX boutons sont etires, et c'est ce qu'il faut verifier.
     *
     * Chercher `Expanded(` tout court passait au vert quand seul
     * « Accepter » l'etait — l'autre `Expanded` de la carte, celui du nom de
     * l'ecole, suffisait a satisfaire le motif. « Refuser » pouvait donc
     * redevenir un petit lien discret sans que rien ne le dise.
     */
    assert.match(section, /Expanded\(\s*child: FilledButton\(/)
    assert.match(section, /Expanded\(\s*child: OutlinedButton\(/)
  })

  it('et ce qu’il engage est dit avant qu’il touche le bouton', () => {
    /*
     * Rejoindre une ecole donne acces aux groupes de ses classes — donc a
     * des discussions avec des mineurs. Ce n'est pas un detail administratif,
     * et quelqu'un doit pouvoir refuser en sachant ce qu'il refuse.
     */
    assert.match(
      mobile('presentation/screens/teacher/invitations_section.dart'),
      /vous rejoignez cet établissement/,
    )
  })
})
