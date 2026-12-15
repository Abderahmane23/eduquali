import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Toute classe écrite dans un écran existe-t-elle dans la feuille de style ?
 *
 * --- Le défaut que ce test empêche de revenir ---------------------------
 *
 * `Quiz.tsx` ouvrait ses onze écrans par `<div className="page">`. Cette
 * classe n'existe nulle part : seules `.page-title` et `.page-lede` sont
 * définies. Les neuf routes de quiz s'affichaient donc **sans largeur
 * maximale et sans gouttière** — le texte collé aux bords sur un téléphone,
 * étalé sur toute la fenêtre sur un bureau — alors que les trente-deux
 * autres écrans passent par `.screen`.
 *
 * Une classe inconnue ne lève aucune erreur. Le navigateur ne la cherche
 * pas, ne s'en plaint pas, et la page s'affiche : il n'y a rien à rattraper,
 * il n'y a qu'à regarder. Et on ne regarde pas trente-deux écrans à chaque
 * changement — celui-ci a survécu à quatre lots de refonte du bureau.
 *
 * --- Pourquoi les commentaires sont retirés des deux côtés --------------
 *
 * Des deux côtés, et pas d'un seul.
 *
 * Côté feuille : un nom de classe cité dans un commentaire — « `.page` est
 * remplacée par `.screen` » — suffirait à faire passer ce test pour une
 * classe morte. C'est exactement le défaut qu'il surveille.
 *
 * Côté écran : un `className="…"` écrit dans un commentaire d'explication
 * serait compté comme employé, et signalé comme manquant. Deux contrôles
 * s'y sont trompés le 08/11, chacun en expliquant sa propre règle.
 */
const sansCommentairesCss = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '')

/**
 * Le même retrait pour un fichier d'écran, `//` compris.
 *
 * Le `(?<!:)` garde les adresses : `https://…` n'est pas un commentaire.
 */
const sansCommentairesTsx = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/.*$/gm, '')

const classesDefinies = (): Set<string> => {
  const definies = new Set<string>()
  for (const f of readdirSync('src/styles')) {
    if (!f.endsWith('.css')) continue
    const css = sansCommentairesCss(readFileSync(`src/styles/${f}`, 'utf-8'))
    for (const m of css.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) definies.add(m[1])
  }
  return definies
}

/**
 * Les classes employées, et le fichier qui les emploie.
 *
 * Seuls les `className="…"` littéraux sont lus. Une classe composée à
 * l'exécution (`className={`tag ${ton}`}`) n'est pas lisible ici, et une
 * expression mal devinée vaudrait un faux signalement : `[^"{}]` les écarte.
 */
const classesEmployees = (): Map<string, string[]> => {
  const employees = new Map<string, string[]>()
  /*
   * --- L’angle mort trouvé le 08/12 -----------------------------------
   *
   * Ce contrôle ne lisait que `screens` et `components`. Le pop-up de fin
   * d’inscription, écrit dans `onboarding/`, a inventé trois classes —
   * `.dialogue`, `.dialogue__corps`, `.row--end` — dont **aucune**
   * n’existait dans la feuille. Le test est resté vert.
   *
   * C’est exactement le défaut qu’il surveille, dans un dossier qu’il ne
   * regardait pas : une classe inconnue ne lève rien, le navigateur ne la
   * cherche pas, et la page s’affiche sans ce qu’elle devait porter.
   *
   * `App.tsx` est lu aussi : il porte l’ossature, le rail et le pied.
   */
  for (const dossier of [
    'src/screens',
    'src/components',
    'src/onboarding',
    'src/app',
    'src/site',
  ]) {
    for (const f of readdirSync(dossier)) {
      if (!f.endsWith('.tsx') || f.includes('.test.')) continue
      const src = sansCommentairesTsx(readFileSync(`${dossier}/${f}`, 'utf-8'))
      for (const m of src.matchAll(/className="([^"{}]+)"/g)) {
        for (const classe of m[1].split(/\s+/)) {
          if (!classe) continue
          const vus = employees.get(classe) ?? []
          if (!vus.includes(f)) vus.push(f)
          employees.set(classe, vus)
        }
      }
    }
  }

  const racine = sansCommentairesTsx(readFileSync('src/App.tsx', 'utf-8'))
  for (const m of racine.matchAll(/className="([^"{}]+)"/g)) {
    for (const classe of m[1].split(/\s+/)) {
      if (!classe) continue
      const vus = employees.get(classe) ?? []
      if (!vus.includes('App.tsx')) vus.push('App.tsx')
      employees.set(classe, vus)
    }
  }

  return employees
}

describe('les classes des écrans', () => {
  it('sont toutes définies dans la feuille de style', () => {
    const definies = classesDefinies()
    const manquantes = [...classesEmployees().entries()]
      .filter(([classe]) => !definies.has(classe))
      .map(([classe, fichiers]) => `${classe} (${fichiers.join(', ')})`)

    expect(manquantes).toEqual([])
  })

  it('lit bien assez de classes pour que ce contrôle veuille dire quelque chose', () => {
    // Un contrôle qui ne lit rien passe toujours. Les écrans en employaient
    // 166 le 09/11 ; le seuil dit seulement que la lecture a eu lieu.
    expect(classesEmployees().size).toBeGreaterThan(120)
  })

  it('compte une classe citée dans un commentaire comme non définie', () => {
    // Le piège du contrôle lui-même, tenu par un cas écrit à la main.
    const feuille = sansCommentairesCss('/* .fantome existe-t-elle ? */')
    expect(feuille).not.toContain('fantome')
  })

  it('ne compte pas un className écrit dans un commentaire d’écran', () => {
    const ecran = sansCommentairesTsx('{/* <div className="fantome"> */}')
    expect(ecran).not.toContain('fantome')
  })
})
