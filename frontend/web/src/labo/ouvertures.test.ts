import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { defisDuJour, ouverture, OUVERTURES_FONCTIONS, tirer, type Candidat } from './defis'
import { candidatsDroites, DEPART as DROITES } from './labos/droites.regles'
import { candidatsOptique, OUVERTURES as OPTIQUE } from './labos/optique.regles'
import { candidatsPh, ouverturesPh } from './labos/ph.regles'
import { candidatsPile, DEPART as PILE } from './labos/pile.regles'
import { candidatsProjectile } from './labos/projectile.regles'
import { candidatsTangente, ouverturesTangente } from './labos/tangente.regles'

/*
 * Un labo ne s'ouvre jamais sur un défi déjà gagné (24/12, revue de code).
 *
 * Cinq labos des lots 1 et 2 s'ouvraient sur un réglage qui réussissait un
 * défi : la pile zinc-cuivre donnait 1,10 V, et « Montez une pile de 1,10 V »
 * tombait huit fois sur cinquante et une. Dix points en ouvrant la page.
 *
 * Deux barrières : le réglage de l'ouverture ne réussit aucun défi du jour,
 * et rien n'est vérifié avant le premier geste. Les lots 3 et 4 ont leurs
 * propres épreuves (`lot3.test.ts`, `lot4.test.ts`).
 */
const JOURS = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10))
const LONG = 30_000
const lire = (chemin: string) => readFileSync(`src/labo/${chemin}`, 'utf-8')

/** Les consignes du jour que ce réglage réussit, sur cent vingt jours. */
function gagnesALOuverture<E>(labo: Parameters<typeof tirer>[1], candidats: Candidat<E>[], essais: readonly E[]): string[] {
  const gagnes: string[] = []
  for (const jour of JOURS) {
    const defis = tirer(jour, labo, candidats)
    const depart = ouverture(defis, essais)
    for (const defi of defis) if (defi.reussi(depart)) gagnes.push(`${jour} · ${defi.consigne}`)
  }
  return gagnes
}

describe('un labo ne s’ouvre jamais sur un défi déjà gagné', () => {
  it('LE PREMIER RÉGLAGE NEUTRE EST PRIS, ET LE PREMIER DE LA LISTE À DÉFAUT', () => {
    const defis = [{ reussi: (n: number) => n === 1 }, { reussi: (n: number) => n === 2 }]
    expect(ouverture(defis, [1, 2, 3, 4])).toBe(3)
    expect(ouverture(defis, [5, 1])).toBe(5)
    // Aucun réglage neutre : on ne casse pas le labo pour autant.
    expect(ouverture(defis, [1, 2])).toBe(1)
    expect(ouverture([], [7, 8])).toBe(7)
  })

  it('DROITES ET PILE : UN RÉGLAGE FIXE, NEUTRE POUR TOUTES LES CONSIGNES', () => {
    expect(candidatsDroites().filter((c) => c.reussi(DROITES)).map((c) => c.consigne)).toEqual([])
    expect(candidatsPile().filter((c) => c.reussi(PILE)).map((c) => c.consigne)).toEqual([])
    // Deux points distincts : la droite se trace dès l'ouverture.
    expect(DROITES.ax === DROITES.bx && DROITES.ay === DROITES.by).toBe(false)
    expect(lire('labos/Droites.tsx')).toContain('useState<EtatDroites>(DEPART)')
    expect(lire('labos/Pile.tsx')).toContain('useState<EtatPile>(DEPART)')
  })

  it('TANGENTE, pH ET LENTILLE : AUCUN RÉGLAGE N’EST NEUTRE POUR TOUT, ON CHOISIT SELON LES DÉFIS DU JOUR', () => {
    expect(gagnesALOuverture('tangente', candidatsTangente(), ouverturesTangente())).toEqual([])
    expect(gagnesALOuverture('ph', candidatsPh(), ouverturesPh())).toEqual([])
    expect(gagnesALOuverture('optique', candidatsOptique(), OPTIQUE)).toEqual([])
    expect(lire('labos/Tangente.tsx')).toContain('useState<EtatTangente>(() => ouverture(defis, ouverturesTangente()))')
    expect(lire('labos/Ph.tsx')).toContain('useState<EtatPh>(() => ouverture(defis, ouverturesPh()))')
    expect(lire('labos/Optique.tsx')).toContain('useState<EtatOptique>(() => ouverture(defis, OUVERTURES))')
    // La lentille s'ouvre sur une image réelle : l'objet est toujours au-delà du foyer.
    expect(OPTIQUE.every((e) => e.d > e.f)).toBe(true)
  }, LONG)

  it('LE PROJECTILE NE COMPTE QU’APRÈS LE TIR', () => {
    const avantLeTir = { angle: 30, vitesse: 20, arrivee: false }
    expect(candidatsProjectile().filter((c) => c.reussi(avantLeTir)).map((c) => c.consigne)).toEqual([])
    expect(lire('labos/Projectile.tsx')).toContain('useState<EtatProjectile>({ angle: 30, vitesse: 20, arrivee: false })')
  })

  it('LES QUATRE PREMIERS LABOS AUSSI', () => {
    const tableau = lire('LaboTableau.tsx')
    expect(tableau).toContain('useState<EtatOhm>({ tension: 12, r1: 240, ferme: false })')
    expect(tableau).toContain('useState<EtatFonction>(() => ouverture(defis, OUVERTURES_FONCTIONS))')
    expect(tableau).toContain("useState<EtatChute>({ hauteur: 20, astre: 'terre', arrivee: false })")
    const gagnes: string[] = []
    for (const jour of JOURS) {
      const d = defisDuJour(jour)
      for (const x of d.ohm) if (x.reussi({ tension: 12, r1: 240, ferme: false })) gagnes.push(x.consigne)
      const fonction = ouverture(d.fonctions, OUVERTURES_FONCTIONS)
      for (const x of d.fonctions) if (x.reussi(fonction)) gagnes.push(x.consigne)
      for (const x of d.chute) if (x.reussi({ hauteur: 20, astre: 'terre', arrivee: false })) gagnes.push(x.consigne)
    }
    expect(gagnes).toEqual([])
  }, LONG)

  it('ET RIEN N’EST VÉRIFIÉ AVANT LE PREMIER GESTE', () => {
    const communs = lire('communs.tsx')
    const verifier = communs.slice(communs.indexOf('export function useVerifier<E>'), communs.indexOf('export function PanneauDefis<E>'))
    expect(verifier).toContain('const ouverture = useRef(etat)')
    expect(verifier).toContain('if (etat !== ouverture.current) touche.current = true')
    // Le retour anticipé précède la boucle qui crédite.
    expect(verifier.indexOf('if (!touche.current) return')).toBeLessThan(verifier.indexOf('for (const d of defis)'))
    expect(verifier.indexOf('if (!touche.current) return')).toBeGreaterThan(0)
  })
})

describe('un défi réussi ne perd pas ses points', () => {
  const communs = lire('communs.tsx')

  it('LA LISTE DU TÉLÉPHONE EST CELLE DU COMPTE', () => {
    expect(lire('LaboTableau.tsx')).toContain('useDefisFaits(mode, session?.userId ?? null)')
    expect(communs).toContain("const liste = cleDuCompte(mode === 'compte' ? compte : null)")
    // Plus de clé unique écrite en dur dans la pièce commune.
    expect(communs).not.toContain("getItem('labo-defis')")
  })

  it('À L’OUVERTURE, CE QUE LE SERVEUR NE CONNAÎT PAS LUI REPART', () => {
    expect(communs).toContain('for (const manquant of aEnvoyer(local, serveur, aujourdHui))')
    // Les défis du visiteur passent au compte, puis quittent la liste du visiteur.
    expect(communs).toContain('const duVisiteur = liste === CLE_VISITEUR ? [] : lire(CLE_VISITEUR)')
    expect(communs).toContain('if (duVisiteur.length > 0) effacer(CLE_VISITEUR)')
    // Le réseau qui revient relance l'envoi, et l'écoute est retirée en quittant.
    expect(communs).toContain("window.addEventListener('online', auRetour)")
    expect(communs).toContain("window.removeEventListener('online', auRetour)")
    // Un échec de réseau arrête l'envoi sans rien jeter ; seul un refus (400) retire le défi.
    expect(communs).toMatch(/if \(cause instanceof ApiError && cause\.status === 400\) refuses\.add\(manquant\)\s+else break/)
  })

  it('SANS RÉSEAU, LA CHOUETTE DIT QUE LES POINTS ARRIVERONT', () => {
    expect(communs).toContain('return { points: 0, plafond: false, attente: !refuse }')
    expect(communs).toContain('Défi réussi. Vos points seront ajoutés dès que le réseau revient.')
  })
})
