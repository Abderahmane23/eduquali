import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) =>
  readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

/**
 * Revue de performance du 29/12, lot D, côté site.
 */
describe('le lot D de la revue de performance', () => {
  it('UNE FICHE DE COURS NE LIT PLUS TOUT LE CATALOGUE', () => {
    const src = lire('api/supabase.ts')
    const fiche = src.slice(src.indexOf('async videoCourse(id: string)'), src.indexOf('Le sommaire d'))
    expect(fiche).toContain('this.lireLesCours({ id })')
    expect(fiche).not.toContain('await this.videoCourses()')
    expect(src).toContain("if (query.id) request = request.eq('id', query.id)")
  })

  it('LE CATALOGUE ET LES NIVEAUX SONT LUS UNE FOIS POUR TOUS LES ÉCRANS', () => {
    const src = lire('api/supabase.ts')
    expect(src).toContain('catalogueEnMemoire = { quand: Date.now(), promesse }')
    expect(src).toContain('niveauxEnMemoire ??= this.lireLesNiveaux()')
  })

  it('LES IMAGES SONT RÉDUITES AVANT L’ENVOI, PAR UNE SEULE FONCTION', () => {
    expect(lire('components/PhotoDuProfil.tsx')).toContain('reduireImage(original, { cote: 800')
    expect(lire('screens/Promotions.tsx')).toContain('reduireImage(fichier,')
    expect(lire('components/FilDeDiscussion.tsx')).toContain('await reduireImage(f)')
    expect(lire('components/FilDeDiscussion.tsx')).not.toContain('async function reduire(')
    const client = lire('api/server.ts')
    expect(client.match(/await reduireImage\(choisi/g)?.length).toBe(3)
  })

  it('LA CARTE DE L’ANNUAIRE NE PORTE PAS LA PRÉSENTATION', () => {
    const src = lire('api/supabase.ts')
    const carte = src.slice(src.indexOf('teacherColumnsDeLaCarte = `'), src.indexOf('private readonly teacherColumns = `'))
    expect(carte).not.toContain('bio')
    expect(src).toContain('.select(this.teacherColumnsDeLaCarte)')
  })

  it('LA PASTILLE LIT UN COMPTEUR, ET LA CLOCHE INUTILISÉE EST PARTIE', () => {
    expect(lire('lib/quizAFaire.ts')).toContain('.aFaire()')
    expect(lire('api/server.ts')).toContain("'/eleve/quiz-a-faire'")
    expect(existsSync(new URL('../components/Cloche.tsx', import.meta.url))).toBe(false)
  })

  it('L’ACCUEIL NE CHARGE NI LABO NI IMAGE AVANT L’APPROCHE', () => {
    // Le labo a quitté l'accueil le 31/12 (page des cabinets et des écoles) :
    // il reste sur la page des élèves. Les couvertures de cours ne se
    // chargent qu'à l'approche.
    const src = lire('site/AccueilDuSite.tsx')
    expect(src).not.toContain('LaboTableau')
    expect(src).toContain('loading="lazy"')
  })
})
