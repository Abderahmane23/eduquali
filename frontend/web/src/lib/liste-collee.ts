/**
 * Lire une liste d'élèves collée par une école.
 *
 * --- Pourquoi pas un format imposé -------------------------------------
 *
 * La liste existe déjà : sur un cahier, dans un tableur, dans un message
 * WhatsApp. Imposer « nom, virgule, numéro » obligerait un directeur à la
 * retaper — et ce qu'il ferait, c'est saisir les élèves un par un, ce que la
 * page de configuration existe pour éviter.
 *
 * On accepte donc ce qui arrive. Les séparateurs réels, vus dans des listes
 * guinéennes : la virgule, le point-virgule, la tabulation (un collage depuis
 * Excel), le tiret, ou rien du tout.
 *
 * --- La règle, en une phrase -------------------------------------------
 *
 * **Le numéro est ce qui ressemble à un numéro à la fin de la ligne ; le nom
 * est tout le reste.**
 *
 * Prendre le numéro en fin de ligne plutôt que « le premier groupe de
 * chiffres » est ce qui permet à un nom de contenir un chiffre — « Mamadou 2 »
 * dans une classe qui en compte deux — sans que ce chiffre soit pris pour le
 * numéro.
 */
export interface LigneCollee {
  nom: string
  numero: string
}

/**
 * Les caractères qu'un numéro peut porter en plus de ses chiffres.
 *
 * Espaces et points viennent de la mise en forme — « 620 12 12 12 »,
 * « 620.12.12.12 ». Le `+` et les parenthèses viennent d'un carnet
 * d'adresses — « (+224) 620121212 ».
 */
const MOTIF_NUMERO = /[\d+()\s.-]{9,}$/

export function lireListeCollee(texte: string): LigneCollee[] {
  return texte
    .split('\n')
    .map((ligne) => ligne.trim())
    .filter((ligne) => ligne !== '')
    .map((ligne) => {
      const trouve = MOTIF_NUMERO.exec(ligne)

      /*
       * Rien qui ressemble à un numéro : toute la ligne est le nom, et le
       * serveur refusera cette ligne-là en la nommant.
       *
       * On ne la jette pas ici. Une ligne écartée en silence est une ligne
       * dont personne ne saura qu'elle manquait — et un directeur qui colle
       * trente lignes et en voit vingt-huit arriver cherchera longtemps les
       * deux autres.
       */
      if (!trouve) return { nom: ligne, numero: '' }

      const numero = trouve[0].trim()
      const nom = ligne
        .slice(0, trouve.index)
        // Le séparateur qui traînait entre les deux.
        .replace(/[,;:\t|-]+$/, '')
        .trim()

      return { nom, numero }
    })
}
