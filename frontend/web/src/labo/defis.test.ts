import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ASTRES, HAUTEURS, REACTIONS, RESISTANCES_R1, TENSIONS, type EtatFonction, type EtatOhm } from './calculs'
import { DEFIS_PAR_JOUR, defisDuJour, type EtatChute } from './defis'

/** Les soixante jours qui suivent le 21/12/2026. */
const JOURS = Array.from({ length: 60 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 21 + i))
  return d.toISOString().slice(0, 10)
})

/* Tous les réglages possibles de chaque labo. */
const OHM: EtatOhm[] = TENSIONS.flatMap((tension) => RESISTANCES_R1.map((r1) => ({ tension, r1, ferme: true })))
const PENTES = Array.from({ length: 13 }, (_, i) => -3 + i * 0.5)
const ENTIERS = Array.from({ length: 13 }, (_, i) => i - 6)
const FONCTIONS: EtatFonction[] = [
  ...PENTES.flatMap((a) => ENTIERS.map((b) => ({ forme: 'affine' as const, a, b, c: 0 }))),
  ...PENTES.flatMap((a) => ENTIERS.flatMap((b) => ENTIERS.map((c) => ({ forme: 'second-degre' as const, a, b, c })))),
]
const CHUTE: EtatChute[] = ASTRES.flatMap((a) => HAUTEURS.map((hauteur) => ({ hauteur, astre: a.id, arrivee: true })))

/*
 * Trois épreuves parcourent soixante jours de défis et tous les réglages :
 * c'est du calcul, deux à trois secondes sur un poste au repos. Sur un poste
 * chargé (23/12 : 74 % de processeur pris par d'autres programmes) elles
 * dépassaient les 5 s par défaut, et la suite échouait sur du code intact.
 * Leur durée ne mesure rien : elles ont un délai à elles.
 */
const DELAI_DU_CALCUL = 30_000

/**
 * Les défis du jour (21/12) : cinq par labo, différents, et chacun
 * réalisable avec les réglages du labo. Une consigne impossible ferait
 * perdre confiance dans tout le labo.
 */
describe('les défis du jour des laboratoires', () => {
  it('CINQ DÉFIS PAR LABO ET PAR JOUR, AUX CONSIGNES DIFFÉRENTES', () => {
    for (const jour of JOURS) {
      const d = defisDuJour(jour)
      for (const [labo, liste] of Object.entries(d) as [string, { id: string; consigne: string }[]][]) {
        expect(liste.length, `${jour} ${labo}`).toBe(DEFIS_PAR_JOUR)
        expect(new Set(liste.map((x) => x.consigne)).size, `${jour} ${labo}`).toBe(DEFIS_PAR_JOUR)
        for (const x of liste) expect(x.id).toMatch(/^\d{4}-\d{2}-\d{2}-[0-4]$/)
      }
    }
  }, DELAI_DU_CALCUL)

  it('CHAQUE DÉFI TIRÉ A UN RÉGLAGE QUI LE RÉUSSIT', () => {
    for (const jour of JOURS) {
      const d = defisDuJour(jour)
      for (const x of d.ohm) expect(OHM.some((e) => x.reussi(e)), `${jour} ${x.consigne}`).toBe(true)
      for (const x of d.fonctions) expect(FONCTIONS.some((e) => x.reussi(e)), `${jour} ${x.consigne}`).toBe(true)
      for (const x of d.chute) expect(CHUTE.some((e) => x.reussi(e)), `${jour} ${x.consigne}`).toBe(true)
      for (const x of d.chimie) {
        const r = REACTIONS.find((y) => y.id === x.cible)!
        expect(x.reussi({ reaction: r.id, coefs: r.solution }), `${jour} ${x.consigne}`).toBe(true)
      }
    }
  }, DELAI_DU_CALCUL)

  it('LES DÉFIS CHANGENT D’UN JOUR À L’AUTRE, ET SONT LES MÊMES POUR TOUT LE MONDE LE MÊME JOUR', () => {
    const a = defisDuJour('2026-12-21')
    const b = defisDuJour('2026-12-22')
    expect(defisDuJour('2026-12-21').ohm.map((x) => x.consigne)).toEqual(a.ohm.map((x) => x.consigne))
    for (const labo of ['ohm', 'fonctions', 'chimie', 'chute'] as const) {
      expect(a[labo].map((x) => x.consigne), labo).not.toEqual(b[labo].map((x) => x.consigne))
    }
  })

  it('AUCUNE CONSIGNE NE REVIENT DEUX JOURS DE SUITE DANS UN CYCLE', () => {
    // Une semaine d'électricité, de maths et de physique sans redite ;
    // la chimie, à quatorze réactions, tient deux jours.
    const semaine = JOURS.slice(3, 10).map((j) => defisDuJour(j))
    for (const labo of ['ohm', 'fonctions', 'chute'] as const) {
      const toutes = semaine.flatMap((d) => d[labo].map((x) => x.consigne))
      expect(new Set(toutes).size, labo).toBe(toutes.length)
    }
    expect(REACTIONS.length).toBe(14)
    // Les deux jours d'un même cycle de chimie ne partagent aucune réaction.
    const memeCycle = (a: string, b: string) =>
      Math.floor(Date.parse(a) / 86_400_000 / 2) === Math.floor(Date.parse(b) / 86_400_000 / 2)
    for (let i = 1; i < JOURS.length; i++) {
      if (!memeCycle(JOURS[i - 1]!, JOURS[i]!)) continue
      const hier = new Set(defisDuJour(JOURS[i - 1]!).chimie.map((x) => x.consigne))
      expect(defisDuJour(JOURS[i]!).chimie.some((x) => hier.has(x.consigne)), JOURS[i]).toBe(false)
    }
  }, DELAI_DU_CALCUL)

  it('LE SERVEUR ACCEPTE CE FORMAT D’IDENTIFIANT, ET RIEN D’AUTRE', () => {
    const serveur = readFileSync(new URL('../../../../backend/api/_lib/labo.ts', import.meta.url), 'utf-8')
    expect(serveur).toContain(String.raw`/^(\d{4}-\d{2}-\d{2})-([0-4])$/`)
  })
})
