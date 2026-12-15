/**
 * Les quatre types de quiz, et ce que chacun montre ou cache.
 *
 * --- Pourquoi un module, et pas quelques `if` dans la route --------------
 *
 * Chacun de ces types cache quelque chose de different, et se tromper ne se
 * voit pas a l'ecran : un quiz « remettre dans l'ordre » servi dans l'ordre
 * s'affiche normalement, et donne la reponse. Un appariement servi ligne par
 * ligne s'affiche normalement, et donne la reponse. Ce sont deux fuites
 * silencieuses, et c'est exactement ce qu'une fonction pure eprouvee sans
 * base ni reseau sait refuser.
 *
 * La regle, en une phrase : **`position` porte la bonne reponse pour `ORDER`,
 * et la ligne porte l'appariement pour `MATCH`.** Tout le travail d'ici
 * consiste a ne pas les livrer.
 */

/** Les codes de `quizzes.kind`. */
export type FormeDeQuiz = 'QA' | 'TF' | 'ORDER' | 'MATCH'

export const FORMES: readonly FormeDeQuiz[] = ['QA', 'TF', 'ORDER', 'MATCH']

/** Une reponse telle que `quiz_a_passer` la rend. */
export interface ReponseBrute {
  readonly id: string
  readonly position: number
  readonly libelle: string
  readonly paire?: string | null
}

/** Une reponse telle qu'un client la recoit : sans vis-a-vis. */
export interface ReponseServie {
  readonly id: string
  readonly position: number
  readonly libelle: string
}

export interface EtapeBrute {
  readonly id: string
  readonly position: number
  readonly secondes: number
  readonly question: string
  readonly imagePath?: string | null
  readonly answers: readonly ReponseBrute[]
}

/**
 * Un tirage entre 0 (inclus) et 1 (exclu).
 *
 * `crypto.getRandomValues` et non `Math.random` : le backend n'emploie
 * `Math.random` nulle part, et l'exception commencerait ici. Le parametre
 * existe pour les epreuves — un melange qu'on ne peut pas rejouer ne
 * s'eprouve pas.
 */
export type Tirage = () => number

const tirageParDefaut: Tirage = () => {
  const octets = crypto.getRandomValues(new Uint32Array(1))
  return octets[0] / 2 ** 32
}

/**
 * Melange une liste, sans toucher a l'entree.
 *
 * Fisher-Yates, parce qu'un `sort(() => tirage() - 0.5)` ne melange pas : il
 * rend un ordre biaise, et le biais met les premiers elements en tete plus
 * souvent qu'ailleurs. Sur un quiz « remettre dans l'ordre », cela veut dire
 * servir la bonne reponse une fois sur quelques-unes.
 */
export function melanger<T>(
  items: readonly T[],
  tirage: Tirage = tirageParDefaut,
): T[] {
  const copie = [...items]
  for (let i = copie.length - 1; i > 0; i -= 1) {
    const j = Math.floor(tirage() * (i + 1))
    ;[copie[i], copie[j]] = [copie[j], copie[i]]
  }
  return copie
}

/** Une etape telle qu'un client la recoit. */
export interface EtapeServie {
  readonly id: string
  readonly position: number
  readonly secondes: number
  readonly question: string
  readonly imagePath?: string | null
  readonly answers: readonly ReponseServie[]
  /**
   * La colonne de droite, pour `MATCH` seul : des mots melanges, et rien
   * d'autre.
   *
   * Des libelles et non des identifiants. Les deux cotes d'un appariement
   * vivent sur **la meme ligne** : rendre l'identifiant du vis-a-vis
   * reviendrait a rendre l'appariement. Le client renvoie donc des mots, et
   * `corriger_etape` les compare a `paire`.
   */
  readonly droites?: readonly string[]
}

/**
 * Ce qu'un client recoit d'une etape, selon le type du quiz.
 *
 * Appelee aussi bien pour un eleve que pour l'essai de l'auteur : un essai
 * sert a voir ce qu'un eleve verra, donc il passe par le meme chemin.
 */
export function etapeServie(
  forme: FormeDeQuiz,
  etape: EtapeBrute,
  tirage: Tirage = tirageParDefaut,
): EtapeServie {
  const nue = ({ id, position, libelle }: ReponseBrute): ReponseServie => ({
    id,
    position,
    libelle,
  })

  const base = {
    id: etape.id,
    position: etape.position,
    secondes: etape.secondes,
    question: etape.question,
    imagePath: etape.imagePath ?? null,
  }

  if (forme === 'ORDER') {
    // `position` EST la bonne reponse : la servir dans l'ordre reviendrait a
    // la donner. Le client recoit une liste melangee, et renvoie la sienne.
    return { ...base, answers: melanger(etape.answers, tirage).map(nue) }
  }

  if (forme === 'MATCH') {
    return {
      ...base,
      // La colonne de gauche garde son ordre : c'est elle qu'on lit.
      answers: [...etape.answers]
        .sort((a, b) => a.position - b.position)
        .map(nue),
      // La colonne de droite est melangee, et detachee de ses lignes.
      droites: melanger(
        etape.answers
          .map((r) => (r.paire ?? '').trim())
          .filter((mot) => mot !== ''),
        tirage,
      ),
    }
  }

  // `QA` et `TF` : l'ordre des reponses est celui que le professeur a saisi.
  return {
    ...base,
    answers: [...etape.answers]
      .sort((a, b) => a.position - b.position)
      .map(nue),
  }
}

/** Un quiz tel que `quiz_a_passer` le rend. */
export interface QuizBrut {
  readonly kind?: string | null
  readonly steps?: readonly EtapeBrute[]
}

/**
 * Le quiz entier, mis en forme pour un client.
 *
 * Un `kind` inconnu est traite comme `QA` : c'est le defaut de la colonne, et
 * se tromper vers « montrer une liste de reponses » ne divulgue rien — alors
 * que se tromper vers `ORDER` servirait une liste non melangee.
 */
export function quizServi<T extends QuizBrut>(
  quiz: T,
  tirage: Tirage = tirageParDefaut,
): Omit<T, 'steps'> & { steps: EtapeServie[] } {
  const forme = formeDe(quiz.kind)
  return {
    ...quiz,
    steps: (quiz.steps ?? []).map((etape) => etapeServie(forme, etape, tirage)),
  }
}

/** Le code lu en base, ramene a l'une des quatre formes. */
export function formeDe(code: string | null | undefined): FormeDeQuiz {
  return FORMES.includes(code as FormeDeQuiz) ? (code as FormeDeQuiz) : 'QA'
}

/** Une reponse telle qu'un professeur l'envoie a l'enregistrement. */
export interface ReponseSaisie {
  readonly libelle: string
  readonly correcte?: boolean
  readonly paire?: string
}

/**
 * La saisie tient-elle debout pour ce type ?
 *
 * Rend `null` quand tout va bien, sinon la phrase a afficher. Les contraintes
 * de la base refusent deja les cas grossiers, mais elles rendent un message
 * qui ne parle pas francais, et il arrive apres que le professeur a appuye
 * sur « Continuer ».
 */
export function refusDeLaSaisie(
  forme: FormeDeQuiz,
  reponses: readonly ReponseSaisie[],
): string | null {
  if (reponses.length < 2) {
    return 'Il faut au moins deux réponses.'
  }

  if (forme === 'TF') {
    if (reponses.length !== 2) {
      return 'Un vrai ou faux a deux réponses, pas plus.'
    }
    if (reponses.filter((r) => r.correcte).length !== 1) {
      return 'Dis laquelle des deux est vraie.'
    }
    return null
  }

  if (forme === 'ORDER') {
    // L'ordre de saisie est la bonne reponse : il n'y a rien a cocher, et
    // cocher quelque chose voudrait dire que l'ordre ne suffit pas.
    if (reponses.some((r) => r.correcte)) {
      return 'Ici, c’est l’ordre de saisie qui fait la réponse : rien à cocher.'
    }
    return null
  }

  if (forme === 'MATCH') {
    if (reponses.some((r) => !(r.paire ?? '').trim())) {
      return 'Chaque mot attend son vis-a-vis.'
    }
    /*
     * Deux vis-a-vis identiques rendraient la correction fausse : elle
     * compare des mots, pas des identifiants — parce que rendre
     * l'identifiant du vis-a-vis donnerait l'appariement. Deux « 1789 » dans
     * la colonne de droite, et l'eleve a raison des deux cotes.
     */
    const mots = reponses.map((r) => (r.paire ?? '').trim().toLowerCase())
    if (new Set(mots).size !== mots.length) {
      return 'Deux vis-a-vis identiques : la correction ne saurait pas les departager.'
    }
    return null
  }

  // `QA` : au moins une reponse vraie, sinon l'etape est impassable.
  if (!reponses.some((r) => r.correcte)) {
    return 'Cochez au moins une réponse vraie.'
  }
  return null
}
