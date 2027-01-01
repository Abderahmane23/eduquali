import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { coursAEnvoyer, enParagraphes, exercicesIncomplets, type ExerciceSaisi } from './coursEcrit'

/**
 * Les cours écrits des professeurs et des établissements (31/12) : le
 * formulaire rend ce que le serveur accepte, et le cours est privé par défaut.
 */
const base = {
  titre: '  Les fractions  ',
  resume: '',
  matiere: 'maths',
  niveau: '7e',
  visibilite: 'PRIVE' as const,
  sections: [{ titre: 'Définition', texte: 'Une fraction partage un tout.\n\nLe dénominateur compte les parts.' }],
  aRetenir: 'Le numérateur compte les parts prises.\n\nLe dénominateur ne vaut jamais zéro.',
  exercices: [] as ExerciceSaisi[],
}

describe('le formulaire d’un cours écrit', () => {
  it('UNE LIGNE VIDE SÉPARE DEUX PARAGRAPHES ; UN RETOUR SIMPLE NON', () => {
    expect(enParagraphes('Un.\nDeux.\n\n  Trois.  ')).toEqual(['Un. Deux.', 'Trois.'])
  })

  it('UN PARAGRAPHE TROP LONG EST COUPÉ AUX FINS DE PHRASE, SOUS LA BORNE DU SERVEUR', () => {
    const phrase = 'Une phrase de cours assez longue pour compter. '
    const morceaux = enParagraphes(phrase.repeat(80))
    expect(morceaux.length).toBeGreaterThan(1)
    for (const m of morceaux) {
      expect(m.length).toBeLessThanOrEqual(1500)
      expect(m.endsWith('.')).toBe(true)
    }
  })

  it('SANS TITRE OU SANS SECTION REMPLIE, RIEN N’EST ENVOYÉ', () => {
    expect(coursAEnvoyer({ ...base, titre: ' ' })).toBeNull()
    expect(coursAEnvoyer({ ...base, sections: [{ titre: 'Vide', texte: '   ' }] })).toBeNull()
  })

  it('LE COURS EST MIS À LA FORME DU SERVEUR', () => {
    const cours = coursAEnvoyer(base)
    expect(cours).not.toBeNull()
    expect(cours!.titre).toBe('Les fractions')
    expect(cours!.resume).toBeUndefined()
    expect(cours!.visibilite).toBe('PRIVE')
    expect(cours!.contenu.sections[0].paragraphes).toHaveLength(2)
    expect(cours!.contenu.aRetenir).toEqual([
      'Le numérateur compte les parts prises.',
      'Le dénominateur ne vaut jamais zéro.',
    ])
  })

  it('LA BONNE RÉPONSE SUIT SON TEXTE QUAND UN CHOIX VIDE LA PRÉCÈDE', () => {
    const cours = coursAEnvoyer({
      ...base,
      exercices: [{ question: '1/2 + 1/2 ?', choix: ['', '1', '2', '1/4'], bonne: 1, explication: 'Deux moitiés font un tout.' }],
    })
    expect(cours!.contenu.exercices).toEqual([
      { question: '1/2 + 1/2 ?', choix: ['1', '2', '1/4'], bonne: 0, explication: 'Deux moitiés font un tout.' },
    ])
  })

  it('UNE QUESTION INCOMPLÈTE N’EST PAS ENVOYÉE, ET L’ÉCRAN LE DIT', () => {
    const exercices: ExerciceSaisi[] = [
      { question: 'Question complète', choix: ['a', 'b', 'c', ''], bonne: 0, explication: 'Parce que.' },
      { question: 'Sans correction', choix: ['a', 'b', 'c', ''], bonne: 0, explication: '' },
      { question: '', choix: ['', '', '', ''], bonne: 0, explication: '' },
    ]
    expect(coursAEnvoyer({ ...base, exercices })!.contenu.exercices).toHaveLength(1)
    expect(exercicesIncomplets(exercices)).toEqual([2])
  })

  it('L’ÉDITEUR OUVRE SUR « VOS ÉLÈVES SEULEMENT »', () => {
    const ecran = readFileSync('src/screens/CoursEcritEditeur.tsx', 'utf-8')
    expect(ecran).toContain("useState<'PRIVE' | 'PUBLIC'>('PRIVE')")
    expect(ecran).toContain("labels={['Vos élèves seulement', 'Toute la communauté']}")
  })
})
