import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Aucun écran vide sans action (20/12).
 *
 * Décision du propriétaire : « a screen should never appear empty ». Chaque
 * `EmptyState` dit pourquoi l'écran est vide et porte le bouton qui le
 * remplit. Les seules exceptions sont écrites ici, avec leur raison : un
 * nouvel état vide sans bouton fait échouer ce test.
 */
const EXCEPTIONS = new Map<string, string>([
  ['Assistant.tsx', 'le fil vide de l’assistant montre ses suggestions, qui sont les actions'],
  ['Exploitation.tsx', 'back-office de l’exploitation : une file vide est une bonne nouvelle'],
  ['Supervision.tsx', 'back-office : une liste filtrée vide'],
])

/** Chaque `<EmptyState …/>` d'un fichier, accolades comprises. */
function etatsVides(source: string): string[] {
  const elements: string[] = []
  let depart = source.indexOf('<EmptyState')
  while (depart !== -1) {
    let profondeur = 0
    let i = depart
    for (; i < source.length; i += 1) {
      const c = source[i]
      if (c === '{') profondeur += 1
      else if (c === '}') profondeur -= 1
      else if (profondeur === 0 && source.startsWith('/>', i)) break
    }
    elements.push(source.slice(depart, i))
    depart = source.indexOf('<EmptyState', i)
  }
  return elements
}

describe('les états vides', () => {
  const dossiers = ['src/screens', 'src/components', 'src/site', 'src/onboarding']
  const fichiers = dossiers.flatMap((dossier) =>
    readdirSync(dossier)
      .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
      .map((f) => ({ nom: f, source: readFileSync(`${dossier}/${f}`, 'utf-8') })),
  )

  it('IL Y EN A, ET LE MOTIF LES TROUVE', () => {
    // Un garde qui ne lit rien passe toujours.
    const tous = fichiers.flatMap((f) => etatsVides(f.source))
    expect(tous.length).toBeGreaterThan(30)
  })

  it('CHAQUE ÉTAT VIDE PORTE UNE ACTION, SAUF LES EXCEPTIONS ÉCRITES', () => {
    const sansAction: string[] = []
    for (const { nom, source } of fichiers) {
      if (nom === 'ui.tsx' || EXCEPTIONS.has(nom)) continue
      for (const element of etatsVides(source)) {
        if (!element.includes('action=')) {
          sansAction.push(`${nom} : ${element.replace(/\s+/g, ' ').slice(0, 90)}`)
        }
      }
    }
    expect(sansAction).toEqual([])
  })

  it('les exceptions ont une raison, et restent rares', () => {
    expect(EXCEPTIONS.size).toBeLessThanOrEqual(4)
    for (const [, raison] of EXCEPTIONS) expect(raison.length).toBeGreaterThan(20)
  })

  it('L’ASSISTANT REÇOIT LA DEMANDE ÉCRITE D’AVANCE, SANS L’ENVOYER', () => {
    const assistant = readFileSync('src/screens/Assistant.tsx', 'utf-8')
    expect(assistant).toContain("parametres.get('q')")
    const actions = readFileSync('src/components/ActionVide.tsx', 'utf-8')
    expect(actions).toContain('/assistant?q=')
  })
})
