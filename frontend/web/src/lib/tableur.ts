/**
 * Lire un fichier Excel ou CSV d'élèves (31/12).
 *
 * Demande du propriétaire : importer un fichier Excel dans une classe, en
 * choisissant quelle colonne est le nom, le téléphone et le matricule.
 *
 * --- Pourquoi un lecteur à nous ----------------------------------------
 *
 * Un `.xlsx` est une archive ZIP de fichiers XML. La lire demande de
 * décompresser (fflate, sans dépendance, déjà dans le dépôt) et de trouver
 * trois choses : la première feuille, ses cellules, et la table des textes
 * partagés. La bibliothèque spécialisée la plus courante venait d'être
 * republiée avec des dépendances inconnues le jour même : pour la liste des
 * élèves d'une école, moins de code tiers vaut mieux.
 *
 * Le fichier ne quitte pas le navigateur : seules les lignes retenues
 * partent au serveur, comme une liste collée.
 *
 * Les fonctions de calcul sont pures, pour être testées sans navigateur.
 */

import { numeroNational } from '../api/numero'

/** 5 Mo : une liste de deux mille élèves pèse bien moins. */
export const POIDS_MAXIMAL_DU_TABLEUR = 5 * 1024 * 1024
/** Au-delà, l'écran le dit : deux mille lignes, c'est déjà plusieurs classes. */
export const LIGNES_AU_PLUS = 2000

export type Tableau = string[][]

export class ErreurDeTableur extends Error {}

/* --- Le CSV ----------------------------------------------------------------- */

/**
 * Le séparateur d'un CSV : celui qui revient le plus sur la première ligne.
 * Excel en français écrit des points-virgules ; les autres outils, des virgules.
 */
export function separateurDuCsv(premiereLigne: string): string {
  const compte = (c: string) => premiereLigne.split(c).length - 1
  return [';', ',', '\t'].reduce((a, b) => (compte(b) > compte(a) ? b : a), ';')
}

/** Un CSV en tableau, guillemets compris (« "Diallo, Mamadou" » reste une cellule). */
export function lireCsv(texte: string): Tableau {
  const propre = texte.replace(/^\uFEFF/, '')
  const separateur = separateurDuCsv(propre.split(/\r?\n/, 1)[0] ?? '')
  const lignes: Tableau = []
  let ligne: string[] = []
  let cellule = ''
  let entreGuillemets = false
  for (let i = 0; i < propre.length; i += 1) {
    const c = propre[i]
    if (entreGuillemets) {
      if (c === '"' && propre[i + 1] === '"') {
        cellule += '"'
        i += 1
      } else if (c === '"') {
        entreGuillemets = false
      } else {
        cellule += c
      }
    } else if (c === '"') {
      entreGuillemets = true
    } else if (c === separateur) {
      ligne.push(cellule)
      cellule = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && propre[i + 1] === '\n') i += 1
      ligne.push(cellule)
      lignes.push(ligne)
      ligne = []
      cellule = ''
    } else {
      cellule += c
    }
  }
  if (cellule !== '' || ligne.length > 0) {
    ligne.push(cellule)
    lignes.push(ligne)
  }
  return lignes.map((l) => l.map((v) => v.trim())).filter((l) => l.some((v) => v !== ''))
}

/**
 * Le texte d'un CSV : UTF-8 d'abord, puis Windows-1252 si des caractères
 * n'ont pas pu être lus — c'est ce qu'écrit Excel « CSV (séparateur : point-
 * virgule) » sur un Windows français, et « Aïssatou » y devient « A?ssatou ».
 */
export function texteDuCsv(octets: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(octets)
  if (!utf8.includes('\uFFFD')) return utf8
  try {
    return new TextDecoder('windows-1252').decode(octets)
  } catch {
    return utf8
  }
}

/* --- Le XLSX ---------------------------------------------------------------- */

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function sansEntites(texte: string): string {
  return texte.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, nom: string) => {
    if (nom[0] === '#') {
      const code = nom[1] === 'x' || nom[1] === 'X' ? Number.parseInt(nom.slice(2), 16) : Number.parseInt(nom.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : tout
    }
    return ENTITES[nom] ?? tout
  })
}

/** Le texte d'un élément `<si>` ou `<is>` : un seul `<t>`, ou plusieurs morceaux mis en forme. */
function texteRiche(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => sansEntites(m[1] ?? '')).join('')
}

/** « AB » → 27 : la colonne d'une référence de cellule, à partir de zéro. */
export function indexDeColonne(lettres: string): number {
  let n = 0
  for (const c of lettres.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64)
  return n - 1
}

/**
 * Une feuille XML en tableau.
 *
 * Les cellules vides n'existent pas dans le fichier : la référence (`C7`)
 * dit où chaque valeur se place. Une valeur numérique est gardée telle
 * qu'Excel l'écrit (`622123456`), sans passer par un nombre JavaScript qui
 * pourrait l'arrondir.
 */
export function lireFeuille(xml: string, partages: readonly string[]): Tableau {
  const lignes: Tableau = []
  for (const ligne of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const valeurs: string[] = []
    let suivante = 0
    for (const cellule of (ligne[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributs = cellule[1] ?? ''
      const corps = cellule[2] ?? ''
      const ref = /\br="([A-Z]+)\d+"/i.exec(attributs)?.[1]
      const colonne = ref ? indexDeColonne(ref) : suivante
      suivante = colonne + 1
      const type = /\bt="([a-zA-Z]+)"/.exec(attributs)?.[1] ?? 'n'
      const brute = /<v>([\s\S]*?)<\/v>/.exec(corps)?.[1]
      let valeur = ''
      if (type === 's') valeur = partages[Number(brute)] ?? ''
      else if (type === 'inlineStr') valeur = texteRiche(corps)
      else if (brute !== undefined) valeur = sansEntites(brute)
      while (valeurs.length < colonne) valeurs.push('')
      valeurs[colonne] = valeur.trim()
    }
    if (valeurs.some((v) => v !== '')) lignes.push(valeurs)
  }
  return lignes
}

/** Un `.xlsx` décompressé (chemin → octets) en tableau : sa première feuille. */
export function lireClasseur(fichiers: Record<string, Uint8Array>): Tableau {
  const texte = (chemin: string) => {
    const octets = fichiers[chemin]
    return octets ? new TextDecoder('utf-8').decode(octets) : ''
  }
  const classeur = texte('xl/workbook.xml')
  if (!classeur) throw new ErreurDeTableur('Ce fichier n’est pas un classeur Excel (.xlsx).')

  // La première feuille, par son identifiant de relation, et non « sheet1 »
  // à l'aveugle : un classeur dont on a réordonné les feuilles la nomme autrement.
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(classeur)?.[1]
  const relations = texte('xl/_rels/workbook.xml.rels')
  const cible = rid
    ? new RegExp(`<Relationship\\b[^>]*\\bId="${rid}"[^>]*\\bTarget="([^"]+)"`).exec(relations)?.[1]
      ?? new RegExp(`<Relationship\\b[^>]*\\bTarget="([^"]+)"[^>]*\\bId="${rid}"`).exec(relations)?.[1]
    : undefined
  const chemin = cible
    ? cible.startsWith('/') ? cible.slice(1) : `xl/${cible.replace(/^\.\//, '')}`
    : 'xl/worksheets/sheet1.xml'
  const feuille = texte(chemin) || texte('xl/worksheets/sheet1.xml')
  if (!feuille) throw new ErreurDeTableur('La première feuille de ce classeur est introuvable.')

  const partages = [...texte('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => texteRiche(m[1] ?? ''))
  return lireFeuille(feuille, partages)
}

/** Lit le fichier choisi : `.xlsx` ou `.csv`. Le décompresseur n'est chargé qu'ici. */
export async function lireTableur(fichier: File): Promise<Tableau> {
  if (fichier.size > POIDS_MAXIMAL_DU_TABLEUR) {
    throw new ErreurDeTableur('Ce fichier est trop lourd : 5 Mo au plus.')
  }
  const nom = fichier.name.toLowerCase()
  const octets = new Uint8Array(await fichier.arrayBuffer())
  if (nom.endsWith('.xls')) {
    throw new ErreurDeTableur(
      'Ce fichier est à l’ancien format Excel (.xls). Ouvrez-le dans Excel et enregistrez-le en .xlsx.',
    )
  }
  if (nom.endsWith('.csv') || fichier.type === 'text/csv') return lireCsv(texteDuCsv(octets))
  if (nom.endsWith('.xlsx')) {
    const { unzipSync } = await import('fflate')
    let fichiers: Record<string, Uint8Array>
    try {
      fichiers = unzipSync(octets, {
        filter: (f) => f.name === 'xl/workbook.xml' || f.name === 'xl/_rels/workbook.xml.rels'
          || f.name === 'xl/sharedStrings.xml' || f.name.startsWith('xl/worksheets/'),
      })
    } catch {
      throw new ErreurDeTableur('Ce fichier Excel n’a pas pu être ouvert. Est-il protégé par un mot de passe ?')
    }
    return lireClasseur(fichiers)
  }
  throw new ErreurDeTableur('Choisissez un fichier Excel (.xlsx) ou .csv.')
}

/* --- Les colonnes ----------------------------------------------------------- */

export interface Correspondance {
  nom: number | null
  prenom: number | null
  telephone: number | null
  matricule: number | null
}

const normaliser = (titre: string) =>
  titre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Les colonnes devinées d'après leurs titres. Le directeur peut tout changer :
 * deviner n'est qu'un point de départ, qui évite quatre choix sur cinq.
 */
export function devinerLesColonnes(titres: readonly string[]): Correspondance {
  const t = titres.map(normaliser)
  const trouver = (test: (titre: string) => boolean, deja: (number | null)[]) => {
    const i = t.findIndex((titre, index) => titre !== '' && !deja.includes(index) && test(titre))
    return i >= 0 ? i : null
  }
  const matricule = trouver((x) => /\b(matricule|code|identifiant|id)\b/.test(x) || /\b(n|numero|no) (d )?inscription\b/.test(x), [])
  const telephone = trouver(
    (x) => /\b(tel|telephone|phone|portable|mobile|contact|whatsapp|gsm)\b/.test(x) || /^(numero|n|no)( de)? (tel|telephone)/.test(x) || x === 'numero',
    [matricule],
  )
  const prenom = trouver((x) => /\b(prenoms?|first name|firstname)\b/.test(x), [matricule, telephone])
  const nom = trouver(
    (x) => /\b(nom|name|noms|eleve|apprenant|etudiant|participant)\b/.test(x) && !/\bprenom/.test(x),
    [matricule, telephone, prenom],
  )
  return { nom, prenom, telephone, matricule }
}

/**
 * La première ligne est-elle des titres ? Oui si aucune de ses cellules
 * ne ressemble à un numéro, et qu'au moins une ligne suivante en a un.
 */
export function premiereLigneDeTitres(tableau: Tableau): boolean {
  const ressembleANumero = (v: string) => numeroNational(v).length === 9
  const [premiere, ...reste] = tableau
  if (!premiere) return false
  return !premiere.some(ressembleANumero) && reste.slice(0, 5).some((l) => l.some(ressembleANumero))
}

/* --- Les lignes ------------------------------------------------------------- */

export type MotifDeRefus = 'nom manquant' | 'numéro manquant' | 'numéro illisible' | 'doublon'

export interface LigneImportee {
  /** Le numéro de ligne dans le fichier, tel qu'Excel l'affiche. */
  ligne: number
  nom: string
  prenom: string
  telephone: string
  matricule: string
  motif: MotifDeRefus | null
  /** Ce que la cellule contenait, pour le dire au directeur. */
  brut: string
}

/**
 * Un numéro écrit en notation scientifique (« 2,24622E+11 ») a perdu des
 * chiffres quand Excel l'a enregistré : on ne le devine pas.
 */
export const enNotationScientifique = (valeur: string) => /^\d+([.,]\d+)?e\+?\d+$/i.test(valeur.trim())

export function lignesDuTableur(
  tableau: Tableau,
  colonnes: Correspondance,
  avecTitres: boolean,
): LigneImportee[] {
  const cellule = (l: string[], i: number | null) => (i === null ? '' : (l[i] ?? '').trim())
  const vus = new Set<string>()
  const depart = avecTitres ? 1 : 0
  return tableau.slice(depart, depart + LIGNES_AU_PLUS).map((l, k) => {
    const brut = cellule(l, colonnes.telephone)
    const numero = enNotationScientifique(brut) ? '' : numeroNational(brut)
    const nom = cellule(l, colonnes.nom)
    const prenom = cellule(l, colonnes.prenom)
    let motif: MotifDeRefus | null = null
    if (!nom && !prenom) motif = 'nom manquant'
    else if (!brut) motif = 'numéro manquant'
    else if (numero.length !== 9) motif = 'numéro illisible'
    else if (vus.has(numero)) motif = 'doublon'
    if (!motif) vus.add(numero)
    return {
      ligne: depart + k + 1,
      nom,
      prenom,
      telephone: motif ? brut : numero,
      matricule: cellule(l, colonnes.matricule).slice(0, 40),
      motif,
      brut,
    }
  })
}
