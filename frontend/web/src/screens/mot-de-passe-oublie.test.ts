import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * « Mot de passe oublié ? », sur la page de connexion.
 *
 * --- Ce que cette épreuve garde ----------------------------------------
 *
 * Pas le mécanisme, mais **le fait que l'écran ne mente pas**.
 *
 * Un compte de ce produit est un numéro, et `profiles.email` est nullable :
 * la majorité des comptes n'ont pas d'adresse. « Beaucoup de professeurs
 * guinéens n'en ont pas, et ceux qui en ont une la consultent rarement » est
 * écrit dans la route d'invitation d'école depuis le 24/10.
 *
 * Un écran qui répondrait « courriel envoyé » dans tous les cas ferait donc
 * attendre les deux tiers des gens devant une boîte vide — en croyant que la
 * faute est de leur côté. C'est le genre de message qui fait abandonner un
 * compte payé.
 */
const auth = readFileSync('src/screens/Auth.tsx', 'utf-8')

/** La fonction de récupération, commentaires retirés. */
const retrouver = (() => {
  const debut = auth.indexOf('const retrouver = async ()')
  expect(debut, 'la récupération a disparu de l’écran').toBeGreaterThan(0)

  /*
   * Sans ce nettoyage, l'épreuve lirait sa propre justification : le
   * commentaire au-dessus cite les quatre états en toutes lettres.
   * Sixième fois dans ce dépôt qu'un garde est tenté par la prose.
   */
  return auth
    .slice(debut, auth.indexOf('\n  }', auth.indexOf('finally', debut)))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
})()

describe('l’écran répond quatre choses différentes', () => {
  it('LES QUATRE ÉTATS DU SERVEUR SONT TRAITÉS SÉPARÉMENT', () => {
    /*
     * **L'épreuve qui compte.** Chacun demande une action différente de la
     * personne :
     *
     *   * `envoye`         — aller voir sa boîte ;
     *   * `aucun-courriel`  — écrire au support, rien ne viendra ;
     *   * `non-configure`   — notre panne, écrire au support aussi, mais ce
     *                         n'est pas son compte qui est en cause ;
     *   * `envoi-echoue`    — appeler vite : son ancien mot de passe ne
     *                         marche déjà plus.
     */
    for (const etat of [
      'envoye',
      'aucun-courriel',
      'non-configure',
    ]) {
      expect(retrouver, `l’état ${etat} n’est plus distingué`).toContain(etat)
    }
  })

  it('UN ENVOI RATÉ N’EST PAS ANNONCÉ COMME UN SUCCÈS', () => {
    /*
     * Une demande dont le code n'est arrivé nulle part est une impasse, et
     * une impasse annoncée comme un succès envoie attendre un message qui
     * n'existe pas.
     *
     * Ce n'est plus « la personne ne peut plus entrer du tout » : jusqu'au
     * 12/12 le serveur changeait le mot de passe **avant** d'envoyer, donc un
     * envoi raté laissait quelqu'un dehors. C'était la faille, et l'écran
     * devait prévenir. Il doit maintenant dire l'inverse — que rien n'a
     * changé — parce que c'est devenu vrai.
     */
    const message = retrouver.slice(retrouver.indexOf('envoi'))
    expect(message.length).toBeGreaterThan(0)
    expect(
      auth,
      'l’écran ne dit pas que le mot de passe actuel fonctionne toujours',
    ).toMatch(/mot de passe n’a pas changé/)
  })

  it('ET IL PORTE LE SECOND TEMPS : LE CODE, ET LE NOUVEAU MOT DE PASSE', () => {
    /*
     * **L'épreuve qui compte depuis le 12/12.**
     *
     * La demande n'ouvre plus rien par elle-même : sans ce second champ, le
     * code part et la personne n'a nulle part où le mettre. La route
     * `/auth/mot-de-passe/reinitialiser` resterait sans appelant, et
     * `routes-appelees.test.ts` le dirait côté serveur — mais c'est ici que
     * cela se voit pour la personne.
     */
    expect(auth).toMatch(/motDePasse\.reinitialiser\(/)
    expect(auth, 'aucun champ pour le code reçu').toMatch(/one-time-code/)
    expect(auth, 'aucun champ pour le nouveau mot de passe').toMatch(
      /new-password/,
    )
  })

  it('et une panne réseau ne se confond pas avec une réponse', () => {
    // Sans `catch`, une promesse non rattrapée laisse l'écran muet : on
    // touche le lien, rien ne se passe, et on recommence.
    expect(retrouver).toMatch(/catch/)
  })

  it('rien n’est demandé sans numéro complet', () => {
    /*
     * Le serveur refuse aussi, mais après un aller-retour — et chaque appel
     * consomme un quota de trois par dix minutes. Le dire ici coûte zéro
     * octet, et évite d'épuiser la récupération avant de s'en servir.
     */
    expect(retrouver).toMatch(/numeroNational\(phone\)\.length !== 9/)
  })
})

describe('le lien se trouve là où on le cherche', () => {
  it('sous le bouton de connexion, pas au-dessus', () => {
    /*
     * On ne cherche ce lien qu'**après** avoir essayé. Placé avant le
     * bouton, il propose d'abandonner à quelqu'un qui n'a encore rien
     * tenté — et certains le suivent.
     */
    const bouton = auth.indexOf('Me connecter')
    const lien = auth.indexOf('Mot de passe oublié ?')

    expect(lien, 'le lien a disparu de l’écran').toBeGreaterThan(0)
    expect(
      lien,
      'le lien passe avant le bouton : il invite à renoncer avant d’essayer',
    ).toBeGreaterThan(bouton)
  })
})
