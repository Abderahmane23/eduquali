import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ASTRES, HAUTEURS, RESISTANCES_R1, TENSIONS, type EtatFonction } from './calculs'
import {
  decrireFonction,
  expliquerChute,
  expliquerFonction,
  expliquerOhm,
  REGLAGES_CHUTE,
  REGLAGES_OHM,
  reglagesFonction,
  SENS_DE_L_INTENSITE,
  SENS_DE_LA_DUREE,
  type Explication,
  type Reglage,
} from './explications'
import * as complexes from './labos/complexes.regles'
import * as droites from './labos/droites.regles'
import * as genetique from './labos/genetique.regles'
import * as optique from './labos/optique.regles'
import * as ph from './labos/ph.regles'
import * as pile from './labos/pile.regles'
import * as projectile from './labos/projectile.regles'
import * as stats from './labos/stats.regles'
import * as tangente from './labos/tangente.regles'
import * as triangle from './labos/triangle.regles'

/*
 * Les formules des labos, dites avant d'être écrites (25/12).
 *
 * Demande du propriétaire : « simplify the formulas to not scare someone who
 * just got in, start by explaining each value ». Trois règles, tenues ici sur
 * TOUS les réglages de chaque labo, et non sur un exemple :
 *
 *   1. une valeur a un nom en mots et une phrase ; sa lettre ne vient qu'après ;
 *   2. la formule vient après les valeurs, et d'abord en mots ;
 *   3. un réglage ne s'appelle plus « x », « Angle θ » ou « Tension U ».
 */
const lire = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')

const fonctions: EtatFonction[] = []
for (const forme of ['affine', 'second-degre'] as const) {
  for (let a = -3; a <= 3; a += 0.5) {
    for (let b = -6; b <= 6; b++) {
      for (const c of forme === 'affine' ? [0] : [-6, -4, -1, 0, 1, 4, 6]) fonctions.push({ forme, a, b, c })
    }
  }
}

/** Chaque labo qui calcule : ses explications sur tous ses réglages, et les noms de ses réglages. */
const LABOS: { nom: string; explications: () => Explication[]; reglages: Reglage[]; phrases: string[] }[] = [
  {
    nom: 'ohm',
    explications: () => TENSIONS.flatMap((tension) => RESISTANCES_R1.flatMap((r1) => [true, false].map((ferme) => expliquerOhm({ tension, r1, ferme })))),
    reglages: Object.values(REGLAGES_OHM),
    phrases: [SENS_DE_L_INTENSITE],
  },
  {
    nom: 'fonctions',
    explications: () => fonctions.map(expliquerFonction),
    reglages: [...Object.values(reglagesFonction('affine')), ...Object.values(reglagesFonction('second-degre'))],
    phrases: fonctions.map(decrireFonction),
  },
  {
    nom: 'chute',
    explications: () => HAUTEURS.flatMap((hauteur) => ASTRES.map((astre) => expliquerChute({ hauteur, astre: astre.id }))),
    reglages: Object.values(REGLAGES_CHUTE),
    phrases: [SENS_DE_LA_DUREE],
  },
  {
    nom: 'triangle',
    explications: () => triangle.tousLesReglages().map(triangle.expliquerTriangle),
    reglages: Object.values(triangle.REGLAGES_TRIANGLE),
    phrases: [triangle.SENS_DE_L_ANGLE],
  },
  {
    nom: 'droites',
    explications: () => droites.tousLesReglages().map(droites.expliquerDroites),
    reglages: Object.values(droites.REGLAGES_DROITES),
    phrases: [droites.SENS_DES_COORDONNEES, ...Array.from(new Set(droites.tousLesReglages().map(droites.decrireDroite)))],
  },
  {
    nom: 'tangente',
    explications: () => tangente.FONCTIONS.flatMap((f) => tangente.ABSCISSES.map((x0) => tangente.expliquerTangente({ fonction: f.id, x0 }))),
    reglages: Object.values(tangente.REGLAGES_TANGENTE),
    phrases: [tangente.SENS_DU_NOMBRE_DERIVE],
  },
  {
    nom: 'projectile',
    explications: () => projectile.tousLesReglages().map(projectile.expliquerProjectile),
    reglages: Object.values(projectile.REGLAGES_PROJECTILE),
    phrases: [projectile.SENS_DE_LA_PORTEE],
  },
  {
    nom: 'optique',
    explications: () => optique.tousLesReglages().map(optique.expliquerOptique),
    reglages: Object.values(optique.REGLAGES_OPTIQUE),
    phrases: [],
  },
  {
    nom: 'stats',
    explications: () => stats.tousLesReglages().map(stats.expliquerStats),
    reglages: [],
    phrases: [stats.SENS_DE_LA_MOYENNE],
  },
  {
    nom: 'complexes',
    explications: () => complexes.tousLesReglages().map(complexes.expliquerComplexes),
    reglages: Object.values(complexes.REGLAGES_COMPLEXES),
    phrases: [complexes.SENS_DES_TRANSFORMATIONS, ...Array.from(new Set(complexes.tousLesReglages().map(complexes.decrireZ)))],
  },
  {
    nom: 'ph',
    explications: () => ph.tousLesReglages().map(ph.expliquerPh),
    reglages: Object.values(ph.REGLAGES_PH),
    phrases: [ph.SENS_DU_PH],
  },
  {
    nom: 'pile',
    explications: () => pile.tousLesReglages().map(pile.expliquerPile),
    reglages: [],
    phrases: Array.from(new Set(pile.tousLesReglages().map(pile.decrirePile))),
  },
  {
    nom: 'genetique',
    explications: () =>
      genetique.CARACTERES.flatMap((k) =>
        [null, ...genetique.GENOTYPES].flatMap((p1) =>
          [null, ...genetique.GENOTYPES].map((p2) => genetique.expliquerGenetique({ caractere: k.id, p1, p2 })),
        ),
      ),
    reglages: Object.values(genetique.REGLAGES_GENETIQUE),
    // `Array.from`, et non un Set étalé sur plusieurs lignes : sous vitest, il rendait un tableau vide.
    phrases: Array.from(
      new Set(
        genetique.CARACTERES.flatMap((k) =>
          [null, ...genetique.GENOTYPES].flatMap((p1) =>
            [null, ...genetique.GENOTYPES].map((p2) => genetique.decrireDescendance({ caractere: k.id, p1, p2 })),
          ),
        ),
      ),
    ),
  },
]

/** Tous les réglages d'un labo, calculés une seule fois pour les quatre épreuves. */
const dejaCalcule = new Map<string, Explication[]>()
function toutesDe(labo: { nom: string; explications: () => Explication[] }): Explication[] {
  let liste = dejaCalcule.get(labo.nom)
  if (!liste) {
    liste = labo.explications()
    dejaCalcule.set(labo.nom, liste)
  }
  return liste
}

/** Un nom dit en mots : il commence par un mot d'au moins quatre lettres, et ne porte ni signe ni lettre isolée. */
const EN_MOTS = /^[A-ZÉÈÀ][a-zéèêàâîôûùç’]{3,}/
/**
 * « Angle θ », « Vitesse v », « Tension U », « Résistance R₁ », « x de A » : une
 * lettre du cours posée dans le nom. « L'angle A » et « le milieu de [AB] »
 * nomment un point du dessin : ce ne sont pas des lettres de formule.
 */
const LETTRE_DANS_LE_NOM = /^[a-zθ] | [a-zθ]$| [A-Z][₀-₉]$| [UI]$|[θΔ=÷×√]/
/** Deux noms du cours qui portent leur variable : « le coefficient de x² » ne se dit pas autrement. */
const NOMS_DU_COURS = new Set(['Coefficient de x²', 'Coefficient de x'])
/** Les lettres nues qu'une phrase ne doit pas porter sans les avoir nommées. */
const SYMBOLES = /[θΔ√²÷×]|\bsin\b|\bcos\b|\btan\b/

const mots = (phrase: string) => phrase.split(/\s+/).filter((m) => /[A-Za-zÀ-ÿ]/.test(m)).length

describe('les formules des labos, dites avant d’être écrites', () => {
  it.each(LABOS)('$nom : CHAQUE VALEUR A UN NOM EN MOTS, UNE VALEUR ET UNE PHRASE', (labo) => {
    const toutes = toutesDe(labo)
    expect(toutes.length).toBeGreaterThan(0)
    // Au moins un réglage montre des valeurs : un labo qui n'expliquerait rien passerait sinon.
    expect(toutes.some((e) => e.valeurs.length > 0)).toBe(true)
    const vues = new Set<string>()
    for (const { valeurs } of toutes) {
      // Le nom sert de clé à l'écran : deux valeurs du même nom, et React en perdrait une.
      expect(new Set(valeurs.map((v) => v.nom)).size).toBe(valeurs.length)
      for (const v of valeurs) {
        const cle = `${v.nom}|${v.lettre ?? ''}|${v.sens}`
        expect(v.valeur, v.nom).not.toMatch(/undefined|NaN|null|Infinity|^\s*$/)
        // Le signe moins du clavier n'est pas celui des mathématiques.
        expect(v.valeur, v.nom).not.toMatch(/(^|[ (])-\d/)
        // Ni un zéro négatif : « x = −0 » se lisait sous une droite qui passe par l'origine.
        expect(v.valeur, v.nom).not.toMatch(/−0(?![,\d])/)
        if (vues.has(cle)) continue
        vues.add(cle)
        expect(v.nom, v.nom).toMatch(EN_MOTS)
        expect(v.nom, v.nom).not.toMatch(LETTRE_DANS_LE_NOM)
        expect(v.sens, v.nom).toMatch(/[.]$/)
        expect(mots(v.sens), v.sens).toBeGreaterThanOrEqual(4)
        // La phrase dit, elle ne recalcule pas : aucun symbole que le nom n'a pas présenté.
        // (Une demi-équation de la pile, « Zn → Zn²⁺ + 2 e⁻ », est une écriture chimique : elle reste.)
        if (!v.sens.includes('→')) expect(v.sens, v.sens).not.toMatch(SYMBOLES)
        // La lettre du cours est courte : un symbole, pas une seconde phrase.
        if (v.lettre) expect(v.lettre.length, v.lettre).toBeLessThanOrEqual(8)
      }
    }
  }, 60_000)

  it.each(LABOS)('$nom : LA FORMULE VIENT EN MOTS, LES LETTRES APRÈS', (labo) => {
    const formules = new Map<string, NonNullable<Explication['formule']>>()
    for (const e of toutesDe(labo)) if (e.formule) formules.set(`${e.formule.mots}|${e.formule.lettres ?? ''}`, e.formule)
    for (const f of formules.values()) {
      // Des mots : au moins trois, dont un long. « I = U ÷ (R₁ + R₂) » n'en a aucun.
      expect(mots(f.mots), f.mots).toBeGreaterThanOrEqual(3)
      expect(f.mots, f.mots).toMatch(/[a-zéèêàç]{6,}/)
      expect(f.mots, f.mots).toMatch(/[.]$/)
      // Les lettres n'existent jamais seules, et ne répètent pas les mots.
      if (f.lettres) expect(f.lettres).not.toBe(f.mots)
    }
  }, 60_000)

  it.each(LABOS)('$nom : UN RÉGLAGE SE NOMME EN MOTS, ET SA LETTRE RESTE À PART', ({ reglages, phrases }) => {
    for (const r of reglages) {
      expect(r.libelle, r.libelle).toMatch(EN_MOTS)
      if (!NOMS_DU_COURS.has(r.libelle)) expect(r.libelle, r.libelle).not.toMatch(LETTRE_DANS_LE_NOM)
      if (r.lettre) expect(r.lettre.length).toBeLessThanOrEqual(3)
      if (r.sens) {
        expect(r.sens, r.libelle).toMatch(/[.]$/)
        expect(r.sens, r.sens).not.toMatch(SYMBOLES)
      }
    }
    for (const phrase of phrases) {
      expect(phrase.length, phrase).toBeGreaterThan(10)
      expect(phrase, phrase).toMatch(/[.]$/)
      expect(phrase, phrase).not.toMatch(SYMBOLES)
    }
  })

  it('UNE PHRASE TIENT EN VINGT MOTS, ET NE TUTOIE PERSONNE', () => {
    const toutes = LABOS.flatMap((l) => [
      ...toutesDe(l).flatMap((e) => [...e.valeurs.map((v) => v.sens), ...(e.formule ? [e.formule.mots] : [])]),
      ...l.reglages.flatMap((r) => (r.sens ? [r.sens] : [])),
      ...l.phrases,
    ])
    const uniques = Array.from(new Set(toutes))
    // La garde n'est pas aveugle : elle lit bien des dizaines de phrases différentes.
    expect(uniques.length).toBeGreaterThan(80)
    for (const texte of uniques) {
      for (const phrase of texte.split(/(?<=[.])\s+/)) expect(mots(phrase), phrase).toBeLessThanOrEqual(20)
      expect(texte, texte).not.toMatch(/\b(tu|ton|ta|tes|toi)\b/i)
    }
  }, 60_000)

  it('LE CALCUL DE LA DROITE DIT VRAI : ELLE MONTE DE CE QU’ANNONCE SON COEFFICIENT', () => {
    const e = { ax: -4, ay: -1, bx: 3, by: 2 }
    const valeurs = droites.expliquerDroites(e).valeurs
    expect(valeurs.find((v) => v.nom === 'Vecteur AB')?.sens).toBe('Pour aller de A à B : 7 vers la droite et 3 vers le haut.')
    expect(valeurs.find((v) => v.nom === 'Coefficient directeur')?.sens).toBe('Quand on avance de 1 vers la droite, la droite monte de 3/7.')
    // B à gauche de A, et plus haut : le vecteur recule, mais la droite descend bien vers la droite.
    const retour = droites.expliquerDroites({ ax: 2, ay: 0, bx: -2, by: 2 }).valeurs
    expect(retour.find((v) => v.nom === 'Vecteur AB')?.sens).toBe('Pour aller de A à B : 4 vers la gauche et 2 vers le haut.')
    expect(retour.find((v) => v.nom === 'Coefficient directeur')?.sens).toBe('Quand on avance de 1 vers la droite, la droite descend de 1/2.')
    // Une droite verticale n'a ni coefficient ni équation « y = ax + b ».
    const verticale = droites.expliquerDroites({ ax: 1, ay: -2, bx: 1, by: 3 })
    expect(verticale.valeurs.find((v) => v.nom === 'Coefficient directeur')?.valeur).toBe('aucun')
    expect(verticale.valeurs.find((v) => v.nom === 'Vecteur AB')?.sens).toBe('Pour aller de A à B : 5 vers le haut.')
    expect(verticale.formule).toBeUndefined()
    // Deux points confondus : rien à expliquer, la phrase du haut dit quoi faire.
    expect(droites.expliquerDroites({ ax: 1, ay: 1, bx: 1, by: 1 })).toEqual({ valeurs: [] })
  })

  it('DES VALEURS JUSTES SUR DES CAS CONNUS', () => {
    // Le triangle 3, 4, 5.
    const t = triangle.expliquerTriangle({ adjacent: 4, oppose: 3 }).valeurs
    expect(t.map((v) => v.valeur)).toEqual(['5', '3/5 = 0,6', '4/5 = 0,8', '3/4 = 0,75'])
    // 12 V sur 240 Ω + 120 Ω : 8 V aux bornes de la première résistance.
    expect(expliquerOhm({ tension: 12, r1: 240, ferme: true }).valeurs[1]?.valeur).toBe('8 V')
    // 20 m sur Terre : 2,02 s, et 19,8 m/s à l'arrivée.
    const chute = expliquerChute({ hauteur: 20, astre: 'terre' }).valeurs
    expect(chute.map((v) => v.valeur)).toEqual(['9,8 m/s²', '2,02 s', '19,8 m/s'])
    // x² − 2x − 3 : deux racines, −1 et 3, et un sommet en (1 ; −4).
    const f = expliquerFonction({ forme: 'second-degre', a: 1, b: -2, c: -3 }).valeurs
    expect(f.map((v) => v.valeur)).toEqual(['16', '−1 et 3', '(1 ; −4)'])
    expect(f[2]?.sens).toBe('Le point le plus bas de la parabole : le point jaune.')
    // Sans racine : le mot est écrit, la ligne ne disparaît pas.
    expect(expliquerFonction({ forme: 'second-degre', a: 1, b: 0, c: 1 }).valeurs[1]?.valeur).toBe('aucune')
    // z = 3 + 4i : module 5, conjugué 3 − 4i.
    const z = complexes.expliquerComplexes({ a: 3, b: 4 }).valeurs
    expect(z[0]?.valeur).toBe('5')
    expect(z[2]?.valeur).toBe('3 − 4i')
    // Zinc et cuivre : le zinc est la borne négative.
    const p = pile.expliquerPile({ gauche: 'cu', droite: 'zn', pont: true }).valeurs
    expect(p.map((v) => v.valeur)).toEqual(['Zinc', 'Cuivre'])
    // Deux notes à égalité : la série a plusieurs modes, pas aucun (revue du 24/12).
    const classe = stats.expliquerStats({ effectifs: [2, 2, 1, 0, 0] })
    expect(classe.valeurs.find((v) => v.nom === 'Mode')?.valeur).toBe('plusieurs')
    expect(classe.formule?.ici).toBe('(2 × 8 + 2 × 10 + 1 × 12) ÷ 5 = 48 ÷ 5 = 9,6')
    // Une classe vide : la règle reste, sans calcul posé.
    expect(stats.expliquerStats({ effectifs: [0, 0, 0, 0, 0] })).toEqual({ valeurs: [], formule: { mots: 'Moyenne = somme des notes ÷ nombre d’élèves.' } })
  })

  it('À L’ÉCRAN : LES VALEURS, PUIS LES MOTS, PUIS LES LETTRES', () => {
    const communs = lire('labo/communs.tsx')
    const piece = communs.slice(communs.indexOf('export function Valeurs('), communs.indexOf('export function useDefisDuLabo'))
    const rang = (texte: string) => {
      const i = piece.indexOf(texte)
      expect(i, texte).toBeGreaterThan(-1)
      return i
    }
    expect(rang('labo__valeurs-liste')).toBeLessThan(rang('{formule.mots}'))
    expect(rang('{formule.mots}')).toBeLessThan(rang('En lettres : {formule.lettres}'))
    // Le nom, puis sa lettre : jamais l'inverse.
    expect(rang('{v.nom}')).toBeLessThan(rang('<Lettre lettre={v.lettre} />'))
    // La lettre n'entre pas dans le nom annoncé au lecteur d'écran.
    for (const nom of ['Choix', 'Curseur', 'Cran']) {
      const debut = communs.indexOf(`export function ${nom}`)
      const corps = communs.slice(debut, communs.indexOf('\nexport function', debut + 10))
      expect(corps, nom).toContain('aria-label={libelle}')
      expect(corps, nom).toContain('<Lettre lettre={lettre} />')
    }
  })

  it('CHAQUE LABO QUI CALCULE MONTRE SES VALEURS, ET PLUS AUCUNE FORMULE NUE', () => {
    const tableau = lire('labo/LaboTableau.tsx')
    for (const appel of ['<Valeurs {...expliquerOhm(etat)} />', '<Valeurs {...expliquerFonction(etat)} />', '<Valeurs {...expliquerChute(etat)} />']) {
      expect(tableau).toContain(appel)
    }
    const vues = ['Triangle', 'Droites', 'Tangente', 'Projectile', 'Optique', 'Stats', 'Complexes', 'Ph', 'Pile', 'Genetique']
    for (const vue of vues) {
      const source = lire(`labo/labos/${vue}.tsx`)
      expect(source, vue).toMatch(/<Valeurs \{\.\.\.expliquer\w+\(etat\)\} \/>/)
      // Les valeurs viennent après les réglages, et avant les défis.
      expect(source.indexOf('<Valeurs '), vue).toBeLessThan(source.indexOf('<PanneauDefis'))
      expect(source.indexOf('<Valeurs '), vue).toBeGreaterThan(source.lastIndexOf('<Lecture'))
    }
    // Une ligne « sin = opposé ÷ hypoténuse · cos = … » ou « I = U ÷ (R₁ + R₂) » ne revient pas.
    for (const source of [tableau, ...vues.map((v) => lire(`labo/labos/${v}.tsx`))]) {
      const nues = source.split('\n').filter((l) => l.includes('className="labo__formule"') && /[=÷√²]/.test(l.replace('className="labo__formule"', '')))
      expect(nues).toEqual([])
      // Ni un nom de réglage réduit à une lettre.
      expect(source).not.toMatch(/libelle="(x|a|b|c|[A-Za-zé’ ]+ [a-zθU])"/)
      expect(source).not.toContain('<Curseur libelle={cle}')
    }
  })
})
