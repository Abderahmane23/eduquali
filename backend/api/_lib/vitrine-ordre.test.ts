import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  ecrireCurseur,
  filtreApres,
  lireCurseur,
  ordonner,
} from './vitrine-ordre.ts'

/**
 * L'ordre du catalogue, et son curseur.
 *
 * --- Pourquoi ce fichier existe ------------------------------------------
 *
 * Il y a trois cours en base. Une page en contient vingt. **Aucune des fautes
 * gardées ici ne peut donc se voir en ouvrant l'application** — ni
 * aujourd'hui, ni dans six mois. Elles se déclareront le jour où il y aura
 * deux cents cours, et personne ne pensera au curseur.
 *
 * C'est le seul endroit où elles sont visibles.
 */
describe('Les publiques d’abord', () => {
  const lignes = [
    { id: 'pub-vieux', visibility: 'PUBLIC', created_at: '2026-01-01' },
    { id: 'priv-neuf', visibility: 'PRIVATE', created_at: '2026-12-01' },
    { id: 'pub-neuf', visibility: 'PUBLIC', created_at: '2026-06-01' },
    { id: 'priv-vieux', visibility: 'PRIVATE', created_at: '2026-02-01' },
  ]

  it('groupe avant date, et non l’inverse', () => {
    /*
     * `priv-neuf` est le plus récent de tous. Un tri par date seule le
     * mettrait premier, et le catalogue s'ouvrirait sur un cours verrouillé.
     */
    assert.deepEqual(ordonner(lignes).map((l) => l.id), [
      'pub-neuf',
      'pub-vieux',
      'priv-neuf',
      'priv-vieux',
    ])
  })

  it('et l’ordre alphabétique de `visibility` est le piège', () => {
    /*
     * **La faute la plus facile à commettre, et la plus facile à relire sans
     * la voir.** « PRIVATE » précède « PUBLIC » dans l'alphabet : un
     * `order('visibility')` ascendant met donc les **privées devant**.
     *
     * Le code se lit parfaitement — « on trie par visibilité » — et le
     * catalogue s'ouvre sur ce que la plupart des gens ne peuvent pas
     * regarder.
     */
    assert.ok(
      'PRIVATE' < 'PUBLIC',
      'si cela devenait faux, le commentaire ci-dessus serait à réécrire',
    )

    const route = readFileSync('api/[[...route]].ts', 'utf8')
    assert.match(
      route,
      /\.order\('visibility', \{ ascending: false \}\)/,
      'la route trie `visibility` en ascendant : les cours privés passent '
        + 'devant, et le catalogue s’ouvre sur des cadenas',
    )
  })
})

describe('Le curseur porte les deux colonnes', () => {
  it('il s’écrit et se relit', () => {
    const brut = ecrireCurseur('PUBLIC', '2026-06-01T10:00:00Z')
    assert.deepEqual(lireCurseur(brut), {
      groupe: 'PUBLIC',
      avant: '2026-06-01T10:00:00Z',
    })
  })

  it('UNE DATE SEULE EST REFUSÉE, et la liste recommence', () => {
    /*
     * **L'épreuve qui compte.**
     *
     * L'ancien curseur était une date nue. Accepté tel quel, il reprendrait
     * la liste sans savoir dans quel groupe on était — donc dans le groupe
     * des publiques par défaut, et les privées déjà vues reviendraient.
     *
     * Refusé, le client recommence au début : visible, agaçant, et **juste**.
     * C'est le bon arbitrage — une page en double se voit, un ordre faux non.
     */
    assert.equal(lireCurseur('2026-06-01T10:00:00Z'), null)
    assert.equal(lireCurseur(''), null)
    assert.equal(lireCurseur(undefined), null)
    assert.equal(lireCurseur('PUBLIC|'), null)
    assert.equal(lireCurseur('AUTRE|2026-06-01'), null)
    // Une chaîne quelconque après la barre : sans ce contrôle elle partirait
    // en `lt('created_at', …)`, PostgREST rendrait un 400, et l'écran
    // afficherait « catalogue indisponible » pour un curseur mal formé.
    assert.equal(lireCurseur('PUBLIC|pas-une-date'), null)
  })

  it('dans les publiques, la suite comprend TOUTES les privées', () => {
    /*
     * La frontière. Au bout des publiques, la page suivante doit contenir les
     * privées **les plus récentes** — et non celles plus anciennes que le
     * dernier cours public vu, qui n'a rien à voir avec elles.
     *
     * C'est exactement ce qu'un curseur sur la date seule faisait : il
     * coupait les privées à la date d'une publique.
     */
    const filtre = filtreApres({ groupe: 'PUBLIC', avant: '2026-06-01' })
    assert.ok(filtre.or, 'la page des publiques doit ouvrir sur les privées')
    assert.match(filtre.or, /visibility\.eq\.PRIVATE/)
    assert.match(filtre.or, /created_at\.lt\.2026-06-01/)
    assert.match(filtre.or, /visibility\.eq\.PUBLIC/)
  })

  it('dans les privées, il n’y a rien après', () => {
    const filtre = filtreApres({ groupe: 'PRIVATE', avant: '2026-02-01' })
    assert.equal(filtre.visibility, 'PRIVATE')
    assert.equal(filtre.avant, '2026-02-01')
    assert.equal(
      filtre.or,
      undefined,
      'la page des privées rouvre sur un autre groupe : il n’y en a pas',
    )
  })

  it('et la route rend bien un curseur composite', () => {
    // Sans cette épreuve, le module pourrait être parfait et la route
    // continuer à rendre une date nue — que le module refuserait ensuite,
    // donc la pagination s'arrêterait net à la page 2.
    const route = readFileSync('api/[[...route]].ts', 'utf8')
    assert.match(route, /nextBefore: suite/)
    assert.match(route, /ecrireCurseur\(/)
    assert.match(route, /lireCurseur\(c\.req\.query\('before'\)\)/)
  })
})

describe('Le verrou', () => {
  const route = readFileSync('api/[[...route]].ts', 'utf8')

  it('se décide côté serveur, et jamais côté client', () => {
    /*
     * Un téléphone qui décide seul s'il a le droit d'ouvrir une vidéo n'est
     * pas une autorisation, c'est une suggestion : il suffit de modifier la
     * réponse pour la lever.
     */
    assert.match(route, /const verrouille\b/)
    assert.match(route, /locked: verrouille/)
  })

  it('un achat survit au passage en privé', () => {
    /*
     * Un cours acheté puis rendu privé par son professeur reste ouvert.
     * L'inverse serait reprendre ce qui a été payé — et sur un produit
     * guinéen vendu à des familles qui comptent leurs francs, c'est la faute
     * dont on ne revient pas.
     */
    assert.match(route, /!achetes\.has\(cours\.id as string\)/)
  })

  it('le défaut verrouille, et c’est le bon sens de l’erreur', () => {
    /*
     * `ouvreurs` vaut un ensemble vide par défaut, donc tout cours privé est
     * verrouillé pour les appelants qui ne le passent pas.
     *
     * Se tromper de ce côté montre un flou à quelqu'un qui aurait pu
     * regarder. Se tromper de l'autre donne une vidéo à quelqu'un qui n'y a
     * pas droit. Les deux erreurs ne se valent pas.
     */
    assert.match(route, /ouvreurs: Set<string> = new Set\(\)/)
  })

  it('quitter une classe ferme ses cours privés, pas ses achats', () => {
    // `ENDED` exclu de la lecture des élèves — mais les achats passent par
    // `achetes`, qui ne regarde aucun statut.
    const bloc = route.slice(
      route.indexOf('async function professeursQuiMOuvrent'),
      route.indexOf('async function professeursQuiMOuvrent') + 1200,
    )
    assert.match(bloc, /\.neq\('status', 'ENDED'\)/)
  })
})
