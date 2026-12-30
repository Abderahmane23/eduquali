/**
 * Ce qu'un compte a le droit de faire, et combien de fois.
 *
 * --- Ce qui change par rapport aux credits puis aux formules -------------
 *
 * Le modele precedent repondait par oui ou par non : une fonction etait
 * ouverte ou fermee selon la formule. Il ne savait pas dire « deux directs
 * par mois ». Or c'est exactement ce qui est vendu desormais, et une limite
 * qu'on ne sait pas compter est une limite qu'on n'applique pas.
 *
 * Ce module decrit donc des **quotas par periode**. Il ne compte rien
 * lui-meme : il dit ce qui est permis, et l'appelant fournit ce qui a deja
 * ete consomme. C'est ce qui le rend verifiable sans base de donnees.
 *
 * --- Les quatre etats ----------------------------------------------------
 *
 *   * **l'essai** — soixante jours, tout ouvert, l'assistant compris ;
 *   * **le gratuit** — ce qui reste apres l'essai : trois questions par jour,
 *     un direct par quinzaine, un cours enregistre par mois ;
 *   * **Decouverte**, 50 000 GNF — quatre cours et deux directs par mois ;
 *   * **Illimite**, 200 000 GNF — cours et directs sans limite, assistant
 *     sans limite, questions pendant les directs, exercices corriges.
 *
 * L'essai n'est pas un quatrieme code de formule : c'est l'etat d'un compte
 * `FREE` de moins de sept jours. Ajouter un code aurait demande de migrer
 * les comptes existants et de tenir une valeur de plus dans la base, les
 * politiques RLS et les deux clients — pour une information que la date de
 * creation porte deja.
 *
 * --- Ce que ce module ne fait pas ---------------------------------------
 *
 * Il n'encaisse rien. Les prix sont ecrits ici parce qu'un ecran doit
 * pouvoir les afficher, mais aucun paiement n'est branche : `payments` n'est
 * pas configure sur le Worker. Une formule payante ne s'obtient donc pas
 * encore toute seule, et c'est volontaire — mieux vaut une porte fermee
 * qu'une porte qui prend l'argent sans rien ouvrir.
 */

/** Les codes ecrits dans `profiles.plan`. */
export type CodeFormule = 'FREE' | 'PRO' | 'MASTER'

/**
 * Les codes qu'une formule peut porter, l'essai compris.
 *
 * --- Pourquoi l'essai a son propre code ---------------------------------
 *
 * Il portait `'FREE'`, parce qu'aucun compte n'ecrit « ESSAI » dans
 * `profiles.plan` — l'essai se deduit de `created_at`, il ne se stocke pas.
 * Mais `code` ne sert pas qu'a relire la colonne : c'est aussi ce que les
 * portes comparent. Resultat, **chaque porte qui refusait le gratuit
 * refusait l'essai**, alors que l'essai est cense tout ouvrir : la lecture
 * d'un cours video et la mise en avant etaient fermees pendant les soixante
 * jours, contre l'intention ecrite juste au-dessus d'elles.
 *
 * `CodeFormule` reste ce qui se range en base. `CodeDeFormule` est ce qu'une
 * formule peut valoir en memoire.
 */
export type CodeDeFormule = CodeFormule | 'ESSAI'

/** Ce qu'on peut consommer, et sur quelle periode. */
export type Ressource = 'assistant' | 'direct' | 'cours'

/** La periode sur laquelle un quota se remet a zero. */
export type Periode = 'jour' | 'quinzaine' | 'mois' | 'jamais'

export interface Quota {
  /** `null` veut dire sans limite. */
  readonly max: number | null
  readonly periode: Periode
}

export interface Formule {
  readonly code: CodeDeFormule
  readonly nom: string
  /** Prix mensuel en francs guineens. */
  readonly prixGnf: number
  readonly quotas: Readonly<Record<Ressource, Quota>>
  /** Poser une question pendant un direct. */
  readonly questionsEnDirect: boolean
  /** Faire corriger ses exercices par le professeur. */
  readonly exercicesCorriges: boolean
  /**
   * Proposé à la vente (29/12) : Découverte et Illimité sont retirés, et un
   * nouvel abonnement s'ajoute en passant ce champ à `true`, ici et dans
   * `shared/formules/formules.json`. Un abonné en cours garde ses droits
   * jusqu'à la fin de sa période.
   */
  readonly enVente: boolean
}

/**
 * Trois questions par jour, pour tout le monde sauf Illimite.
 *
 * Le plafond ne protege pas la marge mais le budget : chaque question part
 * chez un fournisseur facture au jeton. Il est le meme pendant l'essai —
 * offrir un assistant sans limite pendant sept jours reviendrait a payer la
 * curiosite de qui ne restera pas.
 */
const ASSISTANT_PAR_JOUR = 3

const SANS_LIMITE: Quota = { max: null, periode: 'jamais' }

/** Soixante jours, et tout est ouvert pendant ce temps. */
export const JOURS_ESSAI = 60

/**
 * Les derniers jours de l'essai, ou l'on demande la souscription.
 *
 * Dix. Une fois par jour, et pas plus : un rappel a chaque ouverture se
 * ferme sans se lire, et on apprend a le fermer avant de l'avoir vu. Pas
 * moins non plus — un seul rappel la veille arrive quand la decision ne se
 * prend plus.
 */
export const JOURS_DE_RELANCE = 10

/**
 * Le sursis apres l'echeance, avant que les copies gardees sur un
 * telephone soient effacees.
 *
 * Decision du proprietaire, 07/12 : « blocage immediat, 7 jours pour
 * renouveler ». La lecture s'arrete des le lendemain de l'echeance ; les
 * fichiers deja telecharges restent sept jours de plus.
 *
 * Sept, comme l'essai : c'est le meme ordre de grandeur, et deux delais
 * differents dans le meme produit obligeraient a expliquer pourquoi.
 *
 * Le serveur ne purge rien -- il n'a pas acces au telephone. Il rend ce
 * nombre avec le refus de lecture, pour que le client compte les jours au
 * lieu de les deviner. Le jumeau Dart est `joursAvantPurge`, dans
 * `subscription_rules.dart`.
 */
export const JOURS_AVANT_PURGE = 7

/**
 * Le tarif d'un etablissement : 15 000 GNF **par eleve**.
 *
 * --- Pourquoi il ne ressemble a aucune formule ------------------------
 *
 * FREE, PRO et MASTER sont des forfaits : un prix, des quotas. Une ecole
 * paie au nombre d'eleves inscrits, et c'est ce nombre qui ouvre sa page de
 * configuration.
 *
 * Une ecole de quarante eleves et un lycee de huit cents n'achetent pas la
 * meme chose : un forfait unique serait trop cher pour la premiere et donne
 * pour le second.
 *
 * **La source est `shared/formules/formules.json`**, que les deux clients
 * lisent aussi. Cette constante est la copie du serveur, et
 * `ecoles-privees.test.ts` verifie qu'elle vaut la meme chose — c'est la
 * lecon de `commissionVente`, qui vivait a quatre endroits dont trois se
 * contredisaient.
 */
export const TARIF_ECOLE_PAR_ELEVE = 15000

/**
 * Les bornes d'un prix saisi a la main (A5).
 *
 * --- Pourquoi elles sont ici et non dans cinq schemas --------------------
 *
 * Elles vivaient a cinq endroits qui ne se parlaient pas, et trois d'entre
 * eux etaient faux : le telephone ne posait AUCUN maximum sur un cours
 * video, le site n'en posait aucun sur une seance, et le telephone refusait
 * le zero que ce schema-ci accepte.
 *
 * Ce que cela donnait : un professeur tape 5 000 000, l'ecran lui annonce
 * « il te revient 4 000 000 GNF » — A5 demande justement d'afficher la part
 * en direct — puis le serveur refuse. Le chiffre affiche etait faux au
 * moment ou il rassurait.
 *
 * --- Le zero, et pourquoi seulement pour une video -----------------------
 *
 * Un cours video peut valoir zero : un cours offert fait venir du monde sur
 * les suivants. Une seance en direct, non — elle coute une salle de
 * visioconference a chaque fois, et quinze places offertes se remplissent
 * sans que personne vienne.
 *
 * Lues dans `shared/formules/formules.json` par `formules.test.ts`, comme la
 * commission et le tarif des ecoles.
 */
export const PRIX_COURS_VIDEO = { minGnf: 0, maxGnf: 2_000_000 } as const

export const PRIX_SEANCE_DIRECT = { minGnf: 1000, maxGnf: 1_000_000 } as const

/**
 * Les deux facons de payer, et ce qui les departage.
 *
 * --- Le mois fait TRENTE JOURS, pas un mois calendaire ----------------
 *
 * La duree court a partir du paiement : payer le 20 donne acces jusqu'au 19.
 * Un mois calendaire obligerait a decider ce que vaut une souscription le 28
 * — et c'est exactement la question que le prorata rend inutile.
 *
 * --- La remise annuelle paie l'avance de tresorerie -------------------
 *
 * 5 % : une ecole qui regle douze mois d'un coup porte un risque que nous ne
 * portons plus. Pour 15 000 GNF par eleve et par mois, l'annee revient donc
 * a 171 000 GNF par eleve au lieu de 180 000.
 *
 * Lues dans `shared/formules/formules.json` par `ecoles-privees.test.ts`,
 * comme le tarif lui-meme.
 */
export const ECOLE_PERIODES = {
  MOIS: { jours: 30, remise: 0, mois: 1 },
  ANNEE: { jours: 365, remise: 0.05, mois: 12 },
} as const

export type PeriodeEcole = keyof typeof ECOLE_PERIODES

/**
 * Les trois formules des établissements (29/12, lot 4, 0126). Comparées à
 * `shared/formules/formules.json` par l'épreuve, comme le reste.
 */
export type CodeFormuleEcole = 'BASIC' | 'PRO' | 'ULTIME'

export interface FormuleEcole {
  readonly code: CodeFormuleEcole
  readonly nom: string
  readonly prixParEleveGnf: number
  readonly minimumEleves: number
  readonly maximumEleves: number
  /** Le montant mensuel ne dépasse jamais ce plafond (Ultime). */
  readonly plafondGnf: number | null
  readonly professeurs: number
  readonly assistantParJour: number
  readonly seancesParMois: number
  readonly studioCreations: number
  readonly attestations: boolean
  readonly paiements: boolean
  /** `null` : l'abonnement aux annonces est compris. */
  readonly annoncesParMois: number | null
  readonly labosPersonnalises: number
}

export const FORMULES_ECOLE: Readonly<Record<CodeFormuleEcole, FormuleEcole>> = {
  BASIC: { code: 'BASIC', nom: 'Basic', prixParEleveGnf: 4000, minimumEleves: 20, maximumEleves: 300, plafondGnf: null, professeurs: 5, assistantParJour: 3, seancesParMois: 4, studioCreations: 0, attestations: false, paiements: false, annoncesParMois: 0, labosPersonnalises: 0 },
  PRO: { code: 'PRO', nom: 'Pro', prixParEleveGnf: 7000, minimumEleves: 30, maximumEleves: 600, plafondGnf: null, professeurs: 15, assistantParJour: 10, seancesParMois: 8, studioCreations: 10, attestations: true, paiements: true, annoncesParMois: 1, labosPersonnalises: 0 },
  ULTIME: { code: 'ULTIME', nom: 'Ultime', prixParEleveGnf: 10000, minimumEleves: 50, maximumEleves: 1000, plafondGnf: 5_000_000, professeurs: 30, assistantParJour: 10, seancesParMois: 10, studioCreations: 30, attestations: true, paiements: true, annoncesParMois: null, labosPersonnalises: 1 },
}

/** La formule d'un établissement, Pro quand la valeur est inconnue. */
export function formuleEcole(code: string | null | undefined): FormuleEcole {
  return FORMULES_ECOLE[(code ?? '') as CodeFormuleEcole] ?? FORMULES_ECOLE.PRO
}

/** Le montant d'un mois : le minimum facturé, puis le plafond. */
export function montantEcole(formule: FormuleEcole, eleves: number): number {
  const brut = Math.max(eleves, formule.minimumEleves) * formule.prixParEleveGnf
  return formule.plafondGnf != null ? Math.min(brut, formule.plafondGnf) : brut
}

/**
 * Le prix moyen par apprenant que les fonctions de facturation de la base
 * reçoivent : elles multiplient par le nombre d'élèves, et c'est ainsi que
 * le minimum et le plafond y entrent sans les réécrire.
 */
export function prixMoyenParEleve(formule: FormuleEcole, eleves: number): number {
  return eleves > 0 ? Math.ceil(montantEcole(formule, eleves) / eleves) : formule.prixParEleveGnf
}

/**
 * Le Studio IA du professeur (28/12, 0124). Un abonnement à part : il ne
 * touche pas à la formule de l'élève, et son échéance vit dans
 * `studio_abonnements`. Comparé à `shared/formules/formules.json` par
 * l'épreuve, comme le reste.
 */
export const STUDIO = {
  code: 'STUDIO',
  nom: 'Studio IA',
  prixGnf: 90_000,
  jours: 30,
  creationsDEssai: 1,
  creationsParMois: 15,
  labosCompris: 1,
  prixLaboGnf: 50_000,
} as const

export const FORMULES: Readonly<Record<CodeFormule, Formule>> = {
  FREE: {
    code: 'FREE',
    nom: 'Gratuit',
    prixGnf: 0,
    quotas: {
      assistant: { max: ASSISTANT_PAR_JOUR, periode: 'jour' },
      // Une séance se paie toujours : ce qu'on paie n'a pas de plafond (29/12).
      direct: SANS_LIMITE,
      // Un cours GRATUIT par mois ; un cours payé ne compte jamais (29/12).
      cours: { max: 1, periode: 'mois' },
    },
    questionsEnDirect: false,
    exercicesCorriges: false,
    enVente: false,
  },
  PRO: {
    code: 'PRO',
    nom: 'Découverte',
    prixGnf: 50000,
    quotas: {
      assistant: { max: ASSISTANT_PAR_JOUR, periode: 'jour' },
      direct: { max: 2, periode: 'mois' },
      cours: { max: 4, periode: 'mois' },
    },
    questionsEnDirect: false,
    exercicesCorriges: false,
    enVente: false,
  },
  MASTER: {
    code: 'MASTER',
    nom: 'Illimité',
    prixGnf: 200000,
    quotas: {
      assistant: SANS_LIMITE,
      direct: SANS_LIMITE,
      cours: SANS_LIMITE,
    },
    questionsEnDirect: true,
    exercicesCorriges: true,
    enVente: false,
  },
}

/** Les abonnements d'élève qu'on peut acheter aujourd'hui ; aucun depuis le 29/12. */
export const FORMULES_EN_VENTE: readonly Formule[] = Object.values(FORMULES).filter(
  (f) => f.enVente && f.prixGnf > 0,
)

/**
 * L'essai : **tout ouvert**, soixante jours.
 *
 * --- Ce qui a change le 12/12 -------------------------------------------
 *
 * L'assistant gardait son plafond de trois questions par jour, et les
 * questions en direct comme les exercices corriges restaient fermes. La
 * decision du proprietaire est sans exception : « toutes les features
 * doivent etre disponibles sans jamais demander de paiement ».
 *
 * Une regle qui souffre une exception n'est plus une regle : elle devient
 * une discussion au support, un compte a la fois, et le premier qui tombe
 * sur le plafond ecrit pour demander pourquoi on lui a promis « tout ».
 *
 * --- L'assistant plafonné, le 30/12 -------------------------------------
 *
 * Decision du proprietaire, en preparant 1 000 eleves : l'assistant de
 * l'essai revient a trois questions par jour, la valeur de `essai.quotas`
 * dans `formules.json`. Soixante jours sans plafond par compte cree, chaque
 * question facturee au jeton, ne tenaient pas a cette echelle. Le reste de
 * l'essai reste ouvert : direct et cours sans plafond.
 */
export const ESSAI: Formule = {
  code: 'ESSAI',
  nom: 'Essai',
  prixGnf: 0,
  quotas: {
    assistant: { max: 3, periode: 'jour' },
    direct: SANS_LIMITE,
    cours: SANS_LIMITE,
  },
  questionsEnDirect: true,
  exercicesCorriges: true,
  enVente: false,
}

/**
 * Est-ce l'essai ?
 *
 * A comparer sur le code, et non sur `nom === 'Essai'` : un nom est du texte
 * d'interface, il se traduit et se reecrit, et `/entitlements` s'en servait
 * pour decider si l'essai court.
 */
export function estLEssai(formule: Formule): boolean {
  return formule.code === 'ESSAI'
}

/**
 * Ce compte paie-t-il ?
 *
 * Le contraire n'est pas « gratuit » : c'est « gratuit **ou** en essai ».
 * Confondre les deux est precisement ce qui fermait la lecture et la mise en
 * avant pendant les soixante jours, et ce qui empechait la relance de
 * partir — elle refusait tout ce qui n'etait pas `FREE`, donc elle se taisait
 * pendant l'essai, le seul moment ou elle sert.
 */
export function estPayante(formule: Formule): boolean {
  return formule.code === 'PRO' || formule.code === 'MASTER'
}

export function formuleDe(code: string | null | undefined): Formule {
  const connue = FORMULES[(code ?? 'FREE') as CodeFormule]
  return connue ?? FORMULES.FREE
}

/** Le compte est-il encore dans ses soixante premiers jours ? */
export function dansLEssai(creeLe: Date, maintenant: Date): boolean {
  const fin = new Date(creeLe.getTime())
  fin.setUTCDate(fin.getUTCDate() + JOURS_ESSAI)
  return maintenant.getTime() < fin.getTime()
}

/** Ce qu'il reste d'essai, en jours entiers — 0 s'il est fini. */
export function joursDEssaiRestants(creeLe: Date, maintenant: Date): number {
  const fin = new Date(creeLe.getTime())
  fin.setUTCDate(fin.getUTCDate() + JOURS_ESSAI)
  const reste = fin.getTime() - maintenant.getTime()
  if (reste <= 0) return 0
  return Math.ceil(reste / 86_400_000)
}

/**
 * Faut-il demander la souscription aujourd'hui ?
 *
 * --- La regle, et ses deux bords ---------------------------------------
 *
 * Les dix derniers jours de l'essai, UNE FOIS PAR JOUR.
 *
 *   * **pas a chaque ouverture** : un rappel qui revient cinq fois par jour
 *     se ferme sans se lire, et on apprend le geste de le fermer avant
 *     meme de l'avoir vu. Il ne vend plus rien, il agace ;
 *   * **pas une seule fois** non plus. Un rappel la veille arrive quand la
 *     decision ne se prend plus : il faut dix jours pour trouver l'argent
 *     d'un abonnement, en parler a quelqu'un, aller au kiosque.
 *
 * --- Pourquoi une fonction pure, et pas un `if` dans l'ecran -----------
 *
 * Parce qu'elle se trompe sans rien lever. Un rappel qui ne part jamais ne
 * leve rien — il ne se passe simplement rien, et on decouvre au bout de
 * deux mois que personne n'a souscrit. Un rappel qui part dix fois par jour
 * ne leve rien non plus : il marche, trop.
 *
 * [derniereVue] est le jour du dernier rappel, en `AAAA-MM-JJ`, ou `null`
 * s'il n'y en a jamais eu. Une DATE et non un horodatage : « une fois par
 * jour » se compare par jour, et deux ouvertures a 23 h 59 et 00 h 01 sont
 * deux jours — c'est ce qu'on veut.
 */
export function relanceDue(input: {
  plan: string | null | undefined
  renouvelleLe: Date | null
  creeLe: Date
  maintenant: Date
  derniereVue: string | null
}): boolean {
  // Un compte qui paie n'a rien a souscrire. C'est le premier bord, et
  // l'oublier serait demander de l'argent a qui vient d'en donner.
  const formule = formuleEffective({
    plan: input.plan ?? 'FREE',
    renouvelleLe: input.renouvelleLe,
    creeLe: input.creeLe,
    maintenant: input.maintenant,
  })
  if (estPayante(formule)) return false

  const restants = joursDEssaiRestants(input.creeLe, input.maintenant)

  /*
   * Zero veut dire « l'essai est fini ».
   *
   * On ne relance plus : il n'y a plus rien a prolonger, et l'ecran de
   * blocage dit deja quoi faire. Continuer serait repeter a quelqu'un qu'il
   * est en retard.
   */
  if (restants <= 0 || restants > JOURS_DE_RELANCE) return false

  return input.derniereVue !== jourDe(input.maintenant)
}

/**
 * Quand l'acces s'est-il arrete, et etait-ce un essai ou un abonnement ?
 *
 * --- Pourquoi cette fonction existe --------------------------------------
 *
 * Le mur de fin d'acces lisait `plan_renews_at` et rien d'autre. Pour un
 * compte qui n'a jamais paye, cette colonne est nulle : le mur n'affichait
 * donc **aucun decompte** — « le seul chiffre de cet ecran, et le seul qui
 * compte », dit son propre commentaire — et annoncait « ton abonnement est
 * arrive a son terme » a quelqu'un qui n'en a jamais eu.
 *
 * Or c'est le cas de TOUT LE MONDE au 61e jour : personne n'a encore pu
 * acheter de formule. Le mur parlait donc a cote, pour chaque compte.
 *
 * Sans abonnement, la fin est celle de l'essai : `creeLe` plus
 * `JOURS_ESSAI`. Elle sert a compter le sursis exactement comme une echeance.
 */
export function finDeLAcces(input: {
  renouvelleLe: Date | null | undefined
  creeLe: Date
}): { quand: Date; essai: boolean } {
  if (input.renouvelleLe) {
    return { quand: input.renouvelleLe, essai: false }
  }
  const fin = new Date(input.creeLe.getTime())
  fin.setUTCDate(fin.getUTCDate() + JOURS_ESSAI)
  return { quand: fin, essai: true }
}

/** Le jour, en `AAAA-MM-JJ` UTC. C'est la cle du « une fois par jour ». */
export function jourDe(quand: Date): string {
  return quand.toISOString().slice(0, 10)
}

/**
 * La formule qui s'applique vraiment.
 *
 * Une formule payante expiree ne retire rien de ce qui a ete cree : elle
 * referme seulement ce qui se paie. Et un compte qui vient d'etre cree
 * profite de l'essai, meme s'il a declare vouloir une formule payante a
 * l'inscription — l'intention n'est pas un paiement.
 */
export function formuleEffective(input: {
  plan: string | null | undefined
  renouvelleLe: Date | null | undefined
  creeLe: Date
  maintenant: Date
}): Formule {
  const { plan, renouvelleLe, creeLe, maintenant } = input
  const demandee = formuleDe(plan)

  if (demandee.code !== 'FREE') {
    // Le jour de l'echeance compte encore : couper a l'heure pres punirait
    // un decalage de fuseau ou un paiement enregistre avec un peu de retard.
    if (renouvelleLe) {
      const fin = new Date(renouvelleLe.getTime())
      fin.setUTCDate(fin.getUTCDate() + 1)
      if (maintenant.getTime() < fin.getTime()) return demandee
    }
  }

  return dansLEssai(creeLe, maintenant) ? ESSAI : FORMULES.FREE
}

/** Le debut de la periode courante pour un quota. */
export function debutDePeriode(periode: Periode, maintenant: Date): Date | null {
  const d = new Date(maintenant.getTime())
  switch (periode) {
    case 'jour':
      d.setUTCHours(0, 0, 0, 0)
      return d
    case 'mois':
      d.setUTCDate(1)
      d.setUTCHours(0, 0, 0, 0)
      return d
    case 'quinzaine': {
      /*
       * Une quinzaine glissante, et non « les quinze premiers jours du
       * mois ». Un decoupage fixe donnerait deux directs a qui s'inscrit le
       * 14 — un le 14, un le 16 — et un seul a qui s'inscrit le 2.
       */
      d.setUTCHours(0, 0, 0, 0)
      d.setUTCDate(d.getUTCDate() - 13)
      return d
    }
    case 'jamais':
      return null
  }
}

export interface Verdict {
  /** Le geste est-il permis maintenant ? */
  readonly permis: boolean
  /** Ce qu'il reste, ou `null` si sans limite. */
  readonly restant: number | null
  readonly max: number | null
  readonly periode: Periode
  /** Ce qu'on dit a la personne, quand c'est refuse. */
  readonly message?: string
}

const QUAND: Readonly<Record<Periode, string>> = {
  jour: 'aujourd’hui',
  quinzaine: 'ces quinze derniers jours',
  mois: 'ce mois-ci',
  jamais: '',
}

const CE_QUE_CEST: Readonly<Record<Ressource, string>> = {
  assistant: 'question à l’assistant',
  direct: 'cours en direct',
  cours: 'cours enregistré',
}

/**
 * Le geste est-il permis, au vu de ce qui a deja ete consomme ?
 *
 * `consomme` vient de l'appelant : c'est lui qui sait compter, et c'est ce
 * qui permet d'eprouver toutes les regles ici sans base de donnees.
 */
export function verdict(
  formule: Formule,
  ressource: Ressource,
  consomme: number,
): Verdict {
  const quota = formule.quotas[ressource]
  if (quota.max === null) {
    return { permis: true, restant: null, max: null, periode: quota.periode }
  }

  const restant = Math.max(0, quota.max - Math.max(0, consomme))
  if (restant > 0) {
    return {
      permis: true,
      restant,
      max: quota.max,
      periode: quota.periode,
    }
  }

  /*
   * Le refus dit le compte et la periode, puis ce qu'on peut faire.
   *
   * « Quota atteint » n'apprend rien. « Un cours en direct ces quinze
   * derniers jours, c'est la limite du compte gratuit » se verifie, et la
   * phrase suivante donne la sortie.
   */
  const quoi = CE_QUE_CEST[ressource]
  const quand = QUAND[quota.periode]
  const compte =
    quota.max === 1 ? `Un ${quoi}` : `${quota.max} ${quoi}s`

  return {
    permis: false,
    restant: 0,
    max: quota.max,
    periode: quota.periode,
    message:
      `${compte} ${quand}, c’est la limite de l’abonnement ${formule.nom}. `
      + (FORMULES_EN_VENTE.length > 0
        ? 'Changez d’abonnement pour continuer.'
        : `Le compteur repart ${REPART[quota.periode]}.`),
  }
}

/** « par mois », pour dire un quota de cours. */
const PAR: Readonly<Record<Periode, string>> = {
  jour: 'par jour',
  quinzaine: 'par quinzaine',
  mois: 'par mois',
  jamais: '',
}

/** Le jour ou le compteur repart, dit en mots. */
const REPART: Readonly<Record<Periode, string>> = {
  jour: 'demain',
  quinzaine: 'dans quelques jours',
  mois: 'le 1er du mois prochain',
  jamais: '',
}

export interface LectureDuCours {
  /** La video se lit-elle ? */
  readonly permis: boolean
  /** Faut-il compter ce cours dans la periode, maintenant ? */
  readonly compter: boolean
  /** Ce qu'on dit a la personne, quand c'est refuse. */
  readonly message?: string
}

/**
 * Un cours enregistre se lit-il ? (19/12)
 *
 * --- Ce qui a change ---------------------------------------------------
 *
 * La route de lecture refusait TOUT au gratuit, alors que l'abonnement
 * Gratuit annonce « 1 cours enregistre par mois » — sur le site, dans
 * l'application et dans `formules.json`. Decision du proprietaire, 19/12 :
 * le gratuit lit son cours du mois ; au-dela, la video reste fermee
 * jusqu'a ce que le compte prenne un abonnement, ou que le mois change.
 *
 * --- Comment on compte ---------------------------------------------------
 *
 * Un cours, et non une video : ouvrir trois videos du meme cours ne
 * consomme qu'une place (`usage_events_une_fois`). Un cours deja compte
 * dans la periode se relit sans rien consommer. Un cours compte le mois
 * dernier se compte a nouveau ce mois-ci — c'est ce que veut dire « par
 * mois ».
 *
 * L'essai et Illimite n'ont pas de plafond : rien n'est compte.
 */
export function lectureDuCours(input: {
  formule: Formule
  /** Ce cours a-t-il deja ete compte dans la periode courante ? */
  dejaCompte: boolean
  /** Combien de cours ont ete comptes dans la periode courante. */
  consomme: number
}): LectureDuCours {
  const quota = input.formule.quotas.cours
  if (quota.max === null) return { permis: true, compter: false }
  if (input.dejaCompte) return { permis: true, compter: false }
  if (Math.max(0, input.consomme) < quota.max) return { permis: true, compter: true }

  // Le quota ne compte que les cours gratuits (29/12) : un cours payé ne
  // passe jamais par ici.
  const cours = quota.max === 1 ? 'cours gratuit' : 'cours gratuits'
  const utilise = quota.max === 1 ? 'déjà utilisé' : 'déjà utilisés'
  const suite = FORMULES_EN_VENTE.length === 0
    ? ''
    : estPayante(input.formule)
      ? 'Changez d’abonnement pour lire celui-ci dès maintenant. Sinon, un'
      : 'Prenez un abonnement pour lire celui-ci dès maintenant. Sinon, un'
  return {
    permis: false,
    compter: false,
    message:
      `Votre abonnement ${input.formule.nom} ouvre ${quota.max} ${cours} `
      + `${PAR[quota.periode]}, ${utilise} ${QUAND[quota.periode]}. `
      + `${suite ? `${suite} ` : 'Un '}autre cours gratuit s’ouvre ${REPART[quota.periode]}. `
      + 'Les cours que vous payez ne sont jamais limités.',
  }
}

/** La formule la moins chere qui ouvre ce geste. */
export function formuleMinimale(ressource: Ressource): Formule | null {
  const ordre: CodeFormule[] = ['FREE', 'PRO', 'MASTER']
  for (const code of ordre) {
    if (FORMULES[code].quotas[ressource].max === null) return FORMULES[code]
  }
  return null
}
