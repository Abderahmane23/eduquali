import { useEffect, useState } from 'react'

/**
 * L'animation du haut de l'accueil (28/12, demande du propriétaire).
 *
 * « Une discussion avec l'IA, qui ouvre un exercice du labo dans le chat et
 * donne le lien d'un cours ; puis l'application va au cours, descend en bas
 * et lance un exercice. » Quatre scènes, trois secondes chacune, en boucle.
 *
 * Un dessin de l'application, pas une capture : il se lit à toute taille et
 * ne pèse rien. Décoratif pour un lecteur d'écran, qui en lit le résumé.
 * Avec le mouvement réduit, la première scène reste, sans boucle.
 */
const SCENES = ['chat', 'labo', 'cours', 'exercice'] as const
const DUREE = 3200

export function AnimationDuHero() {
  const [rang, setRang] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const minuterie = window.setInterval(() => setRang((r) => (r + 1) % SCENES.length), DUREE)
    return () => window.clearInterval(minuterie)
  }, [])

  const scene = SCENES[rang]!
  return (
    <div className="anim">
      <p className="sr-only">
        Démonstration : l’assistant explique la chute libre, ouvre l’exercice du labo, donne le lien du
        chapitre ; le chapitre se lit jusqu’en bas, puis un exercice est réussi.
      </p>
      <div className="anim__telephone" aria-hidden="true">
        <div className="anim__barre">
          <span className="anim__point" />
          {scene === 'cours' || scene === 'exercice' ? 'Cours · Physique' : 'Assistant EduQuali'}
        </div>

        {scene === 'chat' || scene === 'labo' ? (
          <div className="anim__chat" key="chat">
            <p className="anim__bulle anim__bulle--eleve">Je ne comprends pas la chute libre.</p>
            <p className="anim__bulle anim__bulle--ia" style={{ animationDelay: '500ms' }}>
              Une bille lâchée tombe de plus en plus vite. Essayez vous-même :
              <span className="anim__lien">Labo · Chute libre →</span>
            </p>
            {scene === 'labo' ? (
              <>
                <div className="anim__labo">
                  <div className="anim__tour">
                    <span className="anim__bille" />
                  </div>
                  <div className="anim__mesure">
                    <span>Durée</span>
                    <strong>2,02 s</strong>
                    <span>20 m · Terre</span>
                  </div>
                </div>
                <p className="anim__bulle anim__bulle--ia" style={{ animationDelay: '1300ms' }}>
                  Puis lisez le chapitre :
                  <span className="anim__lien anim__lien--touche">Cours · L’énergie mécanique →</span>
                </p>
              </>
            ) : null}
          </div>
        ) : (
          <div className="anim__cours" key="cours">
            <div className={scene === 'cours' ? 'anim__defile anim__defile--descend' : 'anim__defile anim__defile--bas'}>
              <p className="anim__titre">L’énergie mécanique</p>
              <span className="anim__ligne" />
              <span className="anim__ligne" />
              <span className="anim__ligne anim__ligne--courte" />
              <p className="anim__formule">Énergie cinétique = ½ × m × v²</p>
              <span className="anim__ligne" />
              <span className="anim__ligne anim__ligne--courte" />
              <div className="anim__retenir">
                <span className="anim__ligne" />
                <span className="anim__ligne anim__ligne--courte" />
              </div>
              {scene === 'cours' ? (
                <span className="anim__bouton">Faire les 4 exercices</span>
              ) : (
                <div className="anim__exercice">
                  <p>En tombant, l’énergie de position de la bille…</p>
                  <span className="anim__choix">reste la même</span>
                  <span className="anim__choix anim__choix--juste">se change en énergie cinétique</span>
                  <span className="anim__juste">Juste.</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <ol className="anim__etapes" aria-hidden="true">
        {SCENES.map((s, i) => (
          <li key={s} className={i === rang ? 'anim__etape anim__etape--active' : 'anim__etape'} />
        ))}
      </ol>
    </div>
  )
}
