import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'

import ts from 'typescript'

/*
 * Les messages que le serveur écrit, et que l'application affiche tels quels.
 *
 * Cent cinquante phrases étaient sans accents (« Reserve a un etablissement »),
 * et « Lecture impossible. » revenait quarante-cinq fois sans dire quoi faire.
 * Les écrans, eux, avaient été relus : personne ne voyait que leurs messages
 * venaient d'ici.
 *
 * On lit l'arbre du code, pas ses lignes : un commentaire sans accents n'est
 * pas un message.
 */
const fichiers = [
  'api/[[...route]].ts',
  ...readdirSync('api/_lib')
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => `api/_lib/${f}`),
]

const messages: { lieu: string; texte: string }[] = []
for (const fichier of fichiers) {
  const source = ts.createSourceFile(
    fichier,
    readFileSync(fichier, 'utf-8'),
    ts.ScriptTarget.Latest,
    true,
  )
  const lire = (noeud: ts.Node, lieu: string) => {
    if (ts.isStringLiteralLike(noeud) || ts.isTemplateHead(noeud)
      || ts.isTemplateMiddle(noeud) || ts.isTemplateTail(noeud)) {
      // Les codes (« VIDEO », « deja-vue-aujourd-hui ») ne sont pas des phrases.
      if (!/^([A-Z_0-9]*|[a-z0-9-]+)$/.test(noeud.text)) {
        messages.push({ lieu, texte: noeud.text })
      }
    }
    ts.forEachChild(noeud, (enfant) => lire(enfant, lieu))
  }
  const visiter = (noeud: ts.Node) => {
    if (
      ts.isPropertyAssignment(noeud)
      && ['error', 'raison', 'title', 'body'].includes(noeud.name.getText())
      && !ts.isCallExpression(noeud.initializer)
    ) {
      const { line } = source.getLineAndCharacterOfPosition(noeud.getStart())
      lire(noeud.initializer, `${fichier}:${line + 1}`)
    }
    ts.forEachChild(noeud, visiter)
  }
  visiter(source)
}

const fautifs = (motif: RegExp) =>
  messages.filter((m) => motif.test(m.texte)).map((m) => `${m.lieu} ${m.texte}`)

describe('les messages du serveur', () => {
  it('sont bien lus : il y en a des centaines', () => {
    assert.ok(messages.length > 300, String(messages.length))
  })

  it('PORTENT LEURS ACCENTS', () => {
    assert.deepEqual(
      fautifs(
        /(?<![\wÀ-ÿ])(Reserve|reserve|seances?|etablissements?|eleves?|matieres?|deja|etre|ete|reponses?|videos?|depot|numero|reessayez|enregistree?s?|termine|caracteres|precisee?|etapes?)(?![\wÀ-ÿ])/i,
      ),
      [],
    )
  })

  it('« IMPOSSIBLE. » NE DIT PAS QUOI FAIRE', () => {
    assert.deepEqual(fautifs(/^[\wÀ-ÿ ]+ impossible\.$/), [])
  })

  it('n’emploient ni le tutoiement, ni les mots de la salle des machines', () => {
    assert.deepEqual(
      fautifs(/(?<![\wÀ-ÿ’'])(tu|ton|ta|tes|toi)(?![\wÀ-ÿ])|^(Coche|Choisis|Ajoute|Donne|Saisis) /i),
      [],
    )
    assert.deepEqual(fautifs(/visioconf[ée]rence n|h[ée]bergement vid[ée]o n|le stockage n/i), [])
  })

  it('disent « abonnement », « annonce » et « enregistrement », comme les écrans', () => {
    assert.deepEqual(fautifs(/\bformules?\b|mises? en avant|rediffusion (est|sera)/i), [])
  })
})
