import assert from 'node:assert/strict'
import { readFileSync, readdirSync, type Dirent } from 'node:fs'
import { describe, it } from 'node:test'

import formules from '../../../shared/formules/formules.json' with { type: 'json' }
import { TARIF_ECOLE_PAR_ELEVE } from './formules.ts'

/**
 * Les ecoles : privees par defaut, leurs classes, et leur tarif.
 *
 * --- Ce que ce fichier garde ------------------------------------------
 *
 * Deux choses, et la seconde ne se negocie pas :
 *
 *   1. le tarif vit a UN endroit — 15 000 GNF par eleve ;
 *   2. **rendre une ecole publique n'ouvre aucun groupe.**
 *
 * La seconde est la raison d'etre de ce fichier. Ces groupes portent des
 * conversations entre adolescents et leurs professeurs ; lier leur acces a
 * la visibilite d'une fiche d'ecole serait le genre de raccourci qu'on ne
 * rattrape pas une fois en production.
 */

const migration = (() => {
  const brut = readFileSync(
    new URL(
      '../../supabase/migrations/0056_ecoles_privees_et_classes.sql',
      import.meta.url,
    ),
    'utf-8',
  )

  /*
   * Sans ses commentaires. Celui qui ouvre la section 4 explique en toutes
   * lettres que la visibilite n'ouvre aucun groupe — un garde qui chercherait
   * `visibility` dans la fonction d'appartenance l'y trouverait.
   *
   * Septieme fois dans ce depot qu'un controle est tente par la prose.
   */
  return brut
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*--.*$/gm, '')
})()

describe('une ecole est privee tant qu’elle ne dit pas le contraire', () => {
  it('LE DEFAUT EST `PRIVATE`', () => {
    /*
     * L'inverse du defaut des cours video (0048), et c'est delibere : un
     * cours est publie POUR etre vendu, une ecole s'inscrit pour gerer ses
     * classes. Sa presence au catalogue est un service en plus, qui se
     * demande.
     */
    assert.match(
      migration,
      /add column if not exists visibility text not null default 'PRIVATE'/,
    )
    assert.match(migration, /check \(visibility in \('PRIVATE', 'PUBLIC'\)\)/)
  })

  it('et la lecture publique ne vaut plus que pour celles qui l’ont choisi', () => {
    /*
     * La politique d'avant disait `using (true)` : toute ecole inscrite
     * etait visible de tout le monde, sans l'avoir voulu et sans pouvoir
     * s'y soustraire — aucune colonne ne permettait de le dire.
     */
    assert.match(
      migration,
      /for select using \(visibility = 'PUBLIC' or owner_id = auth\.uid\(\)\)/,
    )
    assert.ok(
      !/"etablissement : lecture publique" on institutions\s+for select using \(true\)/.test(
        migration,
      ),
      'la lecture publique inconditionnelle est revenue',
    )
  })

  it('et le responsable voit toujours la sienne', () => {
    // Sans `owner_id = auth.uid()`, une ecole qui se met en prive
    // disparaitrait de son propre tableau de bord.
    assert.match(migration, /owner_id = auth\.uid\(\)/)
  })
})

describe('⚠ LA VISIBILITE N’OUVRE AUCUN GROUPE', () => {
  /** Le corps de la fonction d'appartenance, sans commentaires. */
  const appartenance = migration.slice(
    migration.indexOf('create or replace function est_membre_groupe'),
    migration.indexOf('$$;', migration.indexOf('est_membre_groupe')),
  )

  it('LA FONCTION D’APPARTENANCE NE REGARDE JAMAIS `visibility`', () => {
    /*
     * **L'epreuve la plus importante de ce fichier.**
     *
     * Une ecole publique expose sa fiche et ses cours video. Elle n'ouvre
     * rien d'autre. Si cette fonction venait un jour a lire `visibility` —
     * par exemple « les groupes d'une ecole publique sont lisibles » — les
     * conversations de ses classes deviendraient publiques avec elle.
     *
     * Le defaut serait invisible du cote de l'ecole : elle coche une case
     * pour apparaitre au catalogue, et expose les discussions de ses
     * eleves sans qu'aucun ecran ne le dise.
     */
    assert.ok(
      !appartenance.includes('visibility'),
      'l’appartenance a un groupe depend de la visibilite de l’ecole : une '
        + 'ecole qui se rend publique exposerait les conversations de ses '
        + 'classes',
    )
  })

  it('et l’appartenance reste derivee d’une relation reelle', () => {
    /*
     * La regle du 04/10, tenue. Il n'y a ni table de membres, ni invitation,
     * ni code a partager : on appartient a un groupe parce qu'on enseigne
     * dans cette classe ou qu'on y est inscrit, et on cesse d'y appartenir
     * au moment ou cela cesse d'etre vrai.
     */
    assert.match(appartenance, /institution_class_subjects/)
    assert.match(appartenance, /institution_class_students/)
    assert.match(appartenance, /s\.status <> 'ENDED'/)

    assert.ok(
      !/create table if not exists chat_group_members/.test(migration),
      'une table de membres a ete ajoutee : elle survivrait au depart de '
        + 'l’eleve, et c’est exactement ce que 0027 refuse',
    )
  })

  it('LES TROIS FORMES D’AVANT SONT TOUJOURS LA', () => {
    /*
     * `create or replace` remplace le corps **entier**. N'y laisser que les
     * deux nouvelles formes retirerait l'acces a tous les groupes de cours,
     * de contrat et de classe deja crees — sans erreur, et sans que rien ne
     * le signale avant qu'un professeur ouvre sa messagerie.
     */
    for (const forme of ['COURSE', 'CONTRACT', 'CLASSE']) {
      assert.ok(
        appartenance.includes(`g.kind = '${forme}'`),
        `la forme ${forme} a disparu de l’appartenance : tous ses groupes `
          + 'deviennent inaccessibles',
      )
    }
  })

  it('et un eleve ne lit pas la liste de ses camarades', () => {
    /*
     * C'est une liste de mineurs avec leurs numeros. Rien dans le produit ne
     * la demande cote eleve, donc la politique de lecture ne vise que le
     * professeur de la classe et l'ecole.
     */
    const politique = migration.slice(
      migration.indexOf('classes_eleves_lecture_prof'),
    )
    assert.match(politique, /institution_class_subjects/)
    assert.ok(
      !/student_user_id = auth\.uid\(\)/.test(politique.slice(0, 500)),
      'un eleve lit la liste de sa classe',
    )
  })
})

describe('l’administrateur se deduit, il ne se stocke pas', () => {
  it('le professeur d’une matiere administre son groupe', () => {
    const admin = migration.slice(
      migration.indexOf('create or replace function est_admin_groupe'),
    )
    assert.match(admin, /g\.kind = 'MATIERE'/)
    assert.match(admin, /ics\.teacher_id/)
  })

  it('ET LE ROLE DISPARAIT AVEC LA RELATION', () => {
    /*
     * Un role stocke se serait desynchronise au premier changement de
     * professeur : la ligne serait restee, et quelqu'un qui n'enseigne plus
     * aurait garde la main sur un groupe d'adolescents.
     */
    assert.ok(
      !/add column if not exists (role|admin)/.test(migration),
      'un role stocke a ete ajoute : il survivra au depart du professeur',
    )
  })
})

describe('le tarif des ecoles vit a un seul endroit', () => {
  it('15 000 GNF PAR ELEVE', () => {
    const ecole = (formules as Record<string, any>).ecole
    assert.ok(ecole, 'le tarif ecole a disparu du fichier partage')
    assert.equal(ecole.prixParEleveGnf, 15000)
  })

  it('et c’est un prix par unite, pas un forfait', () => {
    /*
     * Les formules individuelles sont des forfaits : un prix, des quotas.
     * Une ecole paie au nombre d'eleves, et c'est ce nombre qui ouvre sa
     * page de configuration. Confondre les deux ferait facturer un lycee de
     * huit cents eleves comme une ecole de quarante.
     */
    const ecole = (formules as Record<string, any>).ecole
    assert.ok(
      ecole.prixGnf === undefined,
      'le tarif ecole porte un prix forfaitaire : les deux modeles se '
        + 'confondraient',
    )
    assert.equal(typeof ecole.prixParEleveGnf, 'number')
    assert.ok(ecole.minimumEleves >= 1)
  })

  it('LA CONSTANTE DU SERVEUR VAUT CELLE DU FICHIER PARTAGE', () => {
    /*
     * `formules.ts` ne lit pas le JSON : il declare, et c'est cette epreuve
     * qui les lie. C'est la convention du module — `FORMULES` y est ecrit a
     * la main et `formules.test.ts` le compare au fichier partage.
     *
     * Sans ce lien, changer le prix dans le fichier laisserait le serveur
     * facturer l'ancien pendant que les deux clients annoncent le nouveau.
     * C'est exactement ce qui est arrive a `commissionVente`.
     */
    assert.equal(
      TARIF_ECOLE_PAR_ELEVE,
      (formules as Record<string, any>).ecole.prixParEleveGnf,
      'le serveur et le fichier partage n’annoncent pas le meme prix',
    )
  })

  it('ET IL N’EST RECOPIE NULLE PART', () => {
    /*
     * **La lecon de `commissionVente`**, qui vivait a QUATRE endroits : les
     * constantes du mobile, celles du Worker, et deux multiplications
     * ecrites en dur dans le site. Le 22/10, trois disaient 0,20 et le
     * quatrieme portait un commentaire qui disait 0,30.
     *
     * Un prix recopie ment des que le fichier change, et il ment **a
     * l'ecran** : c'est le client qui affiche, et le serveur qui facture.
     *
     * On balaie donc les deux clients a la recherche du nombre. Ce qui est
     * tolere : les fichiers de donnees recopies par `sync.mjs`, qui SONT le
     * fichier partage.
     */
    const prix = String(
      (formules as Record<string, any>).ecole.prixParEleveGnf,
    )

    const fautifs: string[] = []

    const parcourir = (dossier: string) => {
      let entrees: Dirent[]
      try {
        entrees = readdirSync(new URL(dossier, import.meta.url), {
          withFileTypes: true,
        })
      } catch {
        return
      }

      for (const e of entrees) {
        const chemin = `${dossier}/${e.name}`
        if (e.isDirectory()) {
          if (['node_modules', 'build', 'dist', '.dart_tool'].includes(e.name)) {
            continue
          }
          // Les donnees recopiees par `sync.mjs` SONT le fichier partage.
          if (e.name === 'data' || e.name === 'assets') continue
          parcourir(chemin)
          continue
        }

        if (!/\.(ts|tsx|dart)$/.test(e.name)) continue
        if (e.name.endsWith('.g.dart')) continue

        const source = readFileSync(new URL(chemin, import.meta.url), 'utf-8')
          // Un prix cite dans un commentaire n'est pas un prix applique —
          // et un garde qui lit la prose accuse du code correct.
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\/\/.*$/gm, '')

        /*
         * `String.raw`, et ce n’est pas un detail de style.
         *
         * Ecrit `new RegExp(`\b${prix}\b`)` dans un GABARIT, le `\b`
         * n’est pas une limite de mot : c’est le caractere **retour
         * arriere** (U+0008). Le motif cherchait donc « retour arriere,
         * 15000, retour arriere », qui n’existe dans aucun fichier.
         *
         * Le garde ne pouvait pas echouer. Verifie en posant un
         * `const PRIX = 15000` dans le site : il passait quand meme.
         */
        if (new RegExp(String.raw`\b${prix}\b`).test(source)) {
          fautifs.push(chemin)
        }
      }
    }

    parcourir('../../../frontend/web/src')
    parcourir('../../../frontend/mobile/lib')

    assert.deepEqual(
      fautifs,
      [],
      `le tarif ecole est recopie dans : ${fautifs.join(', ')}. Il doit `
        + 'venir de `shared/formules/formules.json`, sinon l’ecran et le '
        + 'serveur finiront par annoncer deux prix differents.',
    )
  })
})

/**
 * Le reglage de visibilite (30/10).
 *
 * --- Ce qui se casserait sans bruit ------------------------------------
 *
 * La bascule doit changer UNE chose. Si elle en changeait deux — ouvrir une
 * autre politique, toucher une autre colonne — la phrase affichee a l'ecran
 * deviendrait fausse, et un directeur aurait coche en lisant une garantie
 * qui n'en est plus une.
 *
 * L'invariant de fond est garde plus haut : `est_membre_groupe` ne regarde
 * jamais `visibility`. Ces epreuves gardent le CHEMIN qui y mene.
 */
describe('la bascule de visibilite ne change qu’une chose', () => {
  const routes = (() => {
    const brut = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    /*
     * On repere la ROUTE, pas une phrase de son commentaire.
     *
     * La premiere version cherchait « La visibilité de l'école » et ne
     * trouvait rien : la prose porte une apostrophe droite, l'epreuve en
     * cherchait une courbe. Deux caracteres qui se ressemblent a l'oeil et
     * jamais a la comparaison — et l'epreuve accusait un bloc present.
     *
     * Un chemin de route ne contient pas de ponctuation francaise.
     */
    const marque = brut.indexOf("app.get('/institution/visibilite'")
    assert.ok(marque > 0, 'la route de visibilite a disparu')

    /*
     * On remonte au `/**` qui ouvre le commentaire, pas au texte repere.
     *
     * Couper DANS un commentaire laisse la tranche sans son ouverture : le
     * retrait des commentaires n'apparie plus rien, et la prose survit — dont
     * le mot `visibility` que ces epreuves comptent, cite une dizaine de fois
     * dans sa propre justification.
     *
     * Deja arrive deux fois le 30/10.
     */
    const debut = brut.lastIndexOf('/**', marque)
    const fin = brut.indexOf("app.post('/institution/classes'", marque)
    assert.ok(fin > debut, 'la fin du bloc de visibilite est introuvable')

    return brut
      .slice(debut, fin)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
  })()

  it('ELLE N’ECRIT QUE `visibility`', () => {
    const ecritures = [...routes.matchAll(/\.update\(\{([^}]*)\}\)/g)]
    assert.equal(ecritures.length, 1, 'le nombre d’ecritures a change')
    /*
     * `visibility` et RIEN d'autre.
     *
     * `/^\s*visibility:/` ne verifiait que le DEBUT : ajouter
     * `, verification_status: 'VERIFIED'` gardait l'epreuve verte, et une
     * ecole se serait verifiee elle-meme en se rendant publique.
     *
     * Pas de virgule, donc pas de second champ.
     */
    assert.match(ecritures[0][1], /^\s*visibility:[^,]*$/)

    // Et elle ne touche aucune autre table.
    const tables = new Set(
      [...routes.matchAll(/\.from\('([a-z_]+)'\)/g)].map((m) => m[1]),
    )
    assert.deepEqual([...tables], ['institutions'])
  })

  it('et l’ecole peut toujours SE RETIRER, abonnement echu ou non', () => {
    /*
     * Les ecritures de classe passent une porte d'abonnement
     * (`ecoleAbonnee`). Pas celle-ci, et c'est deliberé : une ecole dont
     * l'abonnement est echu doit pouvoir redevenir privee.
     *
     * L'en empecher la laisserait exposee sans pouvoir rien y faire — une
     * retention deguisee en bogue, et sur la visibilite d'un etablissement
     * scolaire c'est le pire endroit pour en faire une.
     */
    assert.ok(
      !routes.includes('ecoleAbonnee'),
      'la bascule est derriere l’abonnement : une ecole echue reste exposee '
        + 'sans pouvoir se retirer',
    )
  })

  it('la garantie vient du serveur, pas d’une phrase du client', () => {
    // Les deux reponses la portent. Deux clients ecriraient sinon deux
    // phrases pour une meme garantie, et c'est la garantie qui compte.
    assert.equal([...routes.matchAll(/groupesPrives: true/g)].length, 2)
  })

  it('ET L’ECRAN LE DIT, EN CLAIR', () => {
    /*
     * C'est la moitie de l'ecran, et la raison pour laquelle quelqu'un
     * cochera.
     *
     * Un directeur a qui l'on propose de rendre son etablissement public
     * entend « mes eleves vont etre exposes ». Sans la phrase, il ne cochera
     * pas — et il aura raison de ne pas cocher ce qu'on ne lui explique pas.
     */
    const ecran = readFileSync(
      new URL('../../../frontend/web/src/screens/Configuration.tsx', import.meta.url),
      'utf-8',
    )
    // « Vos » jusqu'au 30/10. Ce garde-fou vit dans la suite du serveur et
    // lit un fichier du site : la passe de tutoiement ne l'a pas vu passer.
    assert.match(ecran, /Tes groupes restent privés dans les deux cas/)
    // Et elle est conditionnee a ce que le serveur rend, pas affichee en dur.
    assert.match(ecran, /etat\.data\?\.groupesPrives/)
  })
})
