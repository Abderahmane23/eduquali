import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  BROUILLON_VIDE,
  CHAMPS_OBLIGATOIRES,
  type BrouillonRessource,
  attendUnFichier,
  ceQuiManque,
  peutDeposer,
  vautLaPeine,
} from './ressource'

/**
 * Le dépôt d'une vidéo ou d'une ressource.
 *
 * A1 et A3 de la liste du 07/12. Ce qui est tenu ici n'est pas la mise en
 * page du formulaire, c'est **ce qui part au serveur** — et il y a trois
 * endroits qui le décident : ce module, son jumeau Dart, et la revalidation
 * du serveur. Une règle écrite dans un seul des trois est une règle que les
 * deux autres contredisent.
 */
const complet: BrouillonRessource = {
  titre: 'Les fonctions affines',
  description: 'Définition, représentation, et quatre exercices corrigés.',
  subjectId: 'maths',
  genre: 'VIDEO',
  fichier: '/data/cours-42.mp4',
}

describe('A3 — ce qui est obligatoire, et ce qui ne l’est pas', () => {
  it('TITRE, MATIÈRE ET DESCRIPTION SONT EXIGÉS', () => {
    const manques = ceQuiManque(BROUILLON_VIDE)
    for (const champ of CHAMPS_OBLIGATOIRES) {
      expect(manques, `${champ} n’est plus exigé`).toHaveProperty(champ)
    }
  })

  it('LE CHAPITRE ET LE NIVEAU NE LE SONT PAS', () => {
    /*
     * A3 le dit explicitement, et les deux ont une raison distincte :
     *
     *   * le chapitre absent veut dire « dans ma bibliothèque » — c'est ce
     *     qui permet à A4 de rattacher une ressource existante à une séance ;
     *   * une annale de mathématiques sert en 11ème comme en 12ème, et forcer
     *     un niveau fait choisir au hasard.
     */
    const manques = ceQuiManque(complet)
    expect(manques).not.toHaveProperty('chapitre')
    expect(manques).not.toHaveProperty('niveau')
    expect(peutDeposer(complet)).toBe(true)
  })

  it('et chaque phrase dit quoi faire, pas ce qui est faux', () => {
    /*
     * « Le titre est obligatoire » accuse. « Donne un titre » demande. C'est
     * la règle de la charte — « ne jamais effrayer, ni faire honte, ni
     * reprocher » — et elle se vérifie : une phrase qui commence par « Le
     * champ… » parle du formulaire, pas de la personne.
     */
    for (const phrase of Object.values(ceQuiManque(BROUILLON_VIDE))) {
      expect(phrase, phrase).not.toMatch(/obligatoire|invalide|erreur/i)
      // Elle finit par un point : c'est une phrase, pas une étiquette.
      expect(phrase, phrase).toMatch(/[.!]$/)
    }
  })

  it('un titre de deux lettres ne passe pas, trois oui', () => {
    // « TP » passe ; un titre vide déguisé en « . » non.
    expect(ceQuiManque({ ...complet, titre: '.' })).toHaveProperty('titre')
    expect(ceQuiManque({ ...complet, titre: 'TP3' })).not.toHaveProperty(
      'titre',
    )
  })
})

describe('le fichier, selon le genre', () => {
  it('UNE VIDÉO SANS VIDÉO NE SE DÉPOSE PAS', () => {
    /*
     * Ce n'est pas dans la liste d'A3 — elle parle des trois champs de texte
     * — mais c'est le défaut qui se voit le plus tard : à la publication,
     * devant des élèves.
     */
    const sansFichier = { ...complet, fichier: undefined }
    expect(ceQuiManque(sansFichier)).toHaveProperty('fichier')
  })

  it('un lien n’attend pas de fichier, mais une adresse', () => {
    // Le professeur l'a choisi public : il n'y a rien à déposer. Exiger un
    // fichier bloquerait un dépôt valable.
    expect(attendUnFichier('LINK')).toBe(false)

    const lien: BrouillonRessource = {
      ...complet,
      genre: 'LINK',
      fichier: undefined,
    }
    expect(ceQuiManque(lien)).toHaveProperty('adresse')
    expect(
      ceQuiManque({ ...lien, adresse: 'https://annales.gn/bac-2024' }),
    ).toEqual({})
  })
})

describe('le prix facultatif', () => {
  it('ABSENT EST PERMIS, ZÉRO NON', () => {
    /*
     * La distinction qui compte, et qui se perd vite :
     *
     *   * absent  = « ne se vend pas séparément », elle suit le prix du cours ;
     *   * zéro    = « gratuite », ce qui est un autre choix.
     *
     * Un champ laissé vide arrive comme absent, pas comme zéro. Un zéro saisi
     * est donc presque toujours un prix qu'on n'a pas fini d'écrire.
     */
    expect(ceQuiManque({ ...complet, prix: undefined })).toEqual({})
    expect(ceQuiManque({ ...complet, prix: 0 })).toHaveProperty('prix')
    expect(ceQuiManque({ ...complet, prix: -5 })).toHaveProperty('prix')
    expect(ceQuiManque({ ...complet, prix: 15_000 })).toEqual({})
  })
})

describe('le brouillon', () => {
  it('UN FORMULAIRE OUVERT ET REFERMÉ N’EN LAISSE PAS', () => {
    /*
     * Sinon la prochaine ouverture annonce « brouillon gardé » pour un écran
     * vide, et on cherche ce qu'on avait écrit.
     */
    expect(vautLaPeine(BROUILLON_VIDE)).toBe(false)
  })

  it('mais une seule ligne tapée suffit', () => {
    // On ne jette pas ce que quelqu'un a commencé à écrire.
    expect(vautLaPeine({ ...BROUILLON_VIDE, titre: 'Les f' })).toBe(true)
    expect(vautLaPeine({ ...BROUILLON_VIDE, subjectId: 'maths' })).toBe(true)
    expect(
      vautLaPeine({ ...BROUILLON_VIDE, fichier: '/data/x.mp4' }),
    ).toBe(true)
  })

  it('et un genre choisi tout seul n’en fait pas un', () => {
    // Le genre a une valeur par défaut : s'il comptait, tout formulaire
    // ouvert laisserait un brouillon.
    expect(vautLaPeine({ ...BROUILLON_VIDE, genre: 'DOCUMENT' })).toBe(false)
  })
})

describe('les deux clients disent la même chose', () => {
  it('LA MÊME LISTE DE CHAMPS OBLIGATOIRES', () => {
    /*
     * Deux langages, donc deux déclarations — c'est inévitable. Ce qui ne
     * l'est pas, c'est qu'elles divergent : un professeur qui dépose depuis
     * le téléphone et un autre depuis le site n'enverraient pas les mêmes
     * ressources, et la moitié du catalogue serait sans description.
     */
    const dart = readFileSync(
      '../mobile/lib/domain/usecases/ressource.dart',
      'utf-8',
    )
    const trouve = /const List<String> champsObligatoires = \[([^\]]+)\]/.exec(
      dart,
    )
    expect(trouve, 'champsObligatoires a disparu du téléphone').not.toBeNull()

    const cotesDart = (trouve?.[1] ?? '')
      .split(',')
      .map((v) => v.trim().replace(/^'|'$/g, ''))
      .filter((v) => v !== '')

    expect(cotesDart).toEqual([...CHAMPS_OBLIGATOIRES])
  })

  it('et les trois genres sont les mêmes', () => {
    // Un quatrième genre se déclare ici, côté téléphone et dans la contrainte
    // `check` de `course_items.kind`, ou nulle part.
    const dart = readFileSync(
      '../mobile/lib/domain/usecases/ressource.dart',
      'utf-8',
    )
    for (const code of ['VIDEO', 'DOCUMENT', 'LINK']) {
      expect(dart).toContain(`'${code}'`)
    }

    const schema = readFileSync('../../eduquali_schema.sql', 'utf-8')
    expect(schema).toContain("kind in ('VIDEO', 'DOCUMENT', 'LINK')")
  })
})
