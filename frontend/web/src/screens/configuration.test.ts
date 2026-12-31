import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * La page de configuration d'un établissement.
 *
 * --- Le défaut qui a fait écrire ce fichier ----------------------------
 *
 * « Inviter un professeur » disait : *« Pour quelqu'un qui n'a pas de compte,
 * utilisez “Ajouter un professeur” — vous lui remettrez son mot de passe. »*
 *
 * **Ce bouton n'existait nulle part.** Ni sur cette page, ni ailleurs sur le
 * site. Le directeur lisait donc une consigne qui désignait un écran absent,
 * et le seul chemin visible — l'invitation — ne marche que pour quelqu'un qui
 * a *déjà* un compte.
 *
 * Autrement dit : le cas principal, une école qui inscrit ses professeurs, et
 * qui est tout l'objet de cette page, n'avait pas d'écran. Rien ne levait.
 * Rien ne s'affichait. La page était complète à l'œil et inutilisable pour ce
 * qu'on venait y faire.
 */
const ecran = readFileSync('src/screens/Configuration.tsx', 'utf-8')

/** L'écran sans ses commentaires : la prose n'est pas une interface. */
const rendu = ecran
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

/**
 * Les titres de section **réellement affichés**, tels qu'un directeur les lit.
 *
 * --- Pourquoi ce n'est pas une simple recherche de `section-title` -----
 *
 * La première version lisait tous les titres du fichier. Elle ne voyait donc
 * aucune différence entre une section placée dans la page et une section
 * **définie et jamais posée** — un composant orphelin, que le compilateur
 * accepte sans rien dire.
 *
 * Vérifié en retirant `<AjouterProfesseur />` du corps de la page : le
 * directeur n'avait plus de formulaire, la prose continuait de lui dire de
 * l'utiliser, et l'épreuve restait verte. Exactement le défaut qu'elle
 * existe pour attraper, reproduit par elle-même.
 *
 * On exige donc les deux : un titre, et un composant posé quelque part.
 */
/** Les composants instanciés : `<AjouterProfesseur />`. */
const poses = new Set(
  [...rendu.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>]/g)].map((m) => m[1]),
)

/**
 * Ce qui porte un nom à l'écran : les boutons, les titres des dialogues, les
 * deux côtés d'une bascule, les lignes de réglage.
 *
 * Jusqu'au 14/12 c'étaient des titres de section — les formulaires vivaient à
 * plat sur la page. Ils s'ouvrent maintenant derrière un bouton, et ce sont
 * ces noms-là qu'une phrase de la page peut citer.
 */
const titres = [
  // Le libellé seul : `[^>]*>` s'arrêterait au `>` d'une fonction fléchée
  // dans `onClick`, et rendrait la moitié de l'attribut avec le texte.
  ...[...rendu.matchAll(/>\s*([^<>{}]+?)\s*<\/Button>/g)].map((m) => m[1]),
  ...[...rendu.matchAll(/\btitre="([^"]+)"/g)].map((m) => m[1]),
  ...[...rendu.matchAll(/\btitle="([^"]+)"/g)].map((m) => m[1]),
  ...[...rendu.matchAll(/labels=\{\[([^\]]+)\]\}/g)].flatMap((m) =>
    [...m[1].matchAll(/'([^']+)'/g)].map((l) => l[1]),
  ),
].map((t) => t.trim())

/** Le corps de la page elle-même, sans ses sous-composants. */
const page = rendu.slice(
  rendu.indexOf('export function Configuration()'),
  rendu.indexOf('function Abonnement()'),
)

describe('la page ne renvoie jamais vers un écran absent', () => {
  it('elle a bien des gestes nommés, et le motif les trouve', () => {
    // Un garde-fou sur le garde-fou : si la forme change, la liste devient
    // vide et l'épreuve suivante passe en ne comparant rien.
    expect(titres.length).toBeGreaterThan(4)
    expect(titres).toContain('Créer une classe')
  })

  it('CHAQUE BOUTON CITÉ ENTRE GUILLEMETS EXISTE', () => {
    /*
     * Le texte de la page peut se citer lui-même : « utilisez “Ajouter un
     * professeur” ». Ces citations sont des instructions, et une instruction
     * qui désigne un écran absent est pire qu'une absence d'instruction — on
     * cherche, on ne trouve pas, on conclut que le produit est cassé.
     *
     * Seules les citations qui suivent un verbe d'instruction : « Vous
     * apparaîtrez dans X » est une description, et X est ailleurs.
     */
    const citees = [
      ...rendu.matchAll(
        /(?:utilisez|allez dans|cliquez sur|touchez|ouvrez)\s+«\s*([^»]+?)\s*»/gi,
      ),
    ].map((m) => m[1].trim())

    const absents = citees.filter(
      (nom) => !titres.some((titre) => titre.includes(nom)),
    )

    expect(
      absents,
      `la page dit d’utiliser ${absents.join(', ')}, qui n’existe pas sur `
        + 'elle. Le directeur cherchera un bouton absent et conclura que le '
        + 'produit est cassé.',
    ).toEqual([])
  })

  it('les deux chemins d’inscription sont là', () => {
    /*
     * Ils ne font pas la même chose, et le second ne remplace pas le premier :
     *
     *   * **sans compte** : on crée le compte, et un mot de passe provisoire
     *     s'affiche ;
     *   * **déjà inscrit** : on invite, et c'est *lui* qui accepte.
     *
     * N'avoir que l'invitation — l'état d'avant le 30/10 — rendait la page
     * inutilisable pour une école dont les professeurs n'ont pas de compte,
     * c'est-à-dire pour presque toutes.
     */
    expect(poses.has('AjouterProfesseur')).toBe(true)
    expect(poses.has('InviterProfesseur')).toBe(true)
    expect(titres).toContain('Ajouter un professeur')
    expect(titres).toContain('Sans compte EduQuali')
    expect(titres).toContain('Déjà inscrit')
  })
})

describe('les formulaires sont derrière leur bouton', () => {
  /*
   * La page empilait cinq formulaires avant la première classe : on venait y
   * chercher sa 10e année et il fallait faire défiler trois écrans. Chaque
   * formulaire s'ouvre maintenant dans un dialogue.
   */
  const dialogues = [...page.matchAll(/<Dialogue[\s\S]*?<\/Dialogue>/g)].map(
    (m) => m[0],
  )
  const horsDialogue = page.replace(/<Dialogue[\s\S]*?<\/Dialogue>/g, '')

  it('AUCUN FORMULAIRE N’EST POSÉ À PLAT SUR LA PAGE', () => {
    expect(dialogues.length).toBeGreaterThanOrEqual(4)
    for (const formulaire of [
      'NouvelleClasse',
      'AjouterProfesseur',
      'InviterProfesseur',
      'Abonnement',
      'Visibilite',
    ]) {
      expect(horsDialogue, formulaire).not.toContain(`<${formulaire}`)
      expect(
        dialogues.some((d) => d.includes(`<${formulaire}`)),
        `${formulaire} n’est plus atteignable`,
      ).toBe(true)
    }
  })

  it('un seul dialogue à la fois', () => {
    // Une valeur unique, là où quatre booléens finiraient par en ouvrir deux.
    // « marque » depuis le 31/12 : le logo et les couleurs de l'établissement.
    expect(page).toMatch(/useState<\s*'classe' \| 'professeur' \| 'abonnement' \| 'visibilite' \| 'marque' \| null\s*>/)
  })

  it('la liste d’élèves s’ouvre aussi derrière un bouton', () => {
    const carte = rendu.slice(rendu.indexOf('function ClasseCard('))
    expect(carte).toContain('Ajouter des élèves')
    // Un élève par rangée depuis le 25/12 ; aucun formulaire avant le clic depuis le 28/12.
    const formulaire = carte.indexOf('<AjoutDesEleves eleves={saisis} onChange={setSaisis} />')
    expect(formulaire).toBeGreaterThan(carte.indexOf('<Dialogue'))
  })
})

describe('le mot de passe provisoire', () => {
  it('S’AFFICHE, PARCE QU’AUCUN COURRIEL N’EXISTE', () => {
    /*
     * Zéro des comptes mesurés porte une adresse courriel, et aucun parcours
     * n'en collecte.
     *
     * Un écran qui dirait « identifiants envoyés » laisserait le directeur
     * devant quelqu'un qui ne recevra jamais rien — et sans aucun moyen de le
     * savoir : l'envoi « réussit », la personne n'a rien.
     */
    expect(rendu).toContain('cree.motDePasse')
    expect(rendu).toMatch(/Mot de passe provisoire/)
  })

  it('et il est dit qu’il ne reviendra pas', () => {
    /*
     * C'est le seul endroit où ce mot de passe apparaît. Laisser le directeur
     * le découvrir en quittant la page, c'est un coup de téléphone à un
     * professeur qui ne peut pas se connecter — et personne ne saura
     * pourquoi.
     */
    expect(rendu).toMatch(/Recopiez-le maintenant/)
  })

  it('un compte qui existait déjà se lit AUTREMENT', () => {
    /*
     * `motDePasse` est nul dans ce cas : on ne réinvente pas le mot de passe
     * de quelqu'un parce qu'une deuxième école l'embauche.
     *
     * Si l'écran affichait la même chose, le directeur attendrait un code qui
     * ne viendra pas, et finirait par croire que le compte n'est pas créé.
     */
    expect(rendu).toMatch(/avait déjà un compte/)
    expect(rendu).toMatch(/garde son mot de passe habituel/)
  })
})

describe('la visibilité de l’établissement', () => {
  it('LA PHRASE SUR LES GROUPES EST LÀ', () => {
    /*
     * C'est la moitié de cette carte, et la raison pour laquelle quelqu'un
     * cochera.
     *
     * Un directeur à qui l'on propose de rendre son établissement public
     * entend « mes élèves vont être exposés ». Il a raison d'y penser. Sans
     * la phrase, il ne cochera pas — et il aura raison de ne pas cocher ce
     * qu'on ne lui explique pas.
     */
    expect(rendu).toContain('Vos groupes restent privés dans les deux cas')
  })

  it('et elle est tenue du serveur, pas écrite en dur', () => {
    /*
     * Deux clients écriraient sinon deux phrases pour une même garantie, et
     * c'est la garantie qui compte — pas sa formulation.
     */
    expect(rendu).toContain('etat.data?.groupesPrives')
  })

  it('on peut toujours repasser en privé', () => {
    // Une bascule qui ne va que dans un sens n'est pas un réglage.
    expect(rendu).toContain('Repasser en privé')
  })
})
