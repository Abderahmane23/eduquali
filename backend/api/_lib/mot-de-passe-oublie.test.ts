import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { gabaritCodeDeReinitialisation } from './courriel.ts'

/**
 * Retrouver son mot de passe.
 *
 * --- Ce que ces épreuves gardent ---------------------------------------
 *
 * Depuis le 12/12, deux choses : **que le mot de passe ne change pas sans
 * preuve**, et **ce que la route dit quand elle ne peut rien faire**.
 *
 * La route posait le nouveau mot de passe avant toute preuve de possession.
 * Le nouveau partait bien chez le titulaire — donc pas de prise de compte —
 * mais l'ancien cessait de fonctionner à la demande de n'importe qui, sur
 * n'importe quel numéro à neuf chiffres. Un verrouillage, pas une
 * récupération. Ce qui part maintenant est un code, et c'est sa présentation
 * qui autorise le changement.
 *
 * Un compte de ce produit est un numéro, et `profiles.email` est nullable :
 * « beaucoup de professeurs guinéens n'ont pas d'adresse courriel, et ceux
 * qui en ont une la consultent rarement » est écrit dans la route
 * d'invitation d'école, et c'était vrai avant d'être utile ici.
 *
 * Une route qui répondrait « courriel envoyé » dans tous les cas laisserait
 * donc la majorité des gens attendre un message qui n'arrivera jamais — en
 * croyant que c'est leur boîte qui est en faute.
 */
const route = (() => {
  const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  const debut = brut.indexOf("app.post('/auth/mot-de-passe/oublie'")
  assert.ok(debut > 0, 'la route a disparu')

  /*
   * Sans ses commentaires : celui qui précède la route explique les trois
   * états en toutes lettres, et un garde qui les y trouverait lirait sa
   * propre justification. Sixième fois dans ce dépôt.
   */
  return brut
    .slice(debut, brut.indexOf('\napp.', debut + 1))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('la route dit la vérité sur ce qu’elle a fait', () => {
  it('ELLE DISTINGUE « ENVOYÉ » DE « PAS D’ADRESSE »', () => {
    /*
     * **L'épreuve qui compte.** Ce sont deux états différents pour la
     * personne : dans l'un elle attend un courriel, dans l'autre elle
     * attendrait pour rien.
     *
     * Confondus, le support reçoit « je n'ai rien reçu » de gens dont le
     * compte n'a tout simplement pas d'adresse — et il n'a aucun moyen de
     * le savoir non plus.
     */
    assert.match(route, /etat: 'envoye'/)
    assert.match(route, /etat: 'aucun-courriel'/)
  })

  it('et elle distingue sa propre panne', () => {
    /*
     * `MAIL_FROM` absent, c'est **notre** panne. La confondre avec « ce
     * compte n'a pas d'adresse » ferait chercher la faute du mauvais côté,
     * et le serveur est aujourd'hui exactement dans cet état.
     */
    assert.match(route, /etat: 'non-configure'/)
    assert.match(route, /courrielConfigure\(\)/)
  })

  it('UN COURRIEL QUI NE PART PAS N’EST PAS UN SUCCÈS', () => {
    /*
     * **Le pire état possible, et il est facile à manquer.**
     *
     * Ce n'est plus « la personne ne peut plus entrer du tout » — le mot de
     * passe n'a pas bougé, elle entre toujours avec le sien. Mais une
     * demande dont le code n'est arrivé nulle part est une impasse, et une
     * impasse annoncée comme un succès envoie attendre un message qui
     * n'existe pas.
     *
     * Elle doit donc répondre un échec, et bruyamment.
     */
    const apres = route.slice(route.indexOf('envoyerCourriel'))
    assert.match(apres, /if \(!envoi\.parti\)/)
    assert.match(apres, /502/)
    assert.match(apres, /etat: 'envoi-echoue'/)
  })

  it('un numéro inconnu répond comme un compte sans adresse', () => {
    /*
     * La seule chose que cette route cache. Un message différent en ferait
     * un second annuaire — et celui-ci ne peut pas être limité en débit
     * aussi finement, puisque chaque appel réussi envoie un courriel.
     */
    const sansProfil = route.slice(route.indexOf('const adresse'))
    assert.match(sansProfil, /!profil \|\| adresse === ''/)
  })
})

describe('on ne peut pas s’en servir pour nuire', () => {
  it('LE DÉBIT EST LIMITÉ, ET PLUS SERRÉ QUE LA VÉRIFICATION DE NUMÉRO', () => {
    /*
     * Un appel réussi envoie un courriel. Répété, il inonde une boîte — et,
     * tant que la route posait un mot de passe, il empêchait quelqu'un
     * d'entrer.
     *
     * Trois par dix minutes, là où la vérification de numéro en autorise
     * douze par minute : les deux routes n'ont pas le même pouvoir de
     * nuisance.
     */
    assert.match(route, /compter_verification/)
    assert.match(route, /p_fenetre_secondes: 600/)
    assert.match(route, /429/)
    assert.match(route, /Retry-After/)
  })

  it('et son compteur est distinct de celui du formulaire d’inscription', () => {
    /*
     * Partagé, taper son numéro dans le champ d'inscription — qui interroge
     * à chaque frappe — épuiserait le quota de la récupération avant qu'on
     * en ait besoin.
     */
    assert.match(route, /`oubli:\$\{/)
  })

  it('et un compteur en panne ferme la route', () => {
    // Même sens que pour `/auth/numero-libre` : un limiteur qu'il suffit de
    // casser pour ouvrir n'est pas un limiteur.
    const panne = route.slice(route.indexOf('erreurCompteur'))
    assert.match(panne.slice(0, 400), /503/)
  })
})

describe('le courriel lui-même', () => {
  const courriel = () =>
    gabaritCodeDeReinitialisation({
      prenom: 'Fatoumata',
      code: '048271',
      minutes: 15,
    })

  it('porte le code, sa durée, et rien d’autre à faire', () => {
    const { sujet, texte, html } = courriel()

    assert.match(sujet, /mot de passe/i)
    assert.ok(texte.includes('048271'))
    assert.ok(html.includes('048271'))
    assert.match(texte, /15 minutes/)
  })

  it('IL DIT QUE LE MOT DE PASSE ACTUEL FONCTIONNE TOUJOURS', () => {
    /*
     * **C'est la phrase que l'ancien gabarit ne pouvait pas écrire.**
     *
     * Il annonçait un mot de passe déjà posé : « ton ancien mot de passe ne
     * fonctionne plus ». Un courriel inattendu qui dit cela ressemble à une
     * intrusion, et la réaction normale est de paniquer — ou d'ignorer, et
     * de ne plus pouvoir entrer.
     *
     * Celui-ci porte une clé, pas un fait. Il doit donc dire les deux
     * choses qui rendent le message ignorable sans risque : que rien n'a
     * changé, et que personne n'entre sans le code.
     */
    const { texte } = courriel()
    assert.match(texte, /n'avez rien demandé/)
    assert.match(texte, /mot de passe actuel/)
    assert.match(texte, /fonctionne toujours/)
  })

  it('et le prénom est échappé', () => {
    // Il vient de la base, donc d'un formulaire. Un `<script>` dans un
    // prénom partirait dans le courriel de quelqu'un d'autre.
    const { html } = gabaritCodeDeReinitialisation({
      prenom: '<script>alert(1)</script>',
      code: '048271',
      minutes: 15,
    })
    assert.ok(!html.includes('<script>'))
  })
})

/**
 * La preuve, et ce qui la tient.
 *
 * Six chiffres se devinent en un million d'appels : ce n'est pas la longueur
 * du code qui tient cette route, ce sont les bornes autour. Chacune manquante
 * la rend inutile, et aucune ne se voit a la lecture d'un ecran.
 */
describe('le mot de passe ne change pas sans preuve', () => {
  const brut = readFileSync(
    new URL('../[[...route]].ts', import.meta.url),
    'utf-8',
  )

  /** La route de la preuve, sans ses commentaires. */
  const reinit = (() => {
    const debut = brut.indexOf("app.post('/auth/mot-de-passe/reinitialiser'")
    assert.ok(debut > 0, 'la route de reinitialisation a disparu')
    return brut
      .slice(debut, brut.indexOf('\napp.', debut + 1))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
  })()

  it('LA DEMANDE NE POSE AUCUN MOT DE PASSE', () => {
    /*
     * **L'épreuve qui compte.** C'était la faille : `updateUserById` avec un
     * mot de passe, sur un numéro, sans authentification.
     */
    assert.doesNotMatch(route, /updateUserById/)
    assert.match(route, /reinitialisations/)
    assert.match(route, /code_hache/)
  })

  it('le code n’est pas stocké en clair', () => {
    // Une lecture de la table ne doit rendre aucun code utilisable.
    assert.match(route, /code_hache: await empreinteDe\(/)
    assert.doesNotMatch(route, /code_hache: code/)
  })

  it('ET LA PREUVE PORTE SES QUATRE BORNES', () => {
    // Quinze minutes : une demande vieille d'une heure ne vaut rien.
    assert.match(reinit, /expire_le/)
    // Cinq essais, comptés dans la ligne — le plafond de débit de la
    // demande ne compte pas les réponses.
    assert.match(reinit, /essais/)
    // Un seul usage, même dans la fenêtre.
    assert.match(reinit, /utilise_le/)
    // La dernière demande seule : sinon dix demandes ouvrent dix codes.
    assert.match(reinit, /order\('created_at', \{ ascending: false \}\)/)
  })

  it('l’essai se compte avant le refus', () => {
    /*
     * Sans cela, cinq essais deviennent une infinité : il suffirait de ne
     * jamais laisser la route finir pour que le compteur ne monte pas.
     */
    const echec = reinit.slice(reinit.indexOf('memeEmpreinte'))
    const majEssais = echec.indexOf('essais:')
    const retourRefus = echec.indexOf('return refus()')
    assert.ok(majEssais > 0, 'l’essai n’est jamais compté')
    assert.ok(majEssais < retourRefus, 'il est compté après le refus')
  })

  it('et la comparaison du code est à temps constant', () => {
    assert.match(reinit, /memeEmpreinte\(/)
    assert.doesNotMatch(reinit, /=== demande\.code_hache/)
  })

  it('UN CODE FAUX ET UN NUMÉRO INCONNU RÉPONDENT PAREIL', () => {
    /*
     * Même raison que la demande : sans cela, la route dirait quels numéros
     * ont un compte — et celle-ci n'envoie pas de courriel, donc elle
     * s'interroge beaucoup plus vite.
     */
    assert.match(reinit, /const refus = \(\)/)
    const refus = reinit.slice(reinit.indexOf('const refus = ()'))
    assert.match(refus.slice(0, 120), /Code incorrect ou expir/)
  })

  it('le débit est limité là aussi', () => {
    // Essayer des codes ne doit pas être moins cher que d'en demander.
    assert.match(reinit, /compter_verification/)
    assert.match(reinit, /429/)
  })

  it('et la demande est bornée par numéro visé, pas seulement par appelant', () => {
    /*
     * Le plafond d'origine comptait par empreinte d'appelant : il ralentit
     * un balayage, il ne protège aucune cible. Changer d'adresse suffisait à
     * recommencer sur la même personne.
     */
    assert.match(route, /`oubli-cible:\$\{national\}`/)
  })
})
