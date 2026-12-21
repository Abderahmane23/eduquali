import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { OlympiadesMoi } from './api/server'
import { passagesManquants } from './components/ChouetteDeLAccueil'
import { pasDuChrono } from './lib/chronoDuTest'
import { deLaMatiere } from './lib/format'
import { gainDepuis } from './lib/gainDepuis'

const lire = (chemin: string) => readFileSync(new URL(`./${chemin}`, import.meta.url), 'utf-8')

/**
 * La chouette dans les pages (21/12 au soir) : dix pistes, six lots, et ce
 * que leurs relectures ont trouvé. Les règles tiennent en trois lignes :
 * une phrase vraie ou rien ; des chiffres réels, jamais de « % » ; une seule
 * chouette par vue.
 */
describe('la chouette dans les pages', () => {
  it('LE GAIN DEPUIS LA DERNIÈRE LECTURE EST MUET LA PREMIÈRE FOIS, ET QUAND RIEN NE MONTE', () => {
    expect(gainDepuis(null, 12)).toBe(0)
    expect(gainDepuis('12', 15)).toBe(3)
    expect(gainDepuis('15', 15)).toBe(0)
    expect(gainDepuis('15', 9)).toBe(0)
    expect(gainDepuis('pas un nombre', 4)).toBe(0)
  })

  it('LES PASSAGES QUI MANQUENT À L’ÉQUIPE SUIVENT LA RÈGLE DU RELAIS DU SERVEUR', () => {
    const moi = (membres: number, participants: number, plus: Partial<OlympiadesMoi> = {}): OlympiadesMoi =>
      ({
        saison: null,
        equipe: { nom: '10e A', membres, participants, relais: false, or: 0, argent: 0, bronze: 0, etapes: 1, ville: 'Kindia' },
        epreuve: { quizId: 'q', titre: 'Épreuve 3', faite: false, note: null },
        relais: { sur: 10, au_moins: 8 },
        ...plus,
      }) as OlympiadesMoi
    // Huit sur dix : dix membres en demandent huit, quinze en demandent douze.
    expect(passagesManquants(moi(10, 6))).toBe(2)
    expect(passagesManquants(moi(15, 11))).toBe(1)
    // Sept membres : 5,6 arrondi à six, comme `relaisComplet` côté serveur.
    expect(passagesManquants(moi(7, 0))).toBe(6)
    // Le relais est complet, ou le serveur le dit complet : rien à annoncer.
    expect(passagesManquants(moi(10, 8))).toBeNull()
    expect(passagesManquants(moi(10, 6, { equipe: { ...moi(10, 6).equipe!, relais: true } }))).toBeNull()
    // Épreuve déjà passée, pas d'épreuve, pas d'équipe.
    expect(passagesManquants(moi(10, 6, { epreuve: { quizId: 'q', titre: 'É', faite: true, note: 12 } }))).toBeNull()
    expect(passagesManquants(moi(10, 6, { epreuve: null }))).toBeNull()
    expect(passagesManquants(moi(10, 6, { equipe: null }))).toBeNull()
  })

  it('« DE MATHÉMATIQUES », « D’ANGLAIS » : UNE SEULE RÈGLE D’ÉLISION', () => {
    expect(deLaMatiere('Mathématiques')).toBe(' de Mathématiques')
    expect(deLaMatiere('Anglais')).toBe(' d’Anglais')
    expect(deLaMatiere('Histoire')).toBe(' d’Histoire')
    expect(deLaMatiere('Économie')).toBe(' d’Économie')
    expect(deLaMatiere(undefined)).toBe('')
    expect(deLaMatiere('  ')).toBe('')
    // Une seule écriture : l'accueil et /direct s'en servent.
    expect(lire('screens/Live.tsx')).toContain('deLaMatiere(seance.subject?.name)')
    expect(lire('components/ChouetteDeLAccueil.tsx')).toContain("from '../lib/format'")
  })

  it('LE TEST DU PROFESSEUR NE PART PLUS VIDE À « COMMENCER LE TEST »', () => {
    const base = { parti: true, fini: false, bloque: false }
    // Le défaut : le temps valait zéro avant d'être réglé, et la copie partait.
    expect(pasDuChrono({ ...base, reste: null })).toBe('rien')
    expect(pasDuChrono({ ...base, reste: 300 })).toBe('compter')
    expect(pasDuChrono({ ...base, reste: 0 })).toBe('envoyer')
    // Pas de second envoi pendant un envoi, ni après une erreur.
    expect(pasDuChrono({ ...base, bloque: true, reste: 0 })).toBe('rien')
    expect(pasDuChrono({ ...base, fini: true, reste: 0 })).toBe('rien')
    expect(pasDuChrono({ ...base, parti: false, reste: 0 })).toBe('rien')
    const ecran = lire('screens/Tests.tsx')
    expect(ecran).toContain('useState<number | null>(null)')
    expect(ecran).toContain('pasDuChrono({')
    // Sans le test (lecture ratée), pas de départ : le chronomètre ne s'armerait pas.
    expect(ecran).toContain('<Button block disabled={!test} onClick={() => setStarted(true)}>')
    // Le décompte suit l'heure de fin, pas un minuteur que chaque clic relance.
    expect(ecran).toContain('finA.current - Date.now()')
    expect(ecran).not.toMatch(/\[started, remaining, result, submit/)
    // Sous le seuil, le seuil se lit encore (hors de la bulle).
    expect(ecran).toContain('Il faut {result.passingScore} % pour valider.')
  })

  it('UNE SEULE CHOUETTE PAR VUE', () => {
    // /direct : la chouette qui écoute passe devant celle du paiement et celle de l'état vide.
    const direct = lire('screens/Live.tsx')
    expect(direct).toContain('export const ChouetteDejaLa = createContext<ChouetteDeLaVue>({ dejaLa: false })')
    // Deux places confirmées dans la même visite : seule la dernière porte la chouette.
    expect(direct).toContain('vue.dejaLa || (annoncer !== undefined && vue.tenue !== seance.id)')
    expect(direct).toContain('salleOuverte || confirmee')
    const accueil = lire('screens/Famille.tsx')
    expect(accueil).toContain('<ChouetteDejaLa.Provider value={CHOUETTE_DE_L_ACCUEIL}>')
    // L'accueil : quand celle du haut parle, « Pour bien commencer » garde son paragraphe.
    expect(accueil).toContain('sansChouette={eleve && voix !== null}')
    expect(lire('screens/Dashboard.tsx')).toContain('sansChouette={placesEnPlus > 0 || achatsEnPlus > 0}')
    // « Reprendre » attend le choix de la chouette : la carte ne change pas sous les yeux.
    expect(lire('components/Reprendre.tsx')).toContain('epreuveDite === undefined')
  })

  it('LA MÉMOIRE DE LA CHOUETTE EST RANGÉE PAR COMPTE', () => {
    // Deux élèves sur un même téléphone : le rang de l'un ne félicite pas l'autre.
    const chouette = lire('components/ChouetteDeLAccueil.tsx')
    expect(chouette).toContain('`rang-vu:${compte}`')
    expect(chouette).toContain('`derniere-visite:${compte}`')
    expect(chouette).not.toMatch(/lire\('rang-vu'\)|ecrire\('derniere-visite'/)
    expect(lire('screens/Famille.tsx')).toContain('compte={session.userId}')
    for (const f of ['screens/Dashboard.tsx', 'screens/Ecole.tsx', 'screens/Promotions.tsx']) {
      expect(lire(f), f).toMatch(/useGainDepuis\(\s*`[a-z-]+:\$\{session\?\.(teacherId|userId) \?\? ''\}`/)
    }
  })

  it('LES OLYMPIADES DE L’ÉLÈVE SE LISENT UNE FOIS POUR TOUT L’ACCUEIL', () => {
    expect(lire('screens/Famille.tsx').match(/olympiades\.moi\(\)/g)).toHaveLength(1)
    for (const f of ['components/Reprendre.tsx', 'components/InvitationOlympiades.tsx', 'components/ChouetteDeLAccueil.tsx']) {
      expect(lire(f), f).not.toContain('olympiades.moi()')
    }
  })

  it('UNE PHRASE VRAIE OU RIEN : CE QUE LES RELECTURES ONT RETIRÉ', () => {
    // « A commencé » quand le professeur a ouvert la séance, pas à l'heure prévue.
    expect(lire('screens/Famille.tsx')).toContain("commencee: seanceOuverte.status === 'LIVE'")
    // Aucun message ne part au règlement d'un retrait : la bulle ne le promet pas.
    expect(lire('screens/Revenue.tsx')).not.toContain('Vous serez prévenu')
    // Le serveur compte des vues, pas des familles.
    expect(lire('screens/Promotions.tsx')).not.toContain('familles de plus')
    // Une vidéo en échec n'est pas « une première vidéo ».
    expect(lire('screens/CourseStudio.tsx')).toContain('deposees > 0')
  })

  it('AUCUNE BULLE DE LA CHOUETTE NE PARLE EN « % »', () => {
    const dossiers = ['screens', 'components', 'labo', 'fiches']
    let bulles = 0
    for (const dossier of dossiers) {
      for (const fichier of readdirSync(new URL(`./${dossier}/`, import.meta.url))) {
        if (!fichier.endsWith('.tsx')) continue
        const source = lire(`${dossier}/${fichier}`)
        for (const [bulle] of source.matchAll(/<MotDeChouette[\s\S]*?<\/MotDeChouette>/g)) {
          bulles += 1
          expect(bulle, `${dossier}/${fichier}`).not.toMatch(/%/)
        }
      }
    }
    // Le filet attrape bien quelque chose.
    expect(bulles).toBeGreaterThan(40)
  })
})
