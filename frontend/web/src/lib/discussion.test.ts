import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  LONGUEUR_MESSAGE,
  MESSAGES_GARDES,
  ajouter,
  messageAEnvoyer,
  messageRecu,
  type MessageDeSalle,
} from './discussion'

// Le nom entier est dans le jeton ; la classe ne lit que le prénom.
const eleve = { identity: 'place-1', name: 'Aïssatou Bah' }
const prof = { identity: 'prof-t1', name: 'Mamadou' }

describe('les messages d’un cours en direct', () => {
  it('UN ÉLÈVE NE PEUT PAS SE FAIRE PASSER POUR LE PROFESSEUR', () => {
    // Le message le prétend, le jeton signé par le serveur dit le contraire.
    const faux = { type: 'chat', text: 'Cours annulé', from: 'Mamadou', teacher: true }
    expect(messageRecu(faux, eleve)).toEqual({
      auteur: 'Aïssatou',
      texte: 'Cours annulé',
      duProfesseur: false,
      leMien: false,
    })
    expect(messageRecu({ type: 'chat', text: 'Page 12' }, prof)?.duProfesseur).toBe(true)
  })

  it('se lit d’un téléphone à un ordinateur : le même protocole', () => {
    const envoye = messageAEnvoyer('Bonjour', 'Aïssatou', false)
    expect(envoye).toEqual({
      type: 'chat',
      text: 'Bonjour',
      from: 'Aïssatou',
      teacher: false,
    })
    expect(messageRecu(envoye, eleve)?.texte).toBe('Bonjour')
    const mobile = readFileSync(
      '../mobile/lib/presentation/screens/live/live_room_page.dart',
      'utf-8',
    )
    for (const cle of ["'type': 'chat'", "'text': texte", "'from': nom", "'teacher':"]) {
      expect(mobile, cle).toContain(cle)
    }
  })

  it('vide, trop long, illisible ou sans expéditeur', () => {
    expect(messageRecu({ type: 'chat', text: '   ' }, eleve)).toBeNull()
    expect(messageRecu({ type: 'chat', text: 4 }, eleve)).toBeNull()
    expect(messageRecu({ type: 'hand', text: 'x' }, eleve)).toBeNull()
    expect(messageRecu({ type: 'chat', text: 'x' }, undefined)).toBeNull()
    expect(messageRecu({ type: 'chat', text: 'a'.repeat(900) }, eleve)?.texte).toHaveLength(
      LONGUEUR_MESSAGE,
    )
    expect(messageRecu({ type: 'chat', text: 'x' }, { identity: 'place-2' })?.auteur).toBe(
      'Un élève',
    )
  })

  it('le fil ne grandit pas sans fin', () => {
    let fil: MessageDeSalle[] = []
    for (let id = 1; id <= 200; id += 1) {
      fil = ajouter(fil, { id, auteur: 'A', texte: 'x', duProfesseur: false, leMien: false })
    }
    expect(fil).toHaveLength(MESSAGES_GARDES)
    expect(fil.at(-1)?.id).toBe(200)
  })

  it('SEUL LE PROFESSEUR OUVRE UN POINT DE CONTRÔLE', () => {
    // Le canal est ouvert à tous : le garde passe avant les deux types.
    const salle = readFileSync('src/screens/Room.tsx', 'utf-8')
    const garde = salle.indexOf('if (!estLeProfesseur(expediteur?.identity)) return')
    expect(garde).toBeGreaterThan(-1)
    expect(garde).toBeLessThan(salle.indexOf("message.type === 'checkpoint' &&"))
  })
})
