/**
 * Ce qu'un fichier de sous-titres doit etre pour qu'on l'accepte.
 *
 * A8 de la liste du 07/12 : « lecteur : reprise, vitesse, sous-titres,
 * chapitres, points de controle ».
 *
 * --- Pourquoi une porte, et pas un simple televersement -------------------
 *
 * Parce qu'un sous-titre refuse NE LEVE RIEN. Cloudflare Stream accepte le
 * fichier, repond 200, et le lecteur n'affiche simplement aucun texte. Le
 * professeur voit « Sous-titres deposes », l'eleve ne voit rien, et personne
 * n'apprend pourquoi : il n'y a ni erreur, ni page vide, ni message.
 *
 * C'est la raison d'etre de ce module. Les trois refus ci-dessous sont les
 * trois facons dont un depot a l'air reussi et ne marche pas.
 */

/**
 * Le poids maximal d'un fichier de sous-titres.
 *
 * Une heure de cours sous-titree pese une trentaine de kilo-octets. 512 Kio
 * laisse large, et ferme la porte au cas qui compte : quelqu'un qui choisit
 * sa video au lieu de son `.vtt` et attend dix minutes avant d'apprendre
 * qu'elle ne pouvait pas passer.
 */
export const POIDS_MAXIMAL_VTT = 512 * 1024

/**
 * Les langues de sous-titrage ouvertes aujourd'hui.
 *
 * Le francais seul, et c'est une decision, pas un oubli. Le pular, le maninka
 * et le soussou s'ecrivent de plusieurs facons et le choix de l'alphabet se
 * valide **avec des lecteurs**, pas dans un fichier de code. Ouvrir la porte
 * avant cette validation remplirait les cours de sous-titres que personne ne
 * sait lire, et qu'il faudrait ensuite retirer un par un.
 *
 * En ajouter une est une ligne. La retirer, non.
 */
export const LANGUES_DE_SOUS_TITRES = ['fr'] as const

export type LangueDeSousTitres = (typeof LANGUES_DE_SOUS_TITRES)[number]

export function langueOuverte(langue: string): langue is LangueDeSousTitres {
  return (LANGUES_DE_SOUS_TITRES as readonly string[]).includes(langue)
}

/**
 * Le fichier, remis dans la forme que les lecteurs savent lire.
 *
 * Trois nettoyages, et chacun repare un fichier qui s'affiche vide :
 *
 *   * **la marque d'ordre des octets (BOM)**. Le Bloc-notes de Windows
 *     l'ecrit par defaut. Elle se place AVANT le mot `WEBVTT`, qui n'est donc
 *     plus le premier mot du fichier — et la premiere ligne doit etre
 *     exactement `WEBVTT` pour que le fichier soit reconnu.
 *   * **les fins de ligne `\r\n`**. La specification les tolere, les
 *     analyseurs moins : un `\r` traine en fin d'horodatage et la borne de
 *     fin devient illisible, donc le cue est saute en silence.
 *   * **la derniere ligne**. Un fichier qui s'arrete sans saut de ligne perd
 *     son dernier cue chez plusieurs analyseurs, parce que le cue se termine
 *     sur une ligne vide.
 */
export function nettoyerVtt(texte: string): string {
  const sansBom = texte.charCodeAt(0) === 0xfeff ? texte.slice(1) : texte
  const enLf = sansBom.replace(/\r\n?/g, '\n')
  const sansBlancsDeFin = enLf.replace(/[ \t]+$/gm, '').trimEnd()
  return sansBlancsDeFin.length === 0 ? '' : `${sansBlancsDeFin}\n`
}

export type VerdictVtt =
  | { ok: true; texte: string }
  | { ok: false; raison: string }

/**
 * Le fichier passe-t-il la porte ?
 *
 * La raison est ecrite pour le professeur, pas pour le journal : c'est elle
 * qu'il lira, et elle doit dire quoi faire.
 */
export function vttValable(brut: string): VerdictVtt {
  // Le poids se juge sur le fichier RECU, pas sur le fichier nettoye : c'est
  // ce qui a traverse le reseau, et c'est ce que la limite protege.
  if (brut.length > POIDS_MAXIMAL_VTT) {
    return {
      ok: false,
      raison:
        'Ce fichier est trop lourd pour des sous-titres. Un cours d’une '
        + 'heure tient en quelques dizaines de kilo-octets — verifiez que vous '
        + 'n’avez pas choisi la video.',
    }
  }

  const texte = nettoyerVtt(brut)

  if (texte.length === 0) {
    return { ok: false, raison: 'Ce fichier est vide.' }
  }

  /*
   * `WEBVTT` en premiere ligne : c'est la signature du format.
   *
   * Un `.srt` renomme en `.vtt` echoue ici, et c'est le cas le plus frequent :
   * les outils de transcription rendent du SRT par defaut, et les deux
   * formats se ressemblent assez pour qu'on croie que le nom suffit.
   */
  const premiere = texte.split('\n', 1)[0] ?? ''
  if (!premiere.startsWith('WEBVTT')) {
    return {
      ok: false,
      raison:
        'Ce fichier n’est pas au format WebVTT : sa premiere ligne devrait '
        + 'etre « WEBVTT ». Un fichier .srt renomme ne suffit pas, il faut le '
        + 'convertir.',
    }
  }

  /*
   * Au moins un horodatage.
   *
   * Un fichier qui n'a que son en-tete est accepte partout et n'affiche
   * jamais rien : c'est exactement le depot qui a l'air reussi.
   */
  if (!texte.includes('-->')) {
    return {
      ok: false,
      raison:
        'Ce fichier ne contient aucun sous-titre : il n’a que son en-tete.',
    }
  }

  return { ok: true, texte }
}

/**
 * Combien de sous-titres le fichier porte.
 *
 * Rendu au professeur apres le depot — « 148 sous-titres » — parce que c'est
 * la seule chose qu'il peut comparer a ce qu'il attendait. « Depose » ne se
 * verifie pas ; un nombre, si.
 */
export function nombreDeSousTitres(texte: string): number {
  return (texte.match(/-->/g) ?? []).length
}
