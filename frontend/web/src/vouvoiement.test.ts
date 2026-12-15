import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/*
 * Le produit vouvoie, partout (décision du propriétaire, 14/12).
 *
 * La conversion s'est faite en cherchant « tu », « ton », « ta ». Elle a donc
 * manqué ce qui n'a pas de pronom : « Transmets-lui ces identifiants »,
 * « reviens ensuite », « Coche les réponses ». Neuf textes, trouvés le 15/12
 * en les LISANT. Cette épreuve lit à son tour : elle extrait chaque texte du
 * code, sans les commentaires, et refuse le pronom comme l'impératif.
 */
function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const p = join(dossier, nom)
    if (statSync(p).isDirectory()) return fichiers(p)
    return /\.tsx?$/.test(nom) && !/\.test\./.test(nom) ? [p] : []
  })
}

function textes(fichier: string): { ligne: number; texte: string }[] {
  const source = ts.createSourceFile(
    fichier,
    readFileSync(fichier, 'utf-8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  )
  const sortie: { ligne: number; texte: string }[] = []
  const voir = (n: ts.Node) => {
    let texte: string | undefined
    if (ts.isJsxText(n) || ts.isStringLiteralLike(n)) texte = n.text
    else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      texte = n.text
    }
    if (texte && /[a-zà-ÿ]{2}\s|\s[a-zà-ÿ]{2}/i.test(texte)) {
      sortie.push({
        ligne: source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1,
        texte: texte.replace(/\s+/g, ' ').trim(),
      })
    }
    ts.forEachChild(n, voir)
  }
  voir(source)
  return sortie
}

/** La voix de l'élève qui écrit à l'assistant : ce n'est pas le produit. */
const VOIX_DE_L_UTILISATEUR = ['Explique-moi le théorème de Thalès']

const PRONOM = /(^|[^A-Za-zÀ-ÿ’'])(tu|ton|ta|tes|toi|le tien|la tienne)([^A-Za-zÀ-ÿ]|$)|-toi\b|\bt’[a-zéèêà]/i

/*
 * Un impératif de la deuxième personne du singulier, en tête de phrase ou
 * après un point : une liste de verbes, parce que « compte » et « note » sont
 * aussi des noms. On ne les cherche qu'en début de phrase.
 */
const ORDRE =
  /(^|[.!?:;—] |\bet |\bpuis )(Réessaie|Choisis|Vérifie|Ajoute|Coche|Décoche|Marque|Écris|Indique|Donne|Dis|Mets|Prends|Garde|Laisse|Ouvre (la|le|ton|ta|votre)|Reviens|Attends|Recopie|Colle|Transmets|Recharge|Compte (quelques|environ)|Tape|Entre (ton|ta|le|votre)|Saisis|Sélectionne|Remplis|Complète|Confirme|Valide|Regarde|Rends|Publie|Dépose|Partage|Invite|Crée|Reprends|Essaie|Cherche)(?= |-|,|\.|$)/

describe('le produit vouvoie', () => {
  const tous = fichiers('src').flatMap((f) =>
    textes(f).map((t) => ({ ...t, fichier: f.replace(/\\/g, '/') })),
  )

  it('l’extraction trouve bien des textes', () => {
    // Un garde-fou : une extraction vide rendrait les deux suivantes vertes.
    expect(tous.length).toBeGreaterThan(1500)
  })

  it('AUCUN PRONOM TUTOYÉ', () => {
    const fautifs = tous.filter(
      (t) => PRONOM.test(t.texte) && !VOIX_DE_L_UTILISATEUR.some((v) => t.texte.startsWith(v)),
    )
    expect(fautifs.map((t) => `${t.fichier}:${t.ligne} ${t.texte}`)).toEqual([])
  })

  it('AUCUN ORDRE TUTOYÉ, MÊME SANS PRONOM', () => {
    const fautifs = tous.filter(
      (t) =>
        (ORDRE.test(t.texte) || /\breviens ensuite\b|^transmets/i.test(t.texte))
        && !VOIX_DE_L_UTILISATEUR.some((v) => t.texte.startsWith(v)),
    )
    expect(fautifs.map((t) => `${t.fichier}:${t.ligne} ${t.texte}`)).toEqual([])
  })
})
