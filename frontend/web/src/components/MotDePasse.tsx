import { useState, type InputHTMLAttributes } from 'react'
import { Eye } from '@phosphor-icons/react/dist/csr/Eye'
import { EyeSlash } from '@phosphor-icons/react/dist/csr/EyeSlash'

/**
 * Un mot de passe, et l'œil pour le voir (25/12).
 *
 * Demande du propriétaire : « ajouter l'œil au niveau du mot de passe du
 * login pour masquer/démasquer ». Sur un téléphone, on tape mal, et l'on ne
 * voit pas quoi : l'œil laisse vérifier avant d'envoyer. Il est posé dans le
 * champ, à droite, comme partout ailleurs sur un téléphone.
 *
 * Le même composant sert à la connexion, au nouveau mot de passe, à
 * l'inscription, à l'adresse de secours et au panneau de l'équipe : une règle
 * vaut pour toutes les pages.
 */
export function MotDePasse(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="mot-de-passe">
      <input {...props} type={visible ? 'text' : 'password'} className="field__input mot-de-passe__champ" />
      <button
        type="button"
        className="mot-de-passe__oeil"
        aria-pressed={visible}
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeSlash size={22} aria-hidden="true" /> : <Eye size={22} aria-hidden="true" />}
      </button>
    </span>
  )
}
