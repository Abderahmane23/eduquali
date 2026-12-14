import { describe, expect, it } from 'vitest'

import {
  COURRIEL,
  LIEN_COURRIEL,
  NUMEROS,
  lienTelephone,
  numeroAffiche,
} from './contact'

/*
 * Un numéro faux sur une page de contact ne lève rien : il sonne chez
 * quelqu'un d'autre. Ces épreuves tiennent la forme — neuf chiffres, le bon
 * indicatif, un lien que tous les téléphones composent.
 */
describe('joindre EduQuali', () => {
  it('trois numéros guinéens, de neuf chiffres, tous différents', () => {
    expect(NUMEROS).toHaveLength(3)
    for (const numero of NUMEROS) expect(numero).toMatch(/^6\d{8}$/)
    expect(new Set<string>(NUMEROS).size).toBe(3)
  })

  it('s’affichent groupés, avec l’indicatif', () => {
    expect(numeroAffiche('611725121')).toBe('+224 611 72 51 21')
    expect(numeroAffiche('626 37 41 03')).toBe('+224 626 37 41 03')
  })

  it('un numéro illisible reste tel quel plutôt que d’être inventé', () => {
    expect(numeroAffiche('12345')).toBe('12345')
  })

  it('LE LIEN PORTE LA FORME INTERNATIONALE, SANS ESPACE', () => {
    // « tel:611 72 51 21 » compose un numéro local, et échoue depuis l'étranger.
    expect(lienTelephone('611725121')).toBe('tel:+224611725121')
    expect(lienTelephone('613 11 08 97')).toBe('tel:+224613110897')
  })

  it('le courriel', () => {
    expect(COURRIEL).toBe('contact@eduquali.com')
    expect(LIEN_COURRIEL).toBe('mailto:contact@eduquali.com')
  })
})
