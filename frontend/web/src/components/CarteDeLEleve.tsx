import { progression, type OlympiadesMoi } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { BadgeDessine } from './BadgeDessine'
import { niveauDe, nombreDe } from './MaSemaine'
import { Reprendre } from './Reprendre'

/**
 * La carte de l'élève, en tête de son accueil (27/12, le croquis du
 * propriétaire) : « Nom · classe », « Mes badges », « Reprendre [Aucun] ».
 *
 * Elle remplace « Bonjour Aïssatou. » et les points au classement : le
 * propriétaire a retiré la salutation, les points et le classement de
 * l'accueil. Les badges obtenus, en petit ; la ligne mène à « Votre semaine »,
 * où chacun dit la marche suivante.
 */
export function CarteDeLEleve({
  nom,
  classe,
  moi,
  epreuveDite,
}: {
  nom: string
  classe: string | null
  moi: OlympiadesMoi | null | undefined
  epreuveDite: boolean | undefined
}) {
  const lecture = useAsync(() => progression.lire().catch(() => null), [])
  const obtenus = lecture.data?.badges.filter((b) => b.obtenu) ?? []
  return (
    <section className="carte-eleve" aria-label="Mon profil">
      <h1 className="carte-eleve__nom">
        {nom}
        {classe ? <span className="carte-eleve__classe"> · {classe}</span> : null}
      </h1>
      <a className="carte-eleve__badges" href="#ma-semaine">
        <span className="carte-eleve__libelle">Mes badges</span>
        <span className="carte-eleve__rangee">
          {obtenus.length === 0 ? (
            <span className="muted small">{lecture.loading ? '…' : 'Aucun pour l’instant'}</span>
          ) : (
            obtenus.slice(0, 6).map((b) => <BadgeDessine key={b.id} id={b.id} niveau={niveauDe(b)} nombre={nombreDe(b)} taille={26} />)
          )}
        </span>
        <span className="carte-eleve__chevron" aria-hidden="true" />
      </a>
      <Reprendre moi={moi} epreuveDite={epreuveDite} enLigne />
    </section>
  )
}
