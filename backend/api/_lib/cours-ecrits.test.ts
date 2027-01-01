import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  coursEcritSchema,
  dureeDeLecture,
  estUnCoursEcrit,
  filtreDesCoursVisibles,
  motifDuRefus,
  NIVEAUX_DES_COURS,
} from './coursEcrits.ts'

/**
 * Les cours écrits des professeurs et des établissements (31/12, 0138) : la
 * forme acceptée, la durée de lecture, qui les lit, et seul l'auteur modifie.
 */

const cours = {
  titre: 'Les fractions',
  matiere: 'maths',
  niveau: '7e',
  contenu: {
    sections: [{ titre: 'Définition', paragraphes: ['Une fraction partage un tout.'] }],
  },
}

test('UN COURS EST PRIVÉ PAR DÉFAUT', () => {
  const r = coursEcritSchema.safeParse(cours)
  assert.ok(r.success)
  assert.equal(r.data.visibilite, 'PRIVE')
  assert.deepEqual(r.data.contenu.aRetenir, [])
  assert.deepEqual(r.data.contenu.exercices, [])
})

test('UN CHAMP INCONNU, UN NIVEAU HORS LISTE OU UNE SECTION VIDE SONT REFUSÉS', () => {
  assert.equal(coursEcritSchema.safeParse({ ...cours, auteur_id: 'x' }).success, false)
  assert.equal(coursEcritSchema.safeParse({ ...cours, niveau: '6e' }).success, false)
  assert.equal(coursEcritSchema.safeParse({ ...cours, contenu: { sections: [] } }).success, false)
  const long = { titre: 'Long', paragraphes: ['x'.repeat(1501)] }
  assert.equal(coursEcritSchema.safeParse({ ...cours, contenu: { sections: [long] } }).success, false)
})

test('LA BONNE RÉPONSE EST L’UN DES CHOIX, ET LE REFUS LE DIT EN FRANÇAIS', () => {
  const exercice = { question: '1/2 + 1/2 ?', choix: ['1', '2', '3'], bonne: 3, explication: 'Un tout.' }
  const r = coursEcritSchema.safeParse({ ...cours, contenu: { ...cours.contenu, exercices: [exercice] } })
  assert.equal(r.success, false)
  assert.equal(motifDuRefus(r.error!.issues), 'La bonne réponse doit être l’un des choix.')
  const vide = coursEcritSchema.safeParse({ ...cours, titre: '' })
  assert.match(motifDuRefus(vide.error!.issues), /^Ce cours est incomplet/)
})

test('LA DURÉE : 180 MOTS PAR MINUTE, TROIS AU MOINS', () => {
  const court = coursEcritSchema.parse(cours).contenu
  assert.equal(dureeDeLecture(court), 3)
  const mots = Array.from({ length: 1800 }, () => 'mot').join(' ')
  assert.equal(dureeDeLecture({ sections: [{ titre: 'T', paragraphes: Array(10).fill(mots) }], aRetenir: [], exercices: [] }), 100)
})

test('QUI LIT : LE PUBLIC, L’AUTEUR, SON ÉCOLE ET SES PROFESSEURS', () => {
  const uid = '11111111-2222-3333-4444-555555555555'
  assert.equal(
    filtreDesCoursVisibles(uid, { institutions: ['inst-1'], professeurs: ['prof_a', 'prof_b'] }),
    `visibilite.eq.PUBLIC,auteur_id.eq.${uid},institution_id.in.(inst-1),teacher_id.in.(prof_a,prof_b)`,
  )
  assert.equal(filtreDesCoursVisibles(uid, { institutions: [], professeurs: [] }), `visibilite.eq.PUBLIC,auteur_id.eq.${uid}`)
})

test('UN IDENTIFIANT QUI CASSERAIT LE FILTRE EST ÉCARTÉ', () => {
  const filtre = filtreDesCoursVisibles('x),visibilite.eq.PRIVE', {
    institutions: ['ok', 'a),teacher_id.not.is.null'],
    professeurs: ['p,q'],
  })
  assert.equal(filtre, 'visibilite.eq.PUBLIC,institution_id.in.(ok)')
})

test('SEUL UN UUID DÉSIGNE UN COURS', () => {
  assert.ok(estUnCoursEcrit('11111111-2222-3333-4444-555555555555'))
  assert.equal(estUnCoursEcrit('------------------------------------'), false)
  assert.equal(estUnCoursEcrit('nouveau'), false)
})

test('LES NIVEAUX DU SERVEUR SONT CEUX DE LA MIGRATION', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0138_cours_ecrits.sql', import.meta.url), 'utf-8')
  const liste = /niveau in \(([^)]*)\)/.exec(sql)![1].split(',').map((n) => n.trim().replace(/'/g, ''))
  assert.deepEqual(liste, [...NIVEAUX_DES_COURS])
})

test('SEUL L’AUTEUR MODIFIE OU RETIRE, ET SEULS PROFESSEUR ET ÉCOLE ÉCRIVENT', () => {
  const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
  const bloc = (debut: string) => {
    const i = route.indexOf(debut)
    assert.ok(i > 0, debut)
    return route.slice(i, route.indexOf('\n})\n', i))
  }
  for (const debut of ["app.put('/cours-ecrits/:id'", "app.delete('/cours-ecrits/:id'"]) {
    const b = bloc(debut)
    assert.match(b, /\.eq\('auteur_id', userId\)/, debut)
    assert.match(b, /estUnCoursEcrit\(/, debut)
  }
  assert.match(bloc("app.post('/cours-ecrits'"), /auteurDeCoursEcrit\(userId\)[\s\S]*403/)
  // La lecture passe toujours par le filtre de visibilité.
  assert.match(bloc("app.get('/cours-ecrits/:id'"), /filtreDesCoursVisibles\(/)
  assert.match(bloc("app.get('/cours-ecrits'"), /filtreDesCoursVisibles\(/)
})
