import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * « Ce numéro a déjà un compte », dit à la première page.
 *
 * --- Pourquoi ces épreuves lisent le source -----------------------------
 *
 * Ce qu'elles gardent n'est pas ce que le code calcule, c'est **la façon dont
 * il appelle le réseau** : une attente avant l'envoi, une annulation, et le
 * sens d'un échec. Aucune de ces trois décisions ne se voit dans une valeur
 * de retour, et les trois produisent, quand elles manquent, des pannes qui
 * ressemblent à un formulaire cassé plutôt qu'à un bogue.
 */
const flow = readFileSync('src/onboarding/OnboardingFlow.tsx', 'utf-8')

/** Le corps de l'effet de vérification, commentaires retirés. */
const effet = (() => {
  const debut = flow.indexOf('useEffect(() => {\n    if (!champNumero')
  expect(debut, 'l’effet de vérification a disparu').toBeGreaterThan(0)

  /*
   * Jusqu'à la fin de l'effet, et non sur une largeur fixe.
   *
   * C'était `flow.slice(debut, debut + 1800)`. Le 29/10, ajouter un
   * commentaire dans l'effet a poussé `clearTimeout` **hors de la
   * fenêtre** : trois épreuves ont accusé du code parfaitement correct.
   *
   * Une fenêtre en nombre de caractères ne décrit rien — elle se règle sur
   * la taille qu'avait le code le jour où on l'a écrite, et tout
   * commentaire ajouté ensuite la fait mentir. On s'arrête donc sur la
   * ligne de dépendances, qui ferme l'effet.
   */
  const fin = flow.indexOf('}, [champNumero', debut)
  expect(fin, 'la fin de l’effet est introuvable').toBeGreaterThan(debut)

  const corps = flow.slice(debut, fin)

  // Sans ce nettoyage, trois de ces épreuves seraient vertes en lisant leur
  // propre justification : le commentaire au-dessus cite « 400 ms »,
  // « annulation » et « ne bloque pas ».
  return corps.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
})()

describe('la vérification ne sature pas le serveur', () => {
  it('LE CHAMP N’INTERROGE PAS À CHAQUE FRAPPE', () => {
    /*
     * **L'épreuve qui évite que le formulaire se refuse lui-même.**
     *
     * Taper neuf chiffres déclenche neuf rendus. Sans attente, c'est neuf
     * requêtes — et le serveur en accepte douze par minute. Au deuxième
     * numéro saisi, la personne reçoit un 429 sur son propre formulaire,
     * sans avoir rien fait de mal.
     */
    expect(effet).toMatch(/setTimeout/)
    expect(effet).toMatch(/clearTimeout/)
  })

  it('et un numéro incomplet n’est jamais envoyé', () => {
    // Huit chiffres sur neuf n'apprennent rien et consomment le quota. Le
    // serveur refuse aussi cette forme sans la compter ; les deux côtés
    // disent la même chose, ce qui est voulu.
    expect(effet).toMatch(/numeroComplet/)
  })

  it('une réponse en retard n’écrase pas la suivante', () => {
    /*
     * On corrige un chiffre, deux réponses reviennent dans le désordre, et
     * la première écrase la seconde : le refus porterait alors sur un numéro
     * qui n'est plus à l'écran. Le drapeau est lu **avant** chaque écriture
     * d'état, et posé par le nettoyage de l'effet.
     */
    expect(effet).toMatch(/abandonne = true/)
    expect(effet).toMatch(/if \(abandonne\) return/)
  })
})

describe('une panne ne bloque pas l’inscription', () => {
  it('UN ÉCHEC LAISSE PASSER, ET C’EST DÉLIBÉRÉ', () => {
    /*
     * Le sens du refus est inverse de celui du serveur, et les deux sont
     * justes.
     *
     * Côté serveur, un compteur en panne **ferme** la route : sans cela, le
     * limiteur serait une porte qu'il suffit de casser.
     *
     * Côté client, un appel perdu **laisse passer**. Ce qu'on perd est le
     * confort d'un refus précoce, pas la sûreté : `profiles.phone` est
     * unique, et l'inscription échouera à la fin comme elle le faisait
     * avant. Sur une connexion guinéenne, un formulaire qui se bloque sur un
     * appel perdu est pire qu'un refus tardif.
     */
    const rattrapage = effet.slice(effet.indexOf('catch'))
    expect(rattrapage, 'le `catch` a disparu').not.toBe('')
    expect(
      rattrapage,
      'un échec réseau ne doit pas poser un refus : il laisserait la '
        + 'personne devant un bouton gris sans raison visible',
    ).toMatch(/setRefusNumero\(null\)/)
  })

  it('et le site sans serveur ne vérifie rien', () => {
    // `serveurDisponible` est faux quand le site tourne sans l'API. Appeler
    // quand même donnerait un refus permanent sur une page d'inscription qui
    // fonctionne par ailleurs.
    expect(effet).toMatch(/serveurDisponible/)
  })
})

describe('le refus se voit, et il arrête le bouton', () => {
  it('le bouton « Continuer » est désactivé tant que le numéro est pris', () => {
    expect(flow).toMatch(/disabled=\{!ready \|\| envoi \|\| refusNumero != null\}/)
  })

  it('LE BOUTON NE S’ARRÊTE PAS SUR UN NUMÉRO LIBRE', () => {
    /*
     * **Le piège de ce contrôle.** `refusNumero` porte trois états, et deux
     * d'entre eux signifient « laisse passer » : `undefined` — pas encore
     * demandé — et `null` — demandé, et libre.
     *
     * Écrit `!refusNumero` l'épreuve passerait aussi ; écrit
     * `refusNumero !== undefined`, le bouton resterait gris sur un numéro
     * parfaitement libre, et rien à l'écran ne dirait pourquoi. C'est
     * `!= null` qui couvre les deux, et c'est ce que cette épreuve fige.
     */
    expect(flow).not.toMatch(/refusNumero !== undefined/)
    expect(flow).toMatch(/refusNumero != null/)
  })

  it('et le message invite à se connecter, pas à recommencer', () => {
    /*
     * Quelqu'un qui recommence une inscription a oublié qu'il avait un
     * compte. Lui dire « ce numéro est pris » sans dire quoi faire le laisse
     * devant un mur ; la bonne action est de se connecter, et ses cours et
     * ses paiements sont déjà là.
     */
    const message = flow.slice(
      flow.indexOf('Ce numéro a déjà un compte'),
      flow.indexOf('Ce numéro a déjà un compte') + 200,
    )
    expect(message).toMatch(/Connectez-vous/)
  })
})
