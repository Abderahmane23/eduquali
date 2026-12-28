import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { finDeSeance } from './slots'
import { garderBrouillon, lireBrouillon, oublierLesBrouillons } from './brouillon'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

class Memoire {
  private m = new Map<string, string>()
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, v) }
  removeItem(k: string) { this.m.delete(k) }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  get length() { return this.m.size }
}

describe('lot C, l’espace du professeur (28/12)', () => {
  beforeEach(() => {
    const memoire = new Memoire()
    // `Object.keys(localStorage)` liste les clés : on les expose comme des propriétés.
    const proxy = new Proxy(memoire, {
      ownKeys: () => [...(memoire as unknown as { m: Map<string, string> }).m.keys()],
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    })
    vi.stubGlobal('window', { localStorage: proxy })
  })

  it('L’HEURE DE FIN SUIT LA DURÉE DE LA SÉANCE', () => {
    expect(finDeSeance('18:30', 90)).toBe('20 h 00')
    expect(finDeSeance('23:00', 90)).toBe('0 h 30')
    expect(finDeSeance('', 90)).toBe('')
  })

  it('LE BROUILLON SE GARDE, SE RELIT ET PART À LA DÉCONNEXION', () => {
    garderBrouillon('direct', { titre: 'Les fonctions' })
    expect(lireBrouillon<{ titre: string }>('direct')?.titre).toBe('Les fonctions')
    oublierLesBrouillons()
    expect(lireBrouillon('direct')).toBeNull()
    expect(lire('../app/session.tsx')).toContain('oublierLesBrouillons()')
    expect(lire('../app/session.tsx')).toContain('oublierLeMontant()')
  })

  it('LE MONTANT À RETIRER EST MASQUÉ PAR DÉFAUT, SUR LE TABLEAU ET LES REVENUS', () => {
    expect(lire('./montant.ts')).toContain("window.localStorage.getItem(CLE) === '1'")
    const revenus = lire('../screens/Revenue.tsx')
    expect(revenus).toContain('Disponible au retrait')
    expect(revenus).toContain('<BasculeMontant')
    expect(revenus).toContain('<BandeauDossier pour="retrait" />')
  })

  it('LE FORMULAIRE DE SÉANCE : DESCRIPTION, FIN, QUIZ, LABO, PLUS DE QUINZE', () => {
    const live = lire('../screens/Live.tsx')
    expect(live).toContain('Description du cours (facultatif)')
    expect(live).toContain('<BandeauDossier pour="direct" />')
    expect(live).toContain('Chaque séance est enregistrée : vous')
    expect(live).toContain('finDeSeance(heure')
    expect(live).toContain("'Créer un quiz'")
    expect(live).toContain('<ChoixDuLabo valeur={labo} onChange={setLabo} />')
    expect(live).toContain("navigate('/direct/publie'")
    expect(live).not.toContain('pleine à 15')
  })

  it('APRÈS LA PUBLICATION : LE LIEN, WHATSAPP, ET LA MODIFICATION', () => {
    const cours = lire('../screens/CoursEnDirect.tsx')
    expect(cours).toContain('https://wa.me/?text=')
    expect(cours).toContain('#seances')
    expect(cours).toContain('api.updateLiveCourse(cours.id')
    expect(lire('../App.tsx')).toContain('path="/direct/cours/:id/modifier"')
    expect(lire('../screens/Teachers.tsx')).toContain('<SeancesDuProfesseur teacherId={profile.id} />')
  })
})
