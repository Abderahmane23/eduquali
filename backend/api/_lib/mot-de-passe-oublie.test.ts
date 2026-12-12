import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { gabaritMotDePasseOublie } from './courriel.ts'

/**
 * Retrouver son mot de passe.
 *
 * --- Ce que ces épreuves gardent ---------------------------------------
 *
 * Pas le mécanisme — un mot de passe provisoire envoyé par courriel — mais
 * **ce que la route dit quand elle ne peut rien faire**.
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
     * Le mot de passe est changé *avant* l'envoi. Si l'envoi échoue et que
     * la route répond « envoyé », la personne ne peut plus entrer **du
     * tout** : son ancien mot de passe ne marche plus, et le nouveau n'est
     * arrivé nulle part.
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
     * aussi finement, puisque chaque appel réussi envoie un courriel et
     * change un mot de passe.
     */
    const sansProfil = route.slice(route.indexOf('const adresse'))
    assert.match(sansProfil, /!profil \|\| adresse === ''/)
  })
})

describe('on ne peut pas s’en servir pour nuire', () => {
  it('LE DÉBIT EST LIMITÉ, ET PLUS SERRÉ QUE LA VÉRIFICATION DE NUMÉRO', () => {
    /*
     * Chaque appel réussi **change le mot de passe de quelqu'un**. Répété,
     * il sert à empêcher une personne d'entrer et à inonder sa boîte.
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
  it('porte le mot de passe et rien d’autre à faire', () => {
    const { sujet, texte, html } = gabaritMotDePasseOublie({
      prenom: 'Fatoumata',
      motDePasse: 'Ab3-xY9z',
    })

    assert.match(sujet, /mot de passe/i)
    assert.ok(texte.includes('Ab3-xY9z'))
    assert.ok(html.includes('Ab3-xY9z'))
  })

  it('ET IL DIT QUOI FAIRE SI LA DEMANDE NE VIENT PAS DE VOUS', () => {
    /*
     * Un courriel inattendu portant un mot de passe ressemble à une
     * intrusion. Sans cette ligne, la réaction normale est de paniquer —
     * ou d'ignorer, et de ne plus pouvoir entrer, puisque l'ancien mot de
     * passe ne marche plus.
     *
     * Le texte le dit : votre ancien mot de passe ne fonctionne plus, mais
     * personne ne peut entrer sans celui-ci.
     */
    const { texte } = gabaritMotDePasseOublie({
      prenom: 'Fatoumata',
      motDePasse: 'Ab3-xY9z',
    })
    assert.match(texte, /n'as rien demande/)
    assert.match(texte, /ancien mot de\npasse ne fonctionne plus/)
  })

  it('et le prénom est échappé', () => {
    // Il vient de la base, donc d'un formulaire. Un `<script>` dans un
    // prénom partirait dans le courriel de quelqu'un d'autre.
    const { html } = gabaritMotDePasseOublie({
      prenom: '<script>alert(1)</script>',
      motDePasse: 'Ab3-xY9z',
    })
    assert.ok(!html.includes('<script>'))
  })
})
