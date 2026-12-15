import { readFileSync, readdirSync } from 'node:fs'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/*
 * Un seul mot par chose, et des messages qui disent quoi faire.
 *
 * Choisi par le propriétaire le 15/12, sur la revue des textes : « annonce »
 * et non « mise en avant », « abonnement » et non « formule »,
 * « enregistrement » et non « rediffusion ». Un mot abandonné revient par un
 * écran qu'on ajoute, et rien ne le signale.
 *
 * On lit l'arbre du code : un commentaire, un nom de classe ou une adresse
 * (`/formules`) ne sont pas du texte lu.
 */
const fichiers = ['src/screens', 'src/components', 'src/onboarding', 'src/site', 'src/lib', 'src/api']
  .flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`))
  .concat('src/App.tsx')
  .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))

const textes: { lieu: string; texte: string }[] = []
for (const fichier of fichiers) {
  const source = ts.createSourceFile(
    fichier,
    readFileSync(fichier, 'utf-8'),
    ts.ScriptTarget.Latest,
    true,
    fichier.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const visiter = (noeud: ts.Node) => {
    const texte =
      ts.isStringLiteralLike(noeud) || ts.isJsxText(noeud)
      || ts.isTemplateHead(noeud) || ts.isTemplateMiddle(noeud) || ts.isTemplateTail(noeud)
        ? noeud.text.replace(/\s+/g, ' ').trim()
        : ''
    // Une phrase : une majuscule au début, ou un espace dedans.
    if (texte && !/^[./]/.test(texte) && (/^[A-ZÀ-Ý]/.test(texte) || / /.test(texte))) {
      const { line } = source.getLineAndCharacterOfPosition(noeud.getStart())
      textes.push({ lieu: `${fichier}:${line + 1}`, texte })
    }
    ts.forEachChild(noeud, visiter)
  }
  visiter(source)
}

const fautifs = (motif: RegExp) =>
  textes.filter((t) => motif.test(t.texte)).map((t) => `${t.lieu} ${t.texte}`)

describe('les mots de l’application', () => {
  it('sont bien lus', () => expect(textes.length).toBeGreaterThan(1500))

  it('UN SEUL MOT PAR CHOSE', () => {
    expect(fautifs(/mises? en avant/i)).toEqual([])
    expect(fautifs(/\bformules?\b/i)).toEqual([])
    expect(fautifs(/\brediffusion\b/i)).toEqual([])
  })

  it('« IMPOSSIBLE. » NE DIT PAS QUOI FAIRE', () => {
    expect(fautifs(/impossible( pour le moment)?\.$/i)).toEqual([])
  })

  it('aucun mot de la salle des machines', () => {
    expect(fautifs(/\bCORS\b|\bR2\b|relié à ce site|référentiel/i)).toEqual([])
  })

  it('la part du professeur se calcule, elle ne s’écrit pas', () => {
    // « 60 % » était resté sur « Mes revenus » après le passage à un seul taux.
    expect(fautifs(/votre part est de \d/i)).toEqual([])
    expect(readFileSync('src/screens/Revenue.tsx', 'utf-8')).toContain(
      '(1 - COMMISSION_VENTE) * 100',
    )
  })
})
