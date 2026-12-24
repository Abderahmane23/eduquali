import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * Les phrases du panneau de l'équipe (revue du 24/12, lot 7) : elles
 * s'accordent avec ce qu'elles nomment. « Aïssatou Bah est prévenu » et
 * « École X est vérifié » étaient fausses une fois sur deux.
 */
const lire = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')

describe('les phrases du panneau de l’équipe', () => {
  it('S’ACCORDENT AVEC CE QU’ELLES NOMMENT', () => {
    const dossiers = lire('admin/Dossiers.tsx')
    // « Aïssatou Bah est prévenu » était faux : on nomme le rôle.
    expect(dossiers).not.toMatch(/\$\{dossier\.nom\} est prévenu/)
    expect(dossiers).not.toContain('Il est prévenu')
    expect(dossiers.match(/Le professeur est prévenu, avec votre motif\./g)?.length).toBe(2)
    const ecoles = lire('admin/Ecoles.tsx')
    // « École X est vérifié » : l'accord se fait avec « l'établissement ».
    expect(ecoles).not.toMatch(/`\$\{ecole\.nom\} (est|n’est)/)
    expect(ecoles.match(/L’établissement \$\{ecole\.nom\}/g)?.length).toBe(3)
    expect(ecoles).toContain('Les établissements qui s’inscrivent arrivent ici, les plus anciens d’abord.')
    // Le refus reprend le mot du bouton, « Créer le mot de passe ».
    expect(lire('screens/Supervision.tsx')).toContain('Le mot de passe n’a pas pu être créé. Réessayez.')
    // « 1 élève », et non « 1 élèves ».
    expect(lire('admin/TableauDeBord.tsx')).toContain("pluriel(semaine.eleves, 'élève', 'élèves')")
    expect(lire('admin/TableauDeBord.tsx')).not.toContain('${semaine.eleves} élèves')
  })
})
