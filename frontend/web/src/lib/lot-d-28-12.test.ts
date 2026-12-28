import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const lire = (chemin: string) => readFileSync(join(__dirname, chemin), 'utf8')

describe('lot D, la salle de cours (28/12)', () => {
  it('LA SALLE DIT SA DURÉE ET SON HEURE DE FIN, VENUES DU SERVEUR', () => {
    const salle = lire('../screens/Room.tsx')
    expect(salle).toContain('setDebutIso(acces.startsAt)')
    expect(salle).toContain('<LigneDeDuree horaire={horaire} />')
    const serveur = lire('../../../../backend/api/[[...route]].ts')
    expect(serveur).toContain('startsAt: seance.starts_at,')
    expect(serveur).toContain('durationMinutes: Number(seance.duration_minutes ?? 90),')
  })

  it('UNE FENÊTRE PRÉVIENT VINGT MINUTES AVANT LA FIN, UNE SEULE FOIS', () => {
    const aides = lire('../components/SalleAides.tsx')
    expect(aides).toContain('horaire.resteMinutes <= 20 && horaire.resteMinutes > 0')
    expect(aides).toContain('window.sessionStorage.setItem(cle, \'1\')')
    expect(lire('../screens/Room.tsx')).toContain('<AlerteVingtMinutes horaire={horaire} seanceId={id} role={role} />')
  })

  it('TROIS BULLES D’AIDE AU PREMIER PASSAGE : LA MAIN, LE SIGNAL, LE MICRO', () => {
    const aides = lire('../components/SalleAides.tsx')
    expect(aides).toContain("titre: 'Lever la main'")
    expect(aides).toContain("titre: 'J’ai compris, je suis perdu'")
    expect(aides).toContain("titre: 'Votre micro'")
    expect(aides).toContain("titre: 'Micro, quitter, terminer'")
    expect(lire('../screens/Room.tsx')).toContain('<BullesDAide role={role} />')
  })
})
