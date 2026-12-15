import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  LANGUES_DE_SOUS_TITRES,
  POIDS_MAXIMAL_VTT,
  langueOuverte,
  nettoyerVtt,
  nombreDeSousTitres,
  vttValable,
} from './sous-titres.ts'

/*
 * --- Pourquoi ces epreuves --------------------------------------------------
 *
 * Parce qu'un sous-titre refuse ne leve rien. Stream accepte le fichier,
 * repond 200, et le lecteur n'affiche aucun texte. Chacun des cas ci-dessous
 * est une facon dont un depot a l'air reussi et ne marche pas -- et aucun ne
 * se verrait sans ce fichier.
 */

const UN_VTT = [
  'WEBVTT',
  '',
  '1',
  '00:00:01.000 --> 00:00:04.000',
  'Bonjour.',
  '',
].join('\n')

describe('Le fichier remis en forme', () => {
  it('perd la marque d’ordre des octets', () => {
    /*
     * Le Bloc-notes de Windows l'ecrit par defaut, et c'est l'editeur que
     * quelqu'un ouvre pour corriger une faute dans ses sous-titres. Elle se
     * place avant `WEBVTT`, qui n'est donc plus le premier mot -- et le
     * fichier entier est ignore.
     */
    const avecBom = `﻿${UN_VTT}`
    assert.equal(avecBom.startsWith('WEBVTT'), false)
    assert.equal(nettoyerVtt(avecBom).startsWith('WEBVTT'), true)
  })

  it('RAMENE LES FINS DE LIGNE A \\n', () => {
    /*
     * Un `\r` traine en fin d'horodatage : la borne de fin devient illisible
     * et le cue est saute. En silence, cue par cue.
     */
    const propre = nettoyerVtt(UN_VTT.replace(/\n/g, '\r\n'))
    assert.equal(propre.includes('\r'), false)
    assert.ok(propre.includes('00:00:01.000 --> 00:00:04.000'))
  })

  it('termine toujours par un saut de ligne', () => {
    // Un fichier qui s'arrete sans saut perd son dernier cue : le cue se
    // ferme sur une ligne vide, et il n'y en a pas.
    assert.match(
      nettoyerVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nFin'),
      /\n$/,
    )
  })

  it('et un fichier de blancs devient vide, pas « presque vide »', () => {
    assert.equal(nettoyerVtt('   \n\t\n  '), '')
  })
})

describe('La porte', () => {
  it('laisse passer un WebVTT', () => {
    const verdict = vttValable(UN_VTT)
    assert.equal(verdict.ok, true)
    if (verdict.ok) assert.ok(verdict.texte.includes('Bonjour.'))
  })

  it('REFUSE UN .SRT RENOMME', () => {
    /*
     * Le cas le plus frequent : les outils de transcription rendent du SRT
     * par defaut, et les deux formats se ressemblent assez pour qu'on croie
     * que changer l'extension suffit.
     *
     * Sans ce refus, Stream prend le fichier, repond 200, et le professeur
     * apprend six mois plus tard que ses cours n'ont jamais eu de
     * sous-titres.
     */
    const srt = ['1', '00:00:01,000 --> 00:00:04,000', 'Bonjour.', ''].join(
      '\n',
    )
    const verdict = vttValable(srt)
    assert.equal(verdict.ok, false)
    if (!verdict.ok) assert.ok(verdict.raison.includes('WEBVTT'))
  })

  it('refuse un fichier qui n’a que son en-tete', () => {
    // Accepte partout, n'affiche jamais rien.
    const verdict = vttValable('WEBVTT\n')
    assert.equal(verdict.ok, false)
    if (!verdict.ok) assert.ok(verdict.raison.includes('aucun sous-titre'))
  })

  it('refuse le vide', () => {
    assert.equal(vttValable('').ok, false)
    assert.equal(vttValable('   \n  ').ok, false)
  })

  it('refuse un fichier plus lourd que la limite', () => {
    const trop = `${UN_VTT}\n${'x'.repeat(POIDS_MAXIMAL_VTT)}`
    const verdict = vttValable(trop)
    assert.equal(verdict.ok, false)
    if (!verdict.ok) assert.ok(verdict.raison.includes('vidéo'))
  })

  it('et le poids se juge sur le fichier recu, pas sur le fichier nettoye', () => {
    /*
     * Sinon un fichier de 10 Mio de `\r` passerait la limite apres nettoyage,
     * alors que c'est bien 10 Mio qui ont traverse la ligne de l'eleve.
     */
    const gonfle = `${UN_VTT}${'\r\n'.repeat(POIDS_MAXIMAL_VTT)}`
    assert.ok(gonfle.length > POIDS_MAXIMAL_VTT)
    assert.ok(nettoyerVtt(gonfle).length < POIDS_MAXIMAL_VTT)
    assert.equal(vttValable(gonfle).ok, false)
  })
})

describe('Les langues', () => {
  it('le francais est ouvert, le reste ne l’est pas encore', () => {
    assert.equal(langueOuverte('fr'), true)
    // Pas un oubli : le choix de l'alphabet se valide avec des lecteurs.
    assert.equal(langueOuverte('ff'), false)
    assert.equal(langueOuverte('en'), false)
    assert.equal(langueOuverte(''), false)
  })

  it('et la liste n’est pas vide', () => {
    assert.ok(LANGUES_DE_SOUS_TITRES.length > 0)
  })
})

describe('Le compte rendu au professeur', () => {
  it('compte les sous-titres', () => {
    /*
     * « Depose » ne se verifie pas ; « 2 sous-titres » se compare a ce que le
     * professeur attendait. C'est la seule prise qu'il a sur le resultat.
     */
    const deux = [
      'WEBVTT',
      '',
      '00:00:01.000 --> 00:00:02.000',
      'Un.',
      '',
      '00:00:03.000 --> 00:00:04.000',
      'Deux.',
      '',
    ].join('\n')
    assert.equal(nombreDeSousTitres(deux), 2)
    assert.equal(nombreDeSousTitres('WEBVTT\n'), 0)
  })
})
