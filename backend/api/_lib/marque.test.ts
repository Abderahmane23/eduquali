import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  POIDS_MAXIMAL_DU_LOGO,
  TYPES_DE_LOGO,
  contraste,
  couleurLisible,
  estLisible,
  lireCouleur,
  pale,
  verdictDeCouleur,
} from './marque.ts'

/**
 * La marque blanche (31/12).
 *
 * Une école pose sa couleur et son logo ; ses élèves les voient sur chaque
 * bouton. Ce fichier tient ce qui ne doit jamais arriver : un bouton dont le
 * texte ne se lit pas, un logo qui n'est pas une image, un logo déposé chez
 * un autre établissement.
 */

const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf8')

// Les mêmes exemples que `frontend/web/src/lib/marque.test.ts`.
const LISIBLES = ['#3a2fc9', '#1f7a4d', '#b00020', '#0b5394']
const ILLISIBLES = ['#ffd400', '#8fd14f', '#ffffff', '#ff9900']

test('une couleur lisible porte un texte blanc, et se lit sur son fond pâle', () => {
  for (const couleur of LISIBLES) {
    assert.ok(estLisible(couleur), couleur)
    assert.ok(contraste(couleur, '#ffffff') >= 4.5, couleur)
    assert.ok(contraste(couleur, pale(couleur)) >= 4.5, couleur)
  }
})

test('une couleur trop claire est refusée, avec une voisine qui se lit', () => {
  for (const couleur of ILLISIBLES) {
    assert.equal(estLisible(couleur), false, couleur)
    const verdict = verdictDeCouleur(couleur)
    assert.equal(verdict.ok, false)
    if (!verdict.ok) {
      assert.ok(verdict.suggestion && estLisible(verdict.suggestion), couleur)
    }
  }
  // La voisine garde la teinte : un jaune devient un ocre, pas un gris.
  const ocre = couleurLisible('#ffd400')
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(ocre.slice(i, i + 2), 16))
  assert.ok(r >= g && g > b, ocre)
})

test('la couleur se lit au format #rrggbb, en minuscules', () => {
  assert.equal(lireCouleur(' #3A2FC9 '), '#3a2fc9')
  assert.equal(lireCouleur('red'), null)
  assert.equal(lireCouleur('#fff'), null)
  assert.equal(lireCouleur(12), null)
  assert.deepEqual(verdictDeCouleur('#1F7A4D'), { ok: true, couleur: '#1f7a4d' })
})

test('un logo est une image PNG, JPEG ou WebP de moins de 512 Ko, jamais un SVG', () => {
  assert.deepEqual(Object.keys(TYPES_DE_LOGO).sort(), ['image/jpeg', 'image/png', 'image/webp'])
  assert.equal(POIDS_MAXIMAL_DU_LOGO, 512 * 1024)
})

test('le logo adopté vient du dépôt de cet établissement, et il est relu', () => {
  const pose = routes.slice(routes.indexOf("app.put('/institution/marque'"))
  const corps = pose.slice(0, 3000)
  assert.match(corps, /startsWith\(`logos\/\$\{institutionId\}\/`\)/)
  assert.match(corps, /verifierDepot\(documents, corps\.data\.cle/)
  assert.match(corps, /verdictDeCouleur\(corps\.data\.couleur\)/)
  const depot = routes.slice(routes.indexOf("app.post('/institution/marque/depot'"))
  assert.match(depot.slice(0, 1500), /`logos\/\$\{institutionId\}\/\$\{Date\.now\(\)\}\.\$\{extension\}`/)
})

test('la marque suit le compte : directeur, puis professeur rattaché, puis élève d’une classe', () => {
  const fonction = routes.slice(routes.indexOf('async function marqueDuCompte('))
  const corps = fonction.slice(0, 3500)
  const directeur = corps.indexOf(".eq('owner_id', userId)")
  const professeur = corps.indexOf("from('institution_teachers')")
  const eleve = corps.indexOf("from('institution_class_students')")
  assert.ok(directeur > 0 && directeur < professeur && professeur < eleve)
  assert.match(corps, /\.eq\('status', 'ACTIVE'\)/)
})

test('le lien de classe porte la couleur et le logo de l’établissement', () => {
  const lien = routes.slice(routes.indexOf("app.get('/classes/rejoindre/:code'"))
  assert.match(lien.slice(0, 1500), /couleur: lireCouleur\(ecole\?\.couleur_marque\)/)
  assert.match(lien.slice(0, 1500), /logo: await adresseDuLogo/)
})
