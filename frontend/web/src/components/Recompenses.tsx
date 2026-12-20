import { Link } from 'react-router-dom'

import type { ClassementDesEleves } from '../api/server'
import { Icon, type IconName } from './ui'

/**
 * L'accueil de l'élève, en jeu (19/12).
 *
 * Demande du propriétaire : un accueil « gamifié », avec des appels clairs et
 * une récompense visible à chaque geste. Trois blocs :
 *
 *   * « Par quoi commencer » : chaque geste dit ce qu'il rapporte ;
 *   * le classement : les vingt premiers parmi les vrais comptes élèves ;
 *   * « Inviter un ami », par WhatsApp, avec le lien du site.
 *
 * Les points viennent du serveur (migration 0089) : 100 à l'inscription, 80
 * par quiz terminé, 100 par séance suivie, 200 par cours acheté. Les nombres
 * affichés sont ceux que rend `/classement`, jamais tapés ici.
 */

/** Le barème tel que le dit le serveur, ou celui du 19/12 en attendant. */
const BAREME_PAR_DEFAUT: ClassementDesEleves['bareme'] = {
  inscription: 100,
  quiz: 80,
  seance: 100,
  achat: 200,
}

export function ParQuoiCommencer({
  bareme = BAREME_PAR_DEFAUT,
}: {
  bareme?: ClassementDesEleves['bareme']
}) {
  const missions: {
    icone: IconName
    titre: string
    points: number
    bouton: string
    vers: string
  }[] = [
    { icone: 'clipboard', titre: 'Terminer un quiz', points: bareme.quiz, bouton: 'Commencer un quiz', vers: '/quiz' },
    { icone: 'play', titre: 'Suivre un cours en direct', points: bareme.seance, bouton: 'Rejoindre un cours', vers: '/direct' },
    { icone: 'file', titre: 'Acheter un cours', points: bareme.achat, bouton: 'Ouvrir la biblio', vers: '/cours' },
  ]

  return (
    <section className="stack stack--tight" aria-labelledby="par-quoi-commencer">
      <h2 id="par-quoi-commencer" className="section-title">
        Par quoi commencer
      </h2>
      <ul className="missions">
        {missions.map((mission) => (
          <li className="mission" key={mission.vers}>
            <span className="mission__tete">
              <Icon name={mission.icone} size={20} />
              <span className="mission__points">+{mission.points} points</span>
            </span>
            <strong>{mission.titre}</strong>
            <Link className="btn btn--primary mission__bouton" to={mission.vers}>
              {mission.bouton}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * Le classement des élèves : un podium, puis les rangs 4 à 20.
 *
 * L'élève se voit toujours : surligné dans la liste, ou ajouté dessous avec
 * son rang quand il n'est pas dans les vingt premiers.
 */
export function Classement({ donnees }: { donnees: ClassementDesEleves }) {
  const podium = donnees.top.slice(0, 3)
  const suite = donnees.top.slice(3, 20)
  const dedans = donnees.top.some((l) => l.moi)

  return (
    <section className="card classement" aria-labelledby="classement-titre">
      <div className="row row--between">
        <h2 id="classement-titre" className="carte-titre">
          Classement
        </h2>
        <span className="chip">{donnees.moi.points} points</span>
      </div>

      {donnees.top.length === 0 ? (
        <>
          {/* Le podium à vide (20/12) : on voit ce qu'il y a à gagner. */}
          <ol className="podium" aria-label="Podium, encore vide">
            {[2, 1, 3].map((rang) => (
              <li key={rang} className={`podium__place podium__place--${rang}`}>
                <span className="podium__rang" aria-label={`${rang}e`}>
                  {rang}
                </span>
                <strong className="podium__nom">—</strong>
                <span className="muted small">0 pts</span>
              </li>
            ))}
          </ol>
          <p className="muted small">
            Le classement s’ouvre avec les premiers points : un quiz terminé en
            rapporte {BAREME_PAR_DEFAUT.quiz}.
          </p>
        </>
      ) : (
        <>
          <ol className="podium">
            {podium.map((place) => (
              <li
                key={place.rang + place.nom}
                className={`podium__place podium__place--${place.rang}${place.moi ? ' podium__place--moi' : ''}`}
              >
                <span className="podium__rang" aria-label={`${place.rang}e`}>
                  {place.rang}
                </span>
                <strong className="podium__nom">{place.moi ? 'Vous' : place.nom}</strong>
                <span className="muted small">{place.points} pts</span>
              </li>
            ))}
          </ol>

          {suite.length > 0 ? (
            <ol className="classement__liste" start={4}>
              {suite.map((ligne) => (
                <li
                  key={ligne.rang + ligne.nom}
                  className={`classement__ligne${ligne.moi ? ' classement__ligne--moi' : ''}`}
                >
                  <span className="classement__rang">{ligne.rang}</span>
                  <span className="classement__nom">{ligne.moi ? 'Vous' : ligne.nom}</span>
                  <span className="classement__points">{ligne.points} pts</span>
                </li>
              ))}
            </ol>
          ) : null}

          {!dedans && donnees.moi.rang ? (
            <p className="classement__ligne classement__ligne--moi">
              <span className="classement__rang">{donnees.moi.rang}</span>
              <span className="classement__nom">Vous</span>
              <span className="classement__points">{donnees.moi.points} pts</span>
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}

/**
 * « Inviter un ami » : WhatsApp s'ouvre avec le lien du site (19/12).
 *
 * Le message ne tutoie ni ne vouvoie : c'est l'élève qui l'envoie, avec ses
 * mots à lui s'il veut les changer.
 */
const MESSAGE_D_INVITATION =
  'Je révise avec EduQuali : des cours en direct, des quiz et un assistant '
  + 'pour les exercices. L’inscription est gratuite :'

/** Le lien WhatsApp, avec le lien de parrainage de l'élève quand il l'a. */
export const lienDInvitation = (lien = 'https://eduquali.com') =>
  `https://wa.me/?text=${encodeURIComponent(`${MESSAGE_D_INVITATION} ${lien}`)}`

/**
 * `lien` : le lien de parrainage de l'élève (19/12). L'ami qui s'inscrit par
 * lui rapporte des points à celui qui l'a invité.
 */
export function InviterUnAmi({ lien }: { lien?: string | null }) {
  return (
    <a
      className="btn btn--ghost"
      href={lienDInvitation(lien ?? undefined)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icon name="send" size={18} />
      Inviter un ami
    </a>
  )
}
