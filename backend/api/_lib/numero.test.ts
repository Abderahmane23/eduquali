import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { adresseDuCompte, numeroNational } from './numero.ts'

/**
 * Le numero, eprouve contre la fixture que les deux clients relisent aussi.
 *
 * `shared/identite/numeros.json` est la seule source. Trois formules
 * identifient desormais un compte — le site, le mobile, et ce serveur depuis
 * le 22/10 — et une qui derive donnerait un SECOND compte a quelqu'un qui en
 * a deja un. L'ecran dirait « professeur cree », et personne ne verrait rien
 * avant le jour ou il essaie de se connecter.
 */
const fixture = JSON.parse(
  readFileSync(
    new URL('../../../shared/identite/numeros.json', import.meta.url),
    'utf-8',
  ),
) as {
  _domaine: string
  meme_personne: { national: string; saisies: string[] }
  intouchables: { cas: { saisi: string; national: string }[] }
}

test('toutes les facons de taper un numero donnent le meme compte', () => {
  const { national, saisies } = fixture.meme_personne

  assert.ok(saisies.length >= 8, 'la fixture n’a pas ete lue')

  for (const saisie of saisies) {
    assert.equal(
      numeroNational(saisie),
      national,
      `« ${saisie} » donne un autre compte`,
    )
  }
})

test('neuf chiffres qui commencent par 224 ou 0 restent entiers', () => {
  /*
   * Peler sans condition ferait perdre son compte a cet abonne — ce qui est
   * pire que l'ambiguite qu'on cherche a lever. Chaque retrait exige donc
   * qu'il reste PLUS de neuf chiffres.
   */
  for (const cas of fixture.intouchables.cas) {
    assert.equal(numeroNational(cas.saisi), cas.national, cas.saisi)
  }
})

test('le domaine du compte est celui du fichier partage', () => {
  // Il s'ecrit a trois endroits. Un domaine different ici creerait un compte
  // que les clients ne retrouveraient jamais.
  const adresse = adresseDuCompte(fixture.meme_personne.saisies[0])
  assert.equal(
    adresse,
    `${fixture.meme_personne.national}@${fixture._domaine}`,
  )
})

test('une saisie vide ne devient pas une adresse', () => {
  // `@telephone.eduquali.gn` sans rien devant est une adresse valide pour
  // Supabase : elle creerait un compte anonyme que personne ne reclamerait.
  assert.equal(numeroNational(''), '')
  assert.equal(numeroNational('   '), '')
  assert.equal(numeroNational('abc'), '')
})
