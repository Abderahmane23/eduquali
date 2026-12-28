import { type Candidat } from '../defis'

/**
 * La phrase en morceaux (23/12, lot 4). Programme de 10e année : « Grammaire »,
 * en français et en anglais.
 *
 * Une phrase est découpée en groupes de mots, mélangés. On les repose dans
 * l'ordre ; la règle qui fixe cet ordre est la leçon.
 *
 * Chaque phrase n'a qu'un ordre possible : la majuscule dit le début, la
 * ponctuation la fin, et aucun groupe ne peut se déplacer (pas de
 * complément de temps ou de lieu qui irait aussi bien en tête).
 */
export type Langue = 'fr' | 'en'

/** L'espace insécable du français : devant « ? », et dans les guillemets. */
const I = '\u00a0'

export const LANGUES: Record<Langue, string> = { fr: 'Français', en: 'Anglais' }

const minuscule = (texte: string) => texte.charAt(0).toLowerCase() + texte.slice(1)

export interface Point {
  id: string
  langue: Langue
  /** Le point de grammaire : le grand titre du labo. */
  nom: string
  regle: string
}

export const POINTS: readonly Point[] = [
  {
    id: 'fr-negation',
    langue: 'fr',
    nom: 'La négation',
    regle: '« ne » se place avant le verbe conjugué ou l’auxiliaire ; « pas », « plus » ou « jamais » juste après.',
  },
  {
    id: 'fr-passif',
    langue: 'fr',
    nom: 'La voix passive',
    regle: 'Sujet, puis « être » conjugué, puis le participe passé accordé, puis « par » et celui qui fait l’action.',
  },
  {
    id: 'fr-question',
    langue: 'fr',
    nom: 'L’interrogation',
    regle: 'Mot interrogatif, puis le sujet, puis le verbe et le pronom qui reprend le sujet. Ou « est-ce que », puis le sujet et le verbe.',
  },
  {
    id: 'fr-relative',
    langue: 'fr',
    nom: 'La proposition relative',
    regle: 'La relative suit tout de suite le nom qu’elle complète ; le verbe principal vient après elle.',
  },
  {
    id: 'fr-pronom',
    langue: 'fr',
    nom: 'La place des pronoms',
    regle: 'Les pronoms compléments se placent avant le verbe ou l’auxiliaire : « me, nous, vous » d’abord, puis « le, la, les », puis « lui, leur ».',
  },
  {
    id: 'en-question',
    langue: 'en',
    nom: 'La question',
    regle: 'Mot interrogatif, puis l’auxiliaire (do, does, did, are), puis le sujet, puis le verbe.',
  },
  {
    id: 'en-adverbe',
    langue: 'en',
    nom: 'L’adverbe de fréquence',
    regle: '« always », « never », « often » se placent avant le verbe, mais après « be ».',
  },
  {
    id: 'en-negation',
    langue: 'en',
    nom: 'La négation',
    regle: 'Sujet, puis l’auxiliaire (do, does, did, have), puis « not », puis le verbe.',
  },
  {
    id: 'en-passif',
    langue: 'en',
    nom: 'La voix passive',
    regle: 'Sujet, puis « be » conjugué, puis le participe passé ; « by » introduit celui qui fait l’action.',
  },
  {
    id: 'en-comparatif',
    langue: 'en',
    nom: 'Le comparatif',
    regle: 'Adjectif court + « -er », ou « more » + adjectif long ; puis « than » et ce à quoi on compare.',
  },
]

export interface Phrase {
  id: string
  point: string
  /** Les groupes de mots, dans l'ordre de la phrase. */
  morceaux: readonly string[]
}

const BRUTES: Record<string, readonly (readonly string[])[]> = {
  'fr-negation': [
    ['Les élèves', 'n’ont', 'pas encore', 'fini', 'leur devoir.'],
    ['Mon frère', 'ne veut', 'plus', 'jouer', 'au ballon.'],
    ['Nous', 'n’avons', 'jamais', 'vu', 'la mer.'],
  ],
  'fr-passif': [
    ['Le champ', 'est', 'cultivé', 'par', 'les paysans.'],
    ['La lettre', 'a été', 'écrite', 'par', 'ma sœur.'],
    ['Les mangues', 'seront', 'vendues', 'par', 'les marchandes.'],
  ],
  'fr-question': [
    ['Pourquoi', 'la rivière', 'déborde-t-elle', `chaque année${I}?`],
    ['À quelle heure', 'le match', 'commence-t-il', `ce soir${I}?`],
    ['Est-ce que', 'vous', 'avez', 'compris', `la leçon${I}?`],
  ],
  'fr-relative': [
    // « vous », et non « tu » : le produit ne tutoie personne, même dans un exemple.
    ['Le livre', 'que', 'vous m’avez prêté', 'est', 'passionnant.'],
    ['La femme', 'qui vend', 'du pain', 'habite', 'ici.'],
    ['Le village', 'où', 'je suis né', 'se trouve', 'près de Kindia.'],
  ],
  'fr-pronom': [
    ['Je', 'le', 'lui', 'ai', 'donné', 'hier.'],
    ['Elle', 'nous', 'les', 'a', 'montrés.'],
    ['Ne', 'me', 'le', 'dites', 'pas.'],
  ],
  'en-question': [
    ['Where', 'does', 'your brother', 'work', 'now?'],
    ['What', 'did', 'you', 'eat', 'this morning?'],
    ['Why', 'are', 'the children', 'laughing', 'so loudly?'],
  ],
  'en-adverbe': [
    ['She', 'always', 'walks', 'to school', 'with her friends.'],
    ['My father', 'never', 'drinks', 'coffee', 'at night.'],
    ['We', 'are', 'often', 'late', 'on Mondays.'],
  ],
  'en-negation': [
    ['They', 'did', 'not', 'finish', 'their homework.'],
    ['My sister', 'does', 'not', 'like', 'fish.'],
    ['We', 'have', 'not', 'seen', 'him', 'today.'],
  ],
  'en-passif': [
    ['The bridge', 'was', 'built', 'by', 'the villagers.'],
    ['English', 'is', 'spoken', 'in', 'many countries.'],
    ['The letters', 'were', 'sent', 'by', 'the teacher.'],
  ],
  'en-comparatif': [
    ['This river', 'is', 'longer', 'than', 'that one.'],
    ['My bag', 'is', 'heavier', 'than', 'yours.'],
    ['Gold', 'is', 'more expensive', 'than', 'iron.'],
  ],
}

export const PHRASES: readonly Phrase[] = POINTS.flatMap((p) =>
  (BRUTES[p.id] ?? []).map((morceaux, i) => ({ id: `${p.id}-${i + 1}`, point: p.id, morceaux })),
)

export const phraseDe = (id: string) => PHRASES.find((p) => p.id === id) ?? PHRASES[0]!
export const pointDe = (phrase: Phrase) => POINTS.find((p) => p.id === phrase.point) ?? POINTS[0]!

export interface EtatPhrase {
  phrase: string
  /** Les rangs des morceaux posés, dans l'ordre où ils l'ont été. */
  poses: number[]
}

export const depart = (id: string): EtatPhrase => ({ phrase: phraseDe(id).id, poses: [] })

/**
 * L'ordre où les morceaux s'offrent : toujours le même pour une phrase, et
 * jamais celui de la phrase. Un tirage au sort à chaque ouverture ferait
 * changer l'écran sous les yeux de l'élève qui revient.
 */
export function melange(phrase: Phrase): number[] {
  let graine = 0
  for (const lettre of phrase.id) graine = (graine * 31 + lettre.charCodeAt(0)) >>> 0
  const rangs = phrase.morceaux.map((_, i) => i)
  for (let i = rangs.length - 1; i > 0; i--) {
    graine = (graine * 1664525 + 1013904223) >>> 0
    const j = graine % (i + 1)
    ;[rangs[i], rangs[j]] = [rangs[j]!, rangs[i]!]
  }
  // Le hasard a rendu la phrase telle quelle : on décale tout d'un cran.
  if (rangs.every((r, i) => r === i)) rangs.push(rangs.shift()!)
  return rangs
}

/** Les morceaux encore à poser, dans l'ordre du mélange. */
export const restants = (e: EtatPhrase) => melange(phraseDe(e.phrase)).filter((i) => !e.poses.includes(i))

export function poser(e: EtatPhrase, rang: number): EtatPhrase {
  const n = phraseDe(e.phrase).morceaux.length
  if (rang < 0 || rang >= n || e.poses.includes(rang)) return e
  return { ...e, poses: [...e.poses, rang] }
}

export const retirer = (e: EtatPhrase, rang: number): EtatPhrase =>
  e.poses.includes(rang) ? { ...e, poses: e.poses.filter((i) => i !== rang) } : e

export const complete = (e: EtatPhrase) => e.poses.length === phraseDe(e.phrase).morceaux.length

/** Combien de morceaux posés ne sont pas à leur place. On compare les mots, pas les rangs. */
export function malPlaces(e: EtatPhrase): number {
  const morceaux = phraseDe(e.phrase).morceaux
  return e.poses.filter((rang, place) => morceaux[rang] !== morceaux[place]).length
}

export const juste = (e: EtatPhrase) => complete(e) && malPlaces(e) === 0

/** La phrase telle qu'elle est posée. */
export const ecrire = (e: EtatPhrase) => {
  const morceaux = phraseDe(e.phrase).morceaux
  return e.poses.map((i) => morceaux[i]).join(' ')
}

/** La phrase juste, en entier. */
export const entiere = (phrase: Phrase) => phrase.morceaux.join(' ')

/** Résout en posant les morceaux dans l'ordre : sert aux épreuves. */
export function resoudre(id: string): EtatPhrase {
  let etat = depart(id)
  phraseDe(id).morceaux.forEach((_, i) => {
    etat = poser(etat, i)
  })
  return etat
}

/**
 * Les défis d'une seule langue (28/12) : « Langues : ajouter le choix de la
 * langue ». Des fonctions stables, pour que le tirage du jour ne se refasse
 * qu'au changement de langue.
 */
export const CANDIDATS_PAR_LANGUE: Record<Langue, () => Candidat<EtatPhrase>[]> = {
  fr: () => candidatsPhrase().filter((c) => c.cible?.startsWith('fr-')),
  en: () => candidatsPhrase().filter((c) => c.cible?.startsWith('en-')),
}

export function candidatsPhrase(): Candidat<EtatPhrase>[] {
  return PHRASES.map((p) => {
    const point = pointDe(p)
    return {
      genre: point.id,
      consigne: `${LANGUES[point.langue]}, ${minuscule(point.nom)} : remettez en ordre la phrase qui commence par «${I}${p.morceaux[0]}${I}».`,
      indice: point.regle,
      cible: p.id,
      reussi: (e: EtatPhrase) => e.phrase === p.id && juste(e),
    }
  })
}
