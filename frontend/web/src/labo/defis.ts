import {
  ASTRES,
  discriminant,
  dureeDeChute,
  estEquilibree,
  HAUTEURS,
  intensiteMilliamperes,
  nombre,
  R2,
  racines,
  REACTIONS,
  RESISTANCES_R1,
  sommet,
  TENSIONS,
  tensionR1,
  vitesseFinale,
  type EtatFonction,
  type EtatOhm,
  type IdDAstre,
} from './calculs'

/**
 * Les défis des labos : cinq par labo et par jour (21/12, demande du
 * propriétaire : « au moins cinq tests uniques par jour »).
 *
 * Chaque labo a des modèles de consignes, déclinés sur toutes les valeurs
 * que ses réglages permettent d'atteindre : une consigne tirée est donc
 * toujours réalisable (`defis.test.ts` le vérifie sur soixante jours, en
 * essayant tous les réglages). Le tirage dépend de la date seule : le même
 * jour, tout le monde a les mêmes défis, et l'on peut en parler en classe.
 *
 * L'identifiant d'un défi est « AAAA-MM-JJ-k » (k de 0 à 4) : c'est tout ce
 * que le serveur vérifie avant de créditer les points (`backend/api/_lib/labo.ts`).
 */
export type IdDeLabo =
  | 'ohm'
  | 'fonctions'
  | 'chimie'
  | 'chute'
  // Le 23/12, lot 1 : chacun dans son fichier, sous `labos/`.
  | 'droites'
  | 'tangente'
  | 'projectile'
  // Lot 2.
  | 'ph'
  | 'pile'
  | 'optique'
  // Lot 3.
  | 'triangle'
  | 'balance'
  | 'stats'
  // Lot 4.
  | 'complexes'
  | 'genetique'
  | 'phrase'

/**
 * Le réglage sur lequel un labo s'ouvre (24/12) : le premier de la liste qui
 * ne réussit aucun défi du jour.
 *
 * La pile zinc-cuivre donne 1,10 V, et « Montez une pile de 1,10 V » est un
 * défi : le labo s'ouvrait sur un défi déjà gagné, dix points sans un geste.
 * Quand aucun réglage n'est neutre pour toutes les consignes (la tangente, le
 * pH), on choisit selon les cinq défis du jour.
 */
export function ouverture<E>(defis: { reussi: (etat: E) => boolean }[], essais: readonly E[]): E {
  return essais.find((e) => !defis.some((defi) => defi.reussi(e))) ?? essais[0]!
}

/** Les ouvertures du labo des fonctions, de la plus attendue à la moins attendue. */
export const OUVERTURES_FONCTIONS: readonly EtatFonction[] = [
  { forme: 'affine', a: 1, b: 1, c: 0 },
  { forme: 'affine', a: 1, b: 0, c: 0 },
  { forme: 'affine', a: 2, b: 1, c: 0 },
  { forme: 'affine', a: 0.5, b: 2, c: 0 },
  { forme: 'affine', a: -1, b: 1, c: 0 },
  { forme: 'affine', a: 1.5, b: -1, c: 0 },
  { forme: 'affine', a: -0.5, b: 3, c: 0 },
  { forme: 'affine', a: 2.5, b: -2, c: 0 },
]

export interface Defi<E> {
  id: string
  consigne: string
  /** Ce que dit la chouette : un indice, pas la réponse. */
  indice: string
  reussi: (etat: E) => boolean
  /** Pour la chimie : la réaction du défi, que le labo ouvre de lui-même. */
  cible?: string
}

export interface EtatChimie {
  reaction: string
  coefs: number[]
}

export interface EtatChute {
  hauteur: number
  astre: IdDAstre
  /** La bille est arrivée en bas, pour ces réglages-là. */
  arrivee: boolean
}

/**
 * Les matières du menu des labos, dans l'ordre des onglets (23/12).
 *
 * Quatre labos tenaient sur une rangée de quatre boutons. À seize, le menu a
 * deux étages : la matière, puis ses laboratoires.
 */
export type IdDeMatiere = 'physique' | 'maths' | 'chimie' | 'biologie' | 'langues'

export const MATIERES_DU_LABO: { id: IdDeMatiere; nom: string }[] = [
  { id: 'physique', nom: 'Physique' },
  { id: 'maths', nom: 'Maths' },
  { id: 'chimie', nom: 'Chimie' },
  { id: 'biologie', nom: 'Biologie' },
  { id: 'langues', nom: 'Langues' },
]

export interface Labo {
  id: IdDeLabo
  matiere: IdDeMatiere
  /** Le nom sur sa pastille : court, pour tenir à trois sur un téléphone. */
  court: string
  sujet: string
  /**
   * Où il se place dans le programme enregistré (`seed_curriculum.sql`).
   * « BEPC » et « BAC » ne s'écrivent que pour un chapitre de 10e année ou de
   * Terminale qui y figure ; ailleurs, le cycle seul.
   */
  programme: string
}

/** Dans l'ordre du menu : par matière, puis du plus simple au plus avancé. */
export const LABOS: Labo[] = [
  { id: 'ohm', matiere: 'physique', court: 'Loi d’Ohm', sujet: 'La loi d’Ohm', programme: 'Lycée · électricité' },
  { id: 'chute', matiere: 'physique', court: 'Chute libre', sujet: 'La chute libre', programme: 'BEPC et lycée · mécanique' },
  { id: 'projectile', matiere: 'physique', court: 'Projectile', sujet: 'Le tir d’un projectile', programme: 'Lycée · mécanique' },
  { id: 'optique', matiere: 'physique', court: 'Lentille', sujet: 'La lentille convergente', programme: 'BEPC · optique géométrique' },
  { id: 'fonctions', matiere: 'maths', court: 'Fonctions', sujet: 'Les fonctions', programme: 'BEPC et lycée · applications affines, second degré' },
  { id: 'droites', matiere: 'maths', court: 'Droites', sujet: 'Droites et vecteurs', programme: 'BEPC · droites, coordonnées de vecteurs' },
  { id: 'triangle', matiere: 'maths', court: 'Triangle', sujet: 'Le triangle rectangle', programme: 'BEPC · trigonométrie' },
  { id: 'balance', matiere: 'maths', court: 'Balance', sujet: 'La balance des équations', programme: 'BEPC · équations' },
  { id: 'stats', matiere: 'maths', court: 'Statistiques', sujet: 'Les notes de la classe', programme: 'BEPC · statistiques' },
  { id: 'tangente', matiere: 'maths', court: 'Tangente', sujet: 'Tangente et dérivée', programme: 'BAC · analyse, dérivation' },
  { id: 'complexes', matiere: 'maths', court: 'Complexes', sujet: 'Le plan complexe', programme: 'BAC · nombres complexes' },
  { id: 'chimie', matiere: 'chimie', court: 'Équations', sujet: 'Équilibrer une équation', programme: 'BEPC et lycée · transformations chimiques' },
  { id: 'ph', matiere: 'chimie', court: 'Le pH', sujet: 'Acide ou base : le pH', programme: 'BEPC · acidité et basicité' },
  { id: 'pile', matiere: 'chimie', court: 'Pile', sujet: 'La pile électrochimique', programme: 'BEPC · pile Daniell, oxydoréduction' },
  { id: 'genetique', matiere: 'biologie', court: 'Croisements', sujet: 'Les croisements', programme: 'BAC · génétique, monohybridisme' },
  { id: 'phrase', matiere: 'langues', court: 'Phrases', sujet: 'La phrase en morceaux', programme: 'BEPC · grammaire, français et anglais' },
]

/** Les matières qui ont au moins un labo, dans l'ordre du menu. */
export const matieresOuvertes = () => MATIERES_DU_LABO.filter((m) => LABOS.some((l) => l.matiere === m.id))

export const DEFIS_PAR_JOUR = 5

/** Un modèle de défi, avant tirage : son genre limite les répétitions. */
export interface Candidat<E> {
  genre: string
  consigne: string
  indice: string
  reussi: (etat: E) => boolean
  cible?: string
  /** Un genre trop simple, ou trop peu fourni, pour revenir deux fois le même jour. */
  seul?: boolean
}

export const proche = (x: number, y: number, ecart: number) => Math.abs(x - y) < ecart
export const signe = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0)
export const unique = (valeurs: number[], decimales: number) => {
  const vues = new Map<string, number>()
  for (const v of valeurs) vues.set(v.toFixed(decimales), v)
  return [...vues.values()]
}

/* --- 1. Électricité ------------------------------------------------------ */

function candidatsOhm(): Candidat<EtatOhm>[] {
  const reglages = TENSIONS.flatMap((tension) =>
    RESISTANCES_R1.map((r1) => ({ tension, r1, ferme: true }) as EtatOhm),
  )
  const intensites = unique(reglages.map(intensiteMilliamperes), 1)
  const tensions = unique(reglages.map(tensionR1), 2)
  const max = Math.max(...intensites)
  const min = Math.min(...intensites)
  const loi = `I = U ÷ (R₁ + R₂), avec R₂ = ${R2} Ω.`
  return [
    ...intensites.map((cible) => ({
      genre: 'intensite',
      consigne: `Réglez le circuit pour obtenir ${nombre(cible)} mA.`,
      indice: loi,
      reussi: (e: EtatOhm) => e.ferme && proche(intensiteMilliamperes(e), cible, 0.05),
    })),
    ...tensions.map((cible) => ({
      genre: 'tension-r1',
      consigne: `Obtenez ${nombre(cible, 2)} V aux bornes de R₁.`,
      indice: 'U₁ = R₁ × I : la tension du générateur se partage entre R₁ et R₂.',
      reussi: (e: EtatOhm) => e.ferme && proche(tensionR1(e), cible, 0.005),
    })),
    ...reglages.map((r) => {
      const cible = intensiteMilliamperes(r)
      return {
        genre: 'avec-tension',
        consigne: `Avec un générateur de ${nombre(r.tension)} V, obtenez ${nombre(cible)} mA.`,
        indice: `Il faut R₁ + R₂ = U ÷ I : cherchez R₁.`,
        reussi: (e: EtatOhm) =>
          e.ferme && e.tension === r.tension && proche(intensiteMilliamperes(e), cible, 0.05),
      }
    }),
    {
      genre: 'extreme',
      consigne: 'Trouvez le réglage qui donne le courant le plus fort.',
      indice: 'La plus grande tension, et la plus petite résistance.',
      reussi: (e: EtatOhm) => e.ferme && proche(intensiteMilliamperes(e), max, 0.01),
    },
    {
      genre: 'extreme',
      consigne: 'Trouvez le réglage qui donne le courant le plus faible, lampe allumée.',
      indice: 'La plus petite tension, et la plus grande résistance.',
      reussi: (e: EtatOhm) => e.ferme && proche(intensiteMilliamperes(e), min, 0.01),
    },
  ]
}

/* --- 2. Maths ------------------------------------------------------------ */

export const ecrireNombre = (x: number) => nombre(x, 2).replace('-', '−')

function candidatsFonctions(): Candidat<EtatFonction>[] {
  const liste: Candidat<EtatFonction>[] = []
  const pentes = [-3, -2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 3]
  for (const a of pentes) {
    for (const b of [-4, -2, -1, 0, 1, 2, 3, 5]) {
      liste.push({
        genre: 'pente',
        consigne: `Tracez la droite de coefficient directeur ${ecrireNombre(a)} qui coupe l’axe des ordonnées en ${ecrireNombre(b)}.`,
        indice: 'Dans y = ax + b, le coefficient directeur est a ; l’ordonnée à l’origine est b.',
        reussi: (e) => e.forme === 'affine' && e.a === a && e.b === b,
      })
    }
  }
  for (const x0 of [-4, -3, -2, -1, 1, 2, 3, 4]) {
    liste.push({
      genre: 'racine-affine',
      consigne: `Tracez une droite qui coupe l’axe des abscisses en x = ${ecrireNombre(x0)}.`,
      indice: 'La droite coupe l’axe quand ax + b = 0, soit x = −b ÷ a.',
      reussi: (e) => e.forme === 'affine' && e.a !== 0 && proche(-e.b / e.a, x0, 1e-9),
    })
  }
  for (const x of [-2, -1, 1, 2]) {
    for (const y of [-3, -1, 2, 3]) {
      for (const sens of [1, -1]) {
        liste.push({
          genre: 'point',
          consigne: `Tracez une droite ${sens > 0 ? 'croissante' : 'décroissante'} qui passe par le point (${ecrireNombre(x)} ; ${ecrireNombre(y)}).`,
          indice: 'Remplacez x et y par les coordonnées du point dans y = ax + b.',
          reussi: (e) => e.forme === 'affine' && signe(e.a) === sens && proche(e.a * x + e.b, y, 1e-9),
        })
      }
    }
  }
  for (let r1 = -3; r1 <= 3; r1++) {
    for (let r2 = r1 + 1; r2 <= 3; r2++) {
      if (Math.abs(r1 * r2) > 6) continue
      liste.push({
        genre: 'racines',
        consigne: `Tracez une parabole qui coupe l’axe des abscisses en x = ${ecrireNombre(r1)} et en x = ${ecrireNombre(r2)}.`,
        indice: 'Avec a = 1 : f(x) = (x − r₁)(x − r₂). Développez pour trouver b et c.',
        reussi: (e) => {
          if (e.forme !== 'second-degre' || e.a === 0) return false
          const r = racines(e)
          return r.length === 2 && proche(r[0]!, r1, 1e-9) && proche(r[1]!, r2, 1e-9)
        },
      })
    }
  }
  for (let h = -3; h <= 3; h++) {
    for (const k of [-3, -2, -1, 0, 1, 2, 3]) {
      for (const sens of [1, -1]) {
        // Avec a = ±1 : b = −2ah et c = ah² + k doivent tenir dans les curseurs.
        const c = sens * h * h + k
        if (Math.abs(c) > 6) continue
        liste.push({
          genre: 'sommet',
          consigne: `Tracez une parabole tournée vers le ${sens > 0 ? 'haut' : 'bas'} de sommet (${ecrireNombre(h)} ; ${ecrireNombre(k)}).`,
          indice: 'Le sommet est en x = −b ÷ (2a) ; sa hauteur est f de ce x.',
          reussi: (e) => {
            const s = sommet(e)
            return e.forme === 'second-degre' && signe(e.a) === sens && s !== null
              && proche(s.x, h, 1e-9) && proche(s.y, k, 1e-9)
          },
        })
      }
    }
  }
  for (const x0 of [-2, -1, 0, 1, 2]) {
    liste.push({
      genre: 'double',
      consigne: `Tracez une parabole qui touche l’axe des abscisses en un seul point : x = ${ecrireNombre(x0)}.`,
      indice: 'Une seule racine quand Δ = b² − 4ac = 0.',
      reussi: (e) => e.forme === 'second-degre' && e.a !== 0 && discriminant(e) === 0
        && proche(racines(e)[0] ?? NaN, x0, 1e-9),
    })
  }
  liste.push(
    {
      genre: 'forme',
      consigne: 'Tracez une parabole tournée vers le bas qui ne coupe pas l’axe des abscisses.',
      indice: 'Tournée vers le bas : a < 0. Aucune racine : Δ < 0.',
      reussi: (e) => e.forme === 'second-degre' && e.a < 0 && discriminant(e) < 0,
    },
    {
      genre: 'forme',
      consigne: 'Tracez une parabole tournée vers le haut qui ne coupe pas l’axe des abscisses.',
      indice: 'Tournée vers le haut : a > 0. Aucune racine : Δ < 0.',
      reussi: (e) => e.forme === 'second-degre' && e.a > 0 && discriminant(e) < 0,
    },
    {
      genre: 'forme',
      consigne: 'Tracez une parabole tournée vers le bas qui coupe deux fois l’axe des abscisses.',
      indice: 'Tournée vers le bas : a < 0. Deux racines : Δ > 0.',
      reussi: (e) => e.forme === 'second-degre' && e.a < 0 && discriminant(e) > 0,
    },
  )
  return liste
}

/* --- 3. Chimie ----------------------------------------------------------- */

function candidatsChimie(): Candidat<EtatChimie>[] {
  return REACTIONS.map((r) => ({
    genre: r.id,
    consigne: `Équilibrez ${r.nom.charAt(0).toLowerCase()}${r.nom.slice(1)}.`,
    indice: r.indice,
    cible: r.id,
    reussi: (e: EtatChimie) => e.reaction === r.id && estEquilibree(r, e.coefs),
  }))
}

/* --- 4. Physique --------------------------------------------------------- */

const NOMS: Record<IdDAstre, string> = {
  terre: 'sur Terre',
  lune: 'sur la Lune',
  mars: 'sur Mars',
  venus: 'sur Vénus',
  jupiter: 'sur Jupiter',
  saturne: 'sur Saturne',
}

function candidatsChute(): Candidat<EtatChute>[] {
  const liste: Candidat<EtatChute>[] = []
  const reglages = ASTRES.flatMap((a) => HAUTEURS.map((h) => ({ astre: a.id, g: a.g, h })))
  for (const { astre, g, h } of reglages) {
    liste.push({
      genre: 'lacher',
      consigne: `Lâchez la bille de ${h} m ${NOMS[astre]}.`,
      indice: 'Choisissez la hauteur et l’astre, puis lâchez la bille.',
      reussi: (e) => e.arrivee && e.astre === astre && e.hauteur === h,
    })
    const t = Math.round(dureeDeChute(h, g) * 10) / 10
    liste.push({
      genre: 'duree',
      consigne: `${NOMS[astre].charAt(0).toUpperCase()}${NOMS[astre].slice(1)}, trouvez la hauteur d’où la chute dure ${nombre(t)} s.`,
      indice: `h = ½ g t², avec g = ${nombre(g)} m/s².`,
      reussi: (e) => e.arrivee && e.astre === astre && proche(dureeDeChute(e.hauteur, g), t, 0.051),
    })
  }
  for (const h of HAUTEURS) {
    // Une vitesse qu'un seul astre donne depuis cette hauteur.
    for (const a of ASTRES) {
      const v = Math.round(vitesseFinale(h, a.g) * 10) / 10
      liste.push({
        genre: 'vitesse',
        consigne: `Depuis ${h} m, trouvez l’astre où la bille arrive à ${nombre(v)} m/s.`,
        indice: 'v = g × t : plus g est grand, plus la bille arrive vite.',
        reussi: (e) => e.arrivee && e.hauteur === h
          && proche(vitesseFinale(h, ASTRES.find((x) => x.id === e.astre)!.g), v, 0.051),
      })
    }
  }
  for (const kmh of [30, 50, 80, 100, 120]) {
    liste.push({
      genre: 'plus-vite',
      consigne: `Faites arriver la bille à plus de ${kmh} km/h.`,
      indice: 'Montez plus haut, ou choisissez un astre où g est plus grand.',
      reussi: (e) => e.arrivee
        && vitesseFinale(e.hauteur, ASTRES.find((x) => x.id === e.astre)!.g) * 3.6 > kmh,
    })
  }
  for (const s of [3, 4, 6, 8]) {
    liste.push({
      genre: 'plus-long',
      consigne: `Faites durer la chute plus de ${s} secondes.`,
      indice: 'Sur la Lune, g vaut 1,6 m/s² : la chute dure bien plus longtemps.',
      reussi: (e) => e.arrivee && dureeDeChute(e.hauteur, ASTRES.find((x) => x.id === e.astre)!.g) > s,
    })
  }
  return liste
}

/* --- Le tirage du jour --------------------------------------------------- */

/** Un générateur pseudo-aléatoire à graine (mulberry32). */
function hasard(graine: number) {
  let a = graine >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function graineDe(texte: string): number {
  let h = 2166136261
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Les genres trop simples, ou trop peu nombreux, pour revenir deux fois le même jour. */
const UN_SEUL_PAR_JOUR = new Set(['lacher', 'extreme', 'forme', 'double'])

/** Le rang du jour depuis le 1er janvier 1970 : « 2026-12-21 » → 20808. */
const rangDuJour = (jour: string) => Math.floor(Date.parse(`${jour}T00:00:00Z`) / 86_400_000)

/**
 * Cinq défis variés par jour, sans redite dans un cycle.
 *
 * Les jours vont par cycles (sept jours au plus). Pour un cycle, les
 * consignes sont mélangées une fois, puis réparties sur ses jours : cinq
 * par jour, deux du même genre au plus. Aucune consigne ne revient donc
 * dans le cycle ; la chimie, qui n'a que quatorze réactions, a des cycles
 * de deux jours.
 */
export function tirer<E>(jour: string, labo: IdDeLabo, candidats: Candidat<E>[]): Defi<E>[] {
  // Les labos du 23/12 disent eux-mêmes quels genres ne reviennent pas (`seul`).
  const seuls = new Set(candidats.filter((c) => c.seul).map((c) => c.genre))
  const plafond = (genre: string) => (UN_SEUL_PAR_JOUR.has(genre) || seuls.has(genre) ? 1 : 2)
  // Le plus long cycle que les genres permettent de remplir.
  const parGenre = new Map<string, number>()
  for (const c of candidats) parGenre.set(c.genre, (parGenre.get(c.genre) ?? 0) + 1)
  let duree = 1
  for (let d = 7; d >= 1; d--) {
    let places = 0
    for (const [genre, n] of parGenre) places += Math.min(n, plafond(genre) * d)
    if (places >= DEFIS_PAR_JOUR * d) {
      duree = d
      break
    }
  }
  const rang = rangDuJour(jour)
  const cycle = Math.floor(rang / duree)
  const jourDuCycle = rang - cycle * duree

  const alea = hasard(graineDe(`${labo}:${cycle}`))
  const melange = [...candidats]
  for (let i = melange.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1))
    ;[melange[i], melange[j]] = [melange[j]!, melange[i]!]
  }

  const jours: Candidat<E>[][] = Array.from({ length: duree }, () => [])
  const vues = new Set<string>()
  const restes: Candidat<E>[] = []
  for (const c of melange) {
    if (vues.has(c.consigne)) continue
    const libre = jours.find(
      (liste) => liste.length < DEFIS_PAR_JOUR
        && liste.filter((x) => x.genre === c.genre).length < plafond(c.genre),
    )
    if (libre) {
      libre.push(c)
      vues.add(c.consigne)
    } else {
      restes.push(c)
    }
  }
  // Un jour resté court (rare) se complète sans la règle des genres.
  for (const liste of jours) {
    while (liste.length < DEFIS_PAR_JOUR && restes.length > 0) liste.push(restes.shift()!)
  }

  return jours[jourDuCycle]!.map((c, k) => ({
    id: `${jour}-${k}`,
    consigne: c.consigne,
    indice: c.indice,
    reussi: c.reussi,
    ...(c.cible ? { cible: c.cible } : {}),
  }))
}

export interface DefisDuJour {
  ohm: Defi<EtatOhm>[]
  fonctions: Defi<EtatFonction>[]
  chimie: Defi<EtatChimie>[]
  chute: Defi<EtatChute>[]
}

/** Les cinq défis de chaque labo pour ce jour (« AAAA-MM-JJ »). */
export function defisDuJour(jour: string): DefisDuJour {
  return {
    ohm: tirer(jour, 'ohm', candidatsOhm()),
    fonctions: tirer(jour, 'fonctions', candidatsFonctions()),
    chimie: tirer(jour, 'chimie', candidatsChimie()),
    chute: tirer(jour, 'chute', candidatsChute()),
  }
}

/** « AAAA-MM-JJ » à l'heure du téléphone. */
export const jourLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
