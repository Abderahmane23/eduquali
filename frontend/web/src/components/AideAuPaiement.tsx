import { NUMEROS, lienTelephone, numeroAffiche } from '../lib/contact'

/**
 * Un numéro à composer quand un paiement tarde ou n'aboutit pas.
 *
 * Celui qui attend devant un téléphone muet n'a qu'une question : à qui
 * parler. Le numéro vient de `lib/contact`, le même que sur la page de
 * contact.
 */
export function AideAuPaiement({ texte = 'Un souci avec le paiement ?' }: { texte?: string }) {
  const numero = NUMEROS[0]
  return (
    <p className="faint micro">
      {texte} Appelez le{' '}
      <a className="contact-lien" href={lienTelephone(numero)}>
        {numeroAffiche(numero)}
      </a>
      .
    </p>
  )
}
