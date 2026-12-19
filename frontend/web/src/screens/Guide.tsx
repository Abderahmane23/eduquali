import { Link } from 'react-router-dom'

import { PageHead } from '../components/kit'

/**
 * Le guide du professeur (19/12).
 *
 * Tiré de la revue marketing : « How to publish your first course » et « How
 * to attract students online ». Deux listes courtes, chacune menant au geste
 * qu'elle décrit. Rien d'autre : un guide se lit en une minute, ou pas.
 */
const PUBLIER = [
  { titre: 'Choisissez un chapitre que vos élèves demandent souvent', texte: 'Un sujet précis se vend mieux qu’un programme entier.' },
  { titre: 'Enregistrez des vidéos courtes', texte: 'Dix minutes par vidéo, une idée par vidéo, un exercice corrigé à la fin.' },
  { titre: 'Fixez votre prix, puis publiez', texte: 'Votre part s’affiche pendant que vous saisissez le prix.' },
]

const ATTIRER = [
  { titre: 'Partagez votre lien de profil', texte: 'Dans vos groupes WhatsApp, sur Facebook, dans la bio de vos vidéos TikTok.' },
  { titre: 'Programmez une première séance en direct', texte: 'Les élèves réservent leur place, et découvrent votre façon d’enseigner.' },
  { titre: 'Proposez un quiz après chaque séance', texte: 'Il rapporte des points à l’élève, et lui donne une raison de revenir.' },
]

export function Guide() {
  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title="Le guide du professeur" onBack />

      <section className="stack stack--tight">
        <h2 className="section-title">Publier votre premier cours</h2>
        <ol className="guide">
          {PUBLIER.map((etape) => (
            <li key={etape.titre}>
              <strong>{etape.titre}</strong>
              <span className="muted small">{etape.texte}</span>
            </li>
          ))}
        </ol>
        <Link className="btn btn--primary" to="/cours/nouveau">
          Publier un cours vidéo
        </Link>
      </section>

      <section className="stack stack--tight">
        <h2 className="section-title">Attirer vos premiers élèves</h2>
        <ol className="guide">
          {ATTIRER.map((etape) => (
            <li key={etape.titre}>
              <strong>{etape.titre}</strong>
              <span className="muted small">{etape.texte}</span>
            </li>
          ))}
        </ol>
        <Link className="btn btn--ghost" to="/direct/nouveau">
          Programmer une séance
        </Link>
      </section>
    </div>
  )
}
