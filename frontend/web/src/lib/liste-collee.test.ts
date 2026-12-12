import { describe, expect, it } from 'vitest'

import { lireListeCollee } from './liste-collee'

/**
 * Lire une liste d'élèves collée par une école.
 *
 * --- Pourquoi ce bout mérite des épreuves ------------------------------
 *
 * C'est le seul endroit de la page de configuration qui **interprète**. Tout
 * le reste affiche ou transmet ; ici on devine ce qu'une école a voulu dire.
 *
 * Et une erreur d'interprétation ne lève rien : elle met un numéro dans le
 * nom, ou coupe un nom en deux. Le directeur voit « 28 élèves ajoutés » et
 * découvre trois mois plus tard que l'un d'eux s'appelle « Mamadou 620 ».
 */
describe('la liste collée se lit comme elle arrive', () => {
  it('LES CINQ SÉPARATEURS RÉELS SONT ACCEPTÉS', () => {
    /*
     * Vus dans des listes réelles : la virgule, le point-virgule, la
     * tabulation (un collage depuis Excel), le tiret, et rien du tout.
     *
     * Imposer un format obligerait à retaper la liste — et un directeur qui
     * retape saisit les élèves un par un, ce que cette page existe pour
     * éviter.
     */
    const cas = [
      'Mamadou Barry, 620121212',
      'Mamadou Barry; 620121212',
      'Mamadou Barry\t620121212',
      'Mamadou Barry - 620121212',
      'Mamadou Barry 620121212',
    ]

    for (const ligne of cas) {
      const [lu] = lireListeCollee(ligne)
      expect(lu.nom, ligne).toBe('Mamadou Barry')
      expect(lu.numero.replace(/\D/g, ''), ligne).toBe('620121212')
    }
  })

  it('et les numéros mis en forme aussi', () => {
    // « 620 12 12 12 » est la forme que le produit affiche lui-même, donc
    // celle qu'une école recopiera depuis son écran.
    for (const ligne of [
      'Aïssatou Diallo, 620 12 12 12',
      'Aïssatou Diallo, 620.12.12.12',
      'Aïssatou Diallo, (+224) 620121212',
      'Aïssatou Diallo, +224 620 12 12 12',
    ]) {
      const [lu] = lireListeCollee(ligne)
      expect(lu.nom, ligne).toBe('Aïssatou Diallo')
      expect(lu.numero.replace(/\D/g, '').slice(-9), ligne).toBe('620121212')
    }
  })

  it('UN CHIFFRE DANS LE NOM N’EST PAS PRIS POUR LE NUMÉRO', () => {
    /*
     * **Le cas qui décide de la règle.**
     *
     * Deux Mamadou dans une classe, et l'école les numérote. Si l'on
     * cherchait « le premier groupe de chiffres », le « 2 » deviendrait le
     * numéro et « Mamadou » perdrait le sien.
     *
     * On prend donc ce qui ressemble à un numéro **à la fin de la ligne**.
     */
    const [lu] = lireListeCollee('Mamadou 2, 620121212')
    expect(lu.nom).toBe('Mamadou 2')
    expect(lu.numero.replace(/\D/g, '')).toBe('620121212')
  })

  it('UNE DATE DE NAISSANCE N’EST PAS PRISE POUR LE NUMÉRO', () => {
    /*
     * **Le cas qui rend l'ancre de fin de ligne indispensable**, et il est
     * tout sauf théorique : une liste d'école porte très souvent la date de
     * naissance, parce que c'est ce qui distingue deux homonymes.
     *
     * « 2010-05-12 » fait dix caractères de chiffres et de tirets — donc
     * exactement ce à quoi un numéro ressemble. Sans `$`, le lecteur prend
     * la **première** suite qui y ressemble : la date devient le numéro, et
     * le vrai numéro disparaît dans le nom.
     *
     * Rien ne lèverait. Le serveur refuserait la ligne pour « numéro
     * invalide », et le directeur chercherait l'erreur dans sa liste —
     * où il n'y en a pas.
     *
     * Trouvé en cassant l'ancre : la version d'avant de cette épreuve
     * (« un chiffre dans le nom ») passait sans elle.
     */
    const [lu] = lireListeCollee('Barry Mamadou 2010-05-12, 620121212')
    expect(lu.numero.replace(/\D/g, '')).toBe('620121212')
    expect(lu.nom).toContain('2010-05-12')
  })

  it('une ligne sans numéro N’EST PAS JETÉE', () => {
    /*
     * Elle part au serveur, qui la refusera en la nommant.
     *
     * L'écarter ici serait pire : un directeur qui colle trente lignes et
     * en voit vingt-huit arriver chercherait longtemps les deux autres — et
     * rien à l'écran ne lui dirait lesquelles.
     */
    const lu = lireListeCollee('Fatoumata Camara\nMamadou Barry, 620121212')
    expect(lu).toHaveLength(2)
    expect(lu[0]).toEqual({ nom: 'Fatoumata Camara', numero: '' })
  })

  it('les lignes vides sont ignorées', () => {
    // Un collage se termine presque toujours par un retour à la ligne, et
    // une ligne vide refusée ferait un « 1 refusé » incompréhensible.
    expect(lireListeCollee('A, 620121212\n\n  \nB, 621000000')).toHaveLength(2)
  })

  it('et l’ordre est celui de la liste', () => {
    /*
     * Le directeur relit son bilan en suivant sa feuille. Un ordre changé
     * l'obligerait à chercher chaque nom.
     */
    const lu = lireListeCollee(
      'Un, 620000001\nDeux, 620000002\nTrois, 620000003',
    )
    expect(lu.map((l) => l.nom)).toEqual(['Un', 'Deux', 'Trois'])
  })
})
