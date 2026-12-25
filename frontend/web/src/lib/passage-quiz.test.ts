import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { enMots, envoyerLesReponses, estUneCoupure, garderPassage, lirePassage, oublierPassage, type ReponseEnAttente } from './passage-quiz'
import { adresseQuiReprend, ecrirePosition, noterPosition, positionDe } from './position-video'

/*
 * Le lot 2 du 25/12 : un quiz survit à une coupure, et une vidéo reprend à la
 * seconde. Le lot 3 : l'explication du professeur, et ni barre ni menu
 * pendant un passage.
 */
class Memoire {
  [cle: string]: unknown
  getItem(c: string) {
    return Object.prototype.hasOwnProperty.call(this, c) ? (this[c] as string) : null
  }
  setItem(c: string, v: string) {
    this[c] = String(v)
  }
  removeItem(c: string) {
    delete this[c]
  }
}

beforeEach(() => vi.stubGlobal('window', { localStorage: new Memoire() }))
afterEach(() => vi.unstubAllGlobals())

const lire = (c: string) => readFileSync(`src/${c}`, 'utf-8')
const reponse = (rang: number, etapeId = `e${rang}`): ReponseEnAttente => ({
  etapeId,
  rang,
  envoi: ['a'],
  expire: false,
  noms: { a: 'Conakry', b: 'Kindia' },
})

describe('un quiz qui survit à une coupure', () => {
  it('UNE COUPURE N’EST PAS UN REFUS DU SERVEUR', () => {
    expect(estUneCoupure(new ApiError('Pas de connexion au serveur.'))).toBe(true)
    expect(estUneCoupure(new TypeError('Failed to fetch'))).toBe(true)
    expect(estUneCoupure(new ApiError('Ce quiz n’est pas publié.', 409))).toBe(false)
  })

  it('LES RÉPONSES EN ATTENTE PARTENT DANS L’ORDRE, ET S’ARRÊTENT À LA PREMIÈRE COUPURE', async () => {
    const envoyees: string[] = []
    let coupe = false
    const corriger = vi.fn(async (r: ReponseEnAttente) => {
      if (coupe) throw new ApiError('Pas de connexion au serveur.')
      envoyees.push(r.etapeId)
      if (r.etapeId === 'e1') coupe = true
      return { juste: r.etapeId === 'e0', correctes: ['a'], pointsGagnes: 0, explication: 'Parce que.' }
    })
    const bilan = await envoyerLesReponses([reponse(0), reponse(1), reponse(2)], corriger)
    expect(envoyees).toEqual(['e0', 'e1'])
    expect(bilan.corrigees).toEqual([
      { rang: 0, statut: 'juste', correctes: ['Conakry'], explication: 'Parce que.' },
      { rang: 1, statut: 'fausse', correctes: ['Conakry'], explication: 'Parce que.' },
    ])
    // La troisième attend le prochain essai.
    expect(bilan.restent.map((r) => r.etapeId)).toEqual(['e2'])
  })

  it('UN REFUS NE SE REJOUE PAS : LA RÉPONSE COMPTE NON RÉPONDUE', async () => {
    const bilan = await envoyerLesReponses([reponse(0), reponse(1)], async (r) => {
      if (r.etapeId === 'e0') throw new ApiError('Cette étape n’existe plus.', 404)
      return { juste: true, correctes: ['b'], pointsGagnes: 80 }
    })
    expect(bilan.restent).toEqual([])
    expect(bilan.corrigees[0]).toEqual({ rang: 0, statut: 'manquee', correctes: [] })
    expect(bilan.corrigees[1]?.correctes).toEqual(['Kindia'])
    expect(bilan.points).toBe(80)
  })

  it('LE PASSAGE SE GARDE PAR COMPTE ET PAR QUIZ, ET S’OUBLIE', () => {
    garderPassage('moi', 'q1', { index: 3, parcours: [], attente: [reponse(2)], points: 0 })
    expect(lirePassage('moi', 'q1')?.index).toBe(3)
    expect(lirePassage('autre', 'q1')).toBeNull()
    expect(lirePassage('moi', 'q2')).toBeNull()
    oublierPassage('moi', 'q1')
    expect(lirePassage('moi', 'q1')).toBeNull()
  })

  it('LA CORRECTION S’ÉCRIT EN MOTS, Y COMPRIS POUR UN APPARIEMENT', () => {
    expect(enMots(['a', { libelle: 'Eau', paire: 'H₂O' }], { a: 'Conakry' })).toEqual(['Conakry', 'Eau → H₂O'])
  })

  it('L’ÉCRAN : GARDÉE PENDANT LA COUPURE, REPRISE, ENVOI AU RETOUR, IMAGES PRÉCHARGÉES', () => {
    const vue = lire('screens/Quiz.tsx')
    expect(vue).toContain('if (seGarde && estUneCoupure(cause)) {')
    expect(vue).toContain('Pas de réseau : votre réponse est gardée sur cet appareil.')
    expect(vue).toContain("window.addEventListener('online', auRetour)")
    expect(vue).toContain('const minuterie = window.setInterval(auRetour, 20_000)')
    expect(vue).toContain('Reprise à la question {index + 1} sur {total}.')
    expect(vue).toContain('if (e.imageUrl) new Image().src = e.imageUrl')
    // L'essai du professeur ne se garde jamais.
    expect(vue).toContain("const seGarde = !essai && compte !== ''")
    // Les bonnes réponses ne voyagent pas avec le quiz : le serveur corrige toujours.
    expect(vue).toContain('quizApi.corriger(r.etapeId, r.envoi, { essai: false, expire: r.expire })')
  })
})

describe('une vidéo reprend à la seconde', () => {
  it('LA POSITION SE GARDE, ET S’OUBLIE AU DÉBUT ET À LA FIN', () => {
    expect(positionDe('v1')).toBe(0)
    noterPosition('v1', 252.7, 600)
    expect(positionDe('v1')).toBe(252)
    // Les quinze dernières secondes : la vidéo est vue, elle repartira du début.
    noterPosition('v1', 590, 600)
    expect(positionDe('v1')).toBe(0)
    // Trois secondes : on venait de commencer.
    noterPosition('v1', 3, 600)
    expect(positionDe('v1')).toBe(0)
  })

  it('L’ADRESSE DU CADRE PORTE `startTime`, COMME LE DIT LA DOCUMENTATION DE CLOUDFLARE', () => {
    expect(adresseQuiReprend('https://customer-x.cloudflarestream.com/abc/iframe?token=t', 252)).toBe(
      'https://customer-x.cloudflarestream.com/abc/iframe?token=t&startTime=252',
    )
    expect(adresseQuiReprend('https://customer-x.cloudflarestream.com/abc/iframe', 0)).toBe('https://customer-x.cloudflarestream.com/abc/iframe')
    expect(ecrirePosition(252)).toBe('4 min 12 s')
    expect(ecrirePosition(3780)).toBe('1 h 03 min')
  })

  it('LE LECTEUR SUIT LA LECTURE PAR LE SCRIPT DE CLOUDFLARE', () => {
    const module = lire('lib/position-video.ts')
    expect(module).toContain("const SDK = 'https://embed.cloudflarestream.com/embed/sdk.latest.js'")
    for (const evenement of ["'timeupdate'", "'pause'", "'ended'"]) expect(module).toContain(`lecteur.addEventListener(${evenement}`)
    const vue = lire('screens/CoursePlayer.tsx')
    expect(vue).toContain('src={adresseQuiReprend(adresse.data.iframe, depart)}')
    expect(vue).toContain('Depuis le début')
  })
})

describe('le quiz qui apprend', () => {
  it('L’EXPLICATION S’ÉCRIT DANS L’ÉDITEUR, ET SE LIT APRÈS LA RÉPONSE', () => {
    const vue = lire('screens/Quiz.tsx')
    expect(vue).toContain('label="Explication (facultatif)"')
    expect(vue).toContain('explication: explication.trim(),')
    expect(vue).toContain('{corrige && explication ? <p className="quiz-explication">{explication}</p> : null}')
    expect(vue).toContain('explication={etape.explication}')
  })

  it('NI BARRE NI MENU PENDANT UN QUIZ OU UN EXAMEN, QUI GARDENT LEUR SORTIE', () => {
    const app = lire('App.tsx')
    expect(app).toContain('const isFocus = enPassage ||')
    const motif = /\/\^\\\/quiz\\\/\[\^\/\]\+\(\\\/essai\)\?\$\//
    expect(app).toMatch(motif)
    expect(lire('screens/Examens.tsx')).toContain('aria-label="Quitter l’examen : le chronomètre continue"')
    expect(lire('screens/Quiz.tsx')).toContain('aria-label="Fermer le quiz"')
  })
})
