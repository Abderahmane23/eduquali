import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { aEnvoyer, pret, rangeesDeLaListe } from './SaisieDesEleves'

/*
 * Ajouter des élèves, un par rangée (lot 3.5, 25/12) : Nom, Prénom,
 * Téléphone, « Ajouter » pour le suivant, et un SMS d'inscription.
 */
describe('la saisie des élèves', () => {
  it('UNE RANGÉE EST PRÊTE AVEC UN NOM OU UN PRÉNOM ET NEUF CHIFFRES', () => {
    expect(pret({ nom: 'Barry', prenom: 'Mamadou', telephone: '620 12 12 12' })).toBe(true)
    expect(pret({ nom: '', prenom: 'Mamadou', telephone: '+224 620121212' })).toBe(true)
    expect(pret({ nom: 'Barry', prenom: '', telephone: '6201' })).toBe(false)
    expect(pret({ nom: '', prenom: '', telephone: '620121212' })).toBe(false)
  })

  it('LE SERVEUR REÇOIT « PRÉNOM NOM » ET LE NUMÉRO EN NEUF CHIFFRES', () => {
    expect(
      aEnvoyer([
        { nom: 'Barry', prenom: 'Mamadou', telephone: '620 12 12 12' },
        { nom: '', prenom: '', telephone: '' },
        { nom: 'Diallo', prenom: 'Aïssatou', telephone: '621' },
      ]),
    ).toEqual([{ nom: 'Mamadou Barry', numero: '620121212' }])
  })

  it('UNE LISTE COLLÉE REMPLIT LES RANGÉES : LE DERNIER MOT EST LE NOM DE FAMILLE', () => {
    expect(rangeesDeLaListe('Mamadou Aliou Barry, 620 12 12 12\nAïssatou Diallo 621000000')).toEqual([
      { nom: 'Barry', prenom: 'Mamadou Aliou', telephone: '620121212' },
      { nom: 'Diallo', prenom: 'Aïssatou', telephone: '621000000' },
    ])
  })

  it('ENTRÉE PASSE AU CHAMP SUIVANT, ET OUVRE LA RANGÉE SUIVANTE AU BOUT', () => {
    const source = readFileSync('src/components/SaisieDesEleves.tsx', 'utf-8')
    expect(source).toContain("if (ev.key !== 'Enter') return")
    expect(source).toContain('if (!estVide(rangees[i]!)) ajouter()')
    for (const mot of ['placeholder="Nom"', 'placeholder="Prénom"', 'inputMode="tel"']) expect(source).toContain(mot)
  })

  it('LE BILAN DIT LES SMS PARTIS, OU PROPOSE LE LIEN PAR WHATSAPP', () => {
    const ecran = readFileSync('src/screens/Configuration.tsx', 'utf-8')
    expect(ecran).toContain('SMS d’inscription envoyé')
    expect(ecran).toContain('Envoyer le lien par WhatsApp')
  })
})
