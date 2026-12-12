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
const titres = (() => {
  /** Les composants instanciés : `<AjouterProfesseur />`. */
  const poses = new Set(
    [...rendu.matchAll(/<([A-Z][A-Za-z0-9]*)\s*\/?>/g)].map((m) => m[1]),
  )

  const affiches: string[] = []

  for (const m of rendu.matchAll(/className="section-title">([^<]+)</g)) {
    const titre = m[1].trim()

    /*
     * Dans quelle fonction ce titre vit-il ? La plus proche au-dessus.
     *
     * `Configuration` est la page elle-même : ce qu'elle porte est affiché
     * par construction. Toute autre fonction doit être posée.
     */
    const avant = rendu.slice(0, m.index)
    const declarations = [...avant.matchAll(/function\s+([A-Z][A-Za-z0-9]*)\s*\(/g)]
    const proprietaire = declarations.at(-1)?.[1]

    if (!proprietaire || proprietaire === 'Configuration' || poses.has(proprietaire)) {
      affiches.push(titre)
    }
  }

  return affiches
})()

describe('la page ne renvoie jamais vers un écran absent', () => {
  it('elle a bien des sections, et le motif les trouve', () => {
    // Un garde-fou sur le garde-fou : si la forme des titres change, la liste
    // devient vide et l'épreuve suivante passe en ne comparant rien.
    expect(titres.length).toBeGreaterThan(2)
  })

  it('CHAQUE BOUTON CITÉ ENTRE GUILLEMETS EXISTE', () => {
    /*
     * Le texte de la page se cite lui-même : « utilisez “Ajouter un
     * professeur” ». Ces citations sont des instructions, et une instruction
     * qui désigne un écran absent est pire qu'une absence d'instruction — on
     * cherche, on ne trouve pas, on conclut que le produit est cassé.
     *
     * --- Ce qu'on retient, et pourquoi si peu -------------------------
     *
     * **Seules les citations qui suivent un verbe d'instruction.**
     *
     * La première version retenait toute citation capitalisée, et accusait
     * « Écoles » et « Club de révision » : la carte de visibilité dit que la
     * fiche y *apparaîtra*, et ce sont des sections d'une autre page — pas
     * des boutons de celle-ci. L'épreuve criait sur du texte parfaitement
     * juste, et une épreuve qui crie sur du texte juste finit désactivée.
     *
     * « Utilisez X » est une instruction : X doit être ici. « Vous
     * apparaîtrez dans X » est une description : X est ailleurs, et c'est
     * tout l'intérêt. La différence est dans le verbe, pas dans la citation.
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
     *   * **Ajouter** crée le compte, et rend un mot de passe provisoire ;
     *   * **Inviter** s'adresse à quelqu'un qui a déjà un compte, et c'est
     *     *lui* qui accepte.
     *
     * N'avoir que l'invitation — l'état d'avant le 30/10 — rendait la page
     * inutilisable pour une école dont les professeurs n'ont pas de compte,
     * c'est-à-dire pour presque toutes.
     */
    expect(titres).toContain('Ajouter un professeur')
    expect(titres).toContain('Inviter un professeur')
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
    expect(rendu).toMatch(/Recopie-le maintenant/)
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
    expect(rendu).toContain('Tes groupes restent privés dans les deux cas')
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
