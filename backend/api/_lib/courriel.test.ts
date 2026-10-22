import assert from 'node:assert/strict'
import { test } from 'node:test'

import { gabaritIdentifiants, gabaritInvitationSms } from './courriel.ts'

/**
 * Les gabarits qui portent un mot de passe, ou une invitation.
 *
 * Ce qu'on eprouve ici n'est pas l'envoi — il demande une cle et un reseau —
 * mais le TEXTE. Un courriel part une fois et ne se reprend pas : une
 * apostrophe mal echappee, un mot de passe absent de la version texte, et
 * c'est un professeur qui ne peut pas se connecter et personne pour le
 * savoir.
 */
const donnees = {
  prenom: 'Mamadou',
  ecole: 'Lycée Donka',
  identifiant: '620000101',
  motDePasse: 'X7k2mQ',
}

test('la version texte porte le mot de passe', () => {
  /*
   * La raison d'etre de la version texte. Un client qui n'affiche pas le
   * HTML montrerait un courriel vide — et c'est celui qui porte le mot de
   * passe.
   */
  const { texte } = gabaritIdentifiants(donnees)
  for (const essentiel of ['X7k2mQ', '620000101', 'Mamadou']) {
    assert.ok(texte.includes(essentiel), `« ${essentiel} » manque au texte`)
  }
})

test('les deux versions disent la meme chose', () => {
  const { html, texte } = gabaritIdentifiants(donnees)
  for (const essentiel of ['X7k2mQ', '620000101', 'Mamadou']) {
    assert.ok(html.includes(essentiel), `« ${essentiel} » manque au HTML`)
    assert.ok(texte.includes(essentiel), `« ${essentiel} » manque au texte`)
  }
})

test('un nom d ecole ne peut pas casser le HTML', () => {
  // Un etablissement s'appelle comme il veut. « Groupe <A&B> » dans un
  // `<strong>` casserait la mise en page, et un nom choisi expres ferait
  // pire.
  const { html } = gabaritIdentifiants({
    ...donnees,
    ecole: '<script>alert("x")</script> & "Donka"',
  })
  assert.ok(!html.includes('<script>'), 'le script est passe tel quel')
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(html.includes('&amp;'))
})

test('il dit quoi faire si l on ne connait pas cette ecole', () => {
  /*
   * Un courriel non sollicite qui porte un mot de passe inquiete, et a
   * raison d'inquieter : n'importe quelle ecole peut saisir une adresse. Il
   * faut donc dire que le compte reste inerte tant que personne ne s'y
   * connecte.
   */
  const { texte, html } = gabaritIdentifiants(donnees)
  for (const version of [texte, html]) {
    const bas = version.toLowerCase()
    assert.ok(bas.includes('ignorez'), 'il ne dit pas d’ignorer')
    assert.ok(bas.includes('inutilisable'), 'il ne dit pas que le compte est inerte')
  }
})

test('le sujet nomme l ecole, pas le produit', () => {
  // « Bienvenue sur EduQuali » se lit comme une publicite et se jette.
  // « Lycee Donka vous a inscrit » se lit comme ce que c'est.
  const { sujet } = gabaritIdentifiants(donnees)
  assert.ok(sujet.includes('Lycée Donka'))
  assert.ok(!sujet.startsWith('EduQuali'))
})

test('l invitation tient dans un seul SMS', () => {
  // Au-dela de 160 caracteres, l'operateur facture deux messages et les
  // coupe parfois au mauvais endroit.
  const sms = gabaritInvitationSms({
    prenom: 'Mariama',
    professeur: 'Mamadou Barry',
  })
  assert.ok(sms.length <= 160, `${sms.length} caracteres`)
})

test('un nom tres long ne fait pas deborder le SMS', () => {
  const sms = gabaritInvitationSms({
    prenom: 'Mariama-Aissatou',
    professeur: 'Professeur Mamadou Saliou Barry Diallo de Nzérékoré',
  })
  assert.ok(sms.length <= 160, `${sms.length} caracteres`)
})

test('l invitation nomme le professeur, parce que c est lui qu on reconnait', () => {
  // Un eleve guineen ne connait pas « EduQuali ». Il connait son professeur,
  // et c'est ce nom-la qui lui dit que le message est vrai.
  const sms = gabaritInvitationSms({
    prenom: 'Mariama',
    professeur: 'Mamadou Barry',
  })
  assert.ok(sms.includes('Mamadou Barry'))
  assert.ok(sms.includes('Mariama'))
})
