import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { numeroEnForme, numeroNational } from './numero'

/**
 * « 620 12 12 12 » à l'écran, neuf chiffres en base.
 *
 * --- Deux formes, et une seule qui se stocke ---------------------------
 *
 * Ce qu'on **voit** porte des espaces : c'est ainsi qu'un numéro guinéen
 * s'imprime et se dicte — trois chiffres, puis trois paires. Ce qu'on
 * **garde** n'en porte aucun : `profiles.phone` ne contient que les neuf
 * chiffres, et la migration 0054 l'impose par contrainte.
 *
 * Les confondre a produit sept formes différentes dans la colonne, donc deux
 * comptes possibles pour une même personne selon sa façon de taper.
 *
 * --- Pourquoi lire le fichier partagé ----------------------------------
 *
 * Le groupage vit dans `shared/identite/numeros.json`, que les deux clients
 * lisent. Recopier « 3, 2, 2, 2 » ici en ferait une seconde vérité : le jour
 * où le fichier change, cette épreuve validerait encore l'ancien découpage.
 */
const fixture = JSON.parse(
  readFileSync('../../shared/identite/numeros.json', 'utf-8'),
) as {
  affichage: {
    prefixe: string
    national: string
    espace: string
    groupes: number[]
  }
  meme_personne: { national: string; saisies: string[] }
}

const { affichage } = fixture

describe('la forme affichée', () => {
  it('EST CELLE QUE LE FICHIER PARTAGÉ DÉCLARE', () => {
    expect(numeroEnForme(affichage.national)).toBe(affichage.espace)
  })

  it('et le groupage suit les tailles déclarées', () => {
    /*
     * Lu depuis le fichier plutôt qu'écrit en dur : c'est la seule façon que
     * le site et l'APK ne divergent pas le jour où le découpage change.
     */
    const tailles = numeroEnForme(affichage.national)
      .split(' ')
      .map((m) => m.length)
    expect(tailles).toEqual(affichage.groupes)
  })

  it('se construit chiffre par chiffre sans jamais reculer', () => {
    /*
     * Le champ se remplit une touche à la fois. À chaque longueur, la forme
     * affichée doit contenir exactement les chiffres déjà tapés — ni plus,
     * ni moins.
     *
     * C'est ce contrôle qui attraperait une mise en forme qui mange un
     * chiffre au passage d'un groupe, et c'est exactement ce qui est arrivé
     * une fois : la première version groupait les chiffres **bruts**, donc
     * un numéro collé avec son indicatif affichait « 224 62 00 00 ».
     */
    for (let n = 1; n <= affichage.national.length; n++) {
      const partiel = affichage.national.slice(0, n)
      expect(numeroEnForme(partiel).replace(/\s/g, ''), partiel).toBe(partiel)
    }
  })

  it('et l’habillage ne change jamais le compte trouvé', () => {
    /*
     * La règle qui tient tout le reste : toutes les façons d'écrire le même
     * numéro désignent le même compte — y compris la forme **habillée**.
     *
     * Sans cela, la personne qui colle son numéro international et celle qui
     * le tape obtiennent deux comptes, et c'est précisément ce que le fichier
     * partagé existe pour empêcher.
     */
    for (const saisie of fixture.meme_personne.saisies) {
      expect(numeroNational(saisie), saisie).toBe(fixture.meme_personne.national)
      expect(
        numeroNational(numeroEnForme(saisie)),
        `habillé : ${saisie}`,
      ).toBe(fixture.meme_personne.national)
    }
  })
})

describe('les deux champs se ressemblent', () => {
  /** Les écrans qui demandent un numéro. */
  const CHAMPS = [
    'src/onboarding/OnboardingFlow.tsx',
    'src/screens/Auth.tsx',
  ]

  it('TOUS LES DEUX MONTRENT LE « +224 »', () => {
    /*
     * **Trouvé en regardant l'écran, pas en lisant le code.**
     *
     * Le parcours d'inscription affichait le préfixe depuis toujours ; la
     * page de connexion se contentait de l'écrire dans son indication —
     * « 9 chiffres, sans l'indicatif ».
     *
     * Deux écrans qui demandent la même chose de deux façons : celui qui ne
     * montre rien invite à coller un numéro complet, indicatif compris. Ce
     * n'est pas théorique — c'est une des sept formes retrouvées dans
     * `profiles.phone`, et la plus répandue.
     */
    for (const fichier of CHAMPS) {
      const source = readFileSync(fichier, 'utf-8')
      expect(source, `${fichier} : le préfixe ne se voit pas`).toContain(
        affichage.prefixe,
      )
      expect(source, `${fichier} : le préfixe n’est pas dans le champ`).toContain(
        'field__prefix',
      )
    }
  })

  it('et tous les deux habillent la saisie', () => {
    // Un seul des deux formaté, et la même personne voit son numéro
    // autrement selon la porte par laquelle elle entre.
    for (const fichier of CHAMPS) {
      expect(readFileSync(fichier, 'utf-8'), fichier).toContain(
        'numeroEnForme(',
      )
    }
  })
})

describe('la longueur du champ', () => {
  it('LAISSE ENTRER LE NEUVIÈME CHIFFRE', () => {
    /*
     * **Le défaut trouvé le 28/10.** Les deux champs étaient bornés à
     * `maxLength={11}`, sur un commentaire qui comptait « neuf chiffres et
     * deux espaces ». Le groupage 3+2+2+2 en porte **trois**.
     *
     * Le champ affiche la forme groupée, donc le navigateur compare
     * `maxLength` à la chaîne habillée : à onze, la saisie se bloquait sur
     * « 620 12 12 1 ». Le neuvième chiffre ne rentrait pas, et rien à
     * l'écran ne disait pourquoi — on appuie, il ne se passe rien.
     */
    expect(affichage.espace.length).toBe(12)

    for (const fichier of [
      'src/onboarding/OnboardingFlow.tsx',
      'src/screens/Auth.tsx',
    ]) {
      const source = readFileSync(fichier, 'utf-8')
      expect(source, `${fichier} : un champ de numéro trop court`).toContain(
        'maxLength={12}',
      )
      expect(source, `${fichier} : la borne à onze est revenue`).not.toContain(
        'maxLength={11}',
      )
    }
  })
})
