import { useEffect, useRef, useState, type CSSProperties } from 'react'

/**
 * L'animation du haut de l'accueil (28/12, demande du propriétaire).
 *
 * « Une discussion avec l'IA, qui ouvre un exercice du labo dans le chat et
 * donne le lien d'un cours ; puis l'application va au cours, descend en bas
 * et lance un exercice. »
 *
 * Revue du même jour : « trop rapide ; du vrai texte de cours ; qu'elle
 * apparaisse au démarrage, avec des micro-actions, et une fin en douceur ».
 * Donc : vingt secondes par tour (quatre scènes de 4,4 à 5,6 s) ; le chapitre
 * « L'énergie mécanique » et son exercice tels qu'ils sont en ligne
 * (`public/lecons/10e/physique.json`) ; le téléphone qui se pose à
 * l'ouverture ; l'assistant qui écrit avant de répondre, un doigt qui touche
 * chaque lien et chaque bouton ; un fondu entre deux scènes.
 *
 * Un dessin de l'application, pas une capture : décoratif pour un lecteur
 * d'écran, qui en lit le résumé. Mouvement réduit : la première scène, fixe.
 *
 * Lot 7 (29/12) : une cinquième scène, « document → carte mentale ». L'élève
 * dépose son cours, l'application en tire la carte, branche par branche.
 */
const SCENES = [
  { id: 'chat', duree: 4800, barre: 'Assistant EduQuali' },
  { id: 'labo', duree: 5600, barre: 'Assistant EduQuali' },
  { id: 'cours', duree: 5600, barre: 'Cours · Physique · 10e' },
  { id: 'exercice', duree: 4400, barre: 'Exercices · 4 sur 4' },
  { id: 'carte', duree: 5400, barre: 'Fiches · Carte mentale' },
] as const

/** Le fondu de sortie, avant la scène suivante. */
const SORTIE = 450

/** Un délai d'animation, posé sur l'élément : `--de`, `--pendant`, `--tap`. */
const temps = (valeurs: Record<string, number>) =>
  Object.fromEntries(Object.entries(valeurs).map(([k, v]) => [`--${k}`, `${v}ms`])) as CSSProperties

function Ecrit({ de, pendant }: { de: number; pendant: number }) {
  return (
    <p className="anim__ecrit" style={temps({ de, pendant })}>
      <span />
      <span />
      <span />
    </p>
  )
}

export function AnimationDuHero() {
  const [rang, setRang] = useState(0)
  const [sortie, setSortie] = useState(false)
  const [calme] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  )
  const cours = useRef<HTMLDivElement>(null)
  const cadre = useRef<HTMLDivElement>(null)
  // Un seul tour (30/12, revue) : une animation sans fin ne se met pas en pause
  // (WCAG 2.2.2), et elle tournait même hors de l'écran.
  const [fini, setFini] = useState(false)
  const [tour, setTour] = useState(0)
  const [visible, setVisible] = useState(true)
  const scene = SCENES[rang]!

  useEffect(() => {
    const zone = cadre.current
    if (!zone || typeof IntersectionObserver === 'undefined') return
    const vue = new IntersectionObserver(([entree]) => setVisible(entree?.isIntersecting ?? true))
    vue.observe(zone)
    return () => vue.disconnect()
  }, [])

  // La scène suivante, après un fondu ; après la dernière, on se pose.
  useEffect(() => {
    if (calme || fini || !visible) return
    const fondu = window.setTimeout(() => setSortie(true), scene.duree - SORTIE)
    const suite = window.setTimeout(() => {
      setSortie(false)
      if (rang === SCENES.length - 1) {
        setFini(true)
        setRang(0)
      } else {
        setRang((r) => r + 1)
      }
    }, scene.duree)
    return () => {
      window.clearTimeout(fondu)
      window.clearTimeout(suite)
    }
  }, [rang, calme, fini, visible, scene.duree])

  // Le cours se lit jusqu'en bas, doucement, avant le bouton des exercices.
  useEffect(() => {
    if (calme || scene.id !== 'cours') return
    const zone = cours.current
    if (!zone) return
    zone.scrollTop = 0
    const debut = performance.now() + 700
    const duree = 3000
    let image = 0
    const tour = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - debut) / duree))
      const lisse = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
      zone.scrollTop = lisse * (zone.scrollHeight - zone.clientHeight)
      if (p < 1) image = requestAnimationFrame(tour)
    }
    image = requestAnimationFrame(tour)
    return () => cancelAnimationFrame(image)
  }, [scene.id, calme])

  return (
    <div className="anim" ref={cadre}>
      <p className="sr-only">
        Démonstration : l’assistant explique la chute libre et ouvre l’exercice du labo, puis donne le lien du
        chapitre « L’énergie mécanique » ; le chapitre se lit jusqu’en bas, un exercice est réussi, et un cours
        déposé devient une carte mentale.
      </p>
      <div className="anim__telephone" aria-hidden="true">
        <div className="anim__barre">
          <span className="anim__point" />
          <span key={scene.barre} className="anim__barre-texte">
            {scene.barre}
          </span>
        </div>

        <div key={`${scene.id}-${tour}`} className={sortie ? 'anim__ecran anim__ecran--sortie' : 'anim__ecran'}>
          {scene.id === 'chat' ? (
            <div className="anim__chat">
              <p className="anim__bulle anim__bulle--eleve" style={temps({ de: 700 })}>
                Je ne comprends pas la chute libre.
              </p>
              <Ecrit de={1400} pendant={1100} />
              <p className="anim__bulle anim__bulle--ia" style={temps({ de: 2500 })}>
                Une bille lâchée tombe de plus en plus vite. Essayez vous-même :
                <span className="anim__lien anim__tap" style={temps({ tap: 3800 })}>
                  Labo · Chute libre →
                </span>
              </p>
            </div>
          ) : null}

          {scene.id === 'labo' ? (
            <div className="anim__chat">
              <p className="anim__bulle anim__bulle--ia anim__bulle--deja">
                Une bille lâchée tombe de plus en plus vite.
              </p>
              <div className="anim__labo" style={temps({ de: 150 })}>
                <div className="anim__tour">
                  <span className="anim__bille" style={temps({ de: 900 })} />
                </div>
                <div className="anim__mesure">
                  <span>Chute libre · 20 m · Terre</span>
                  <strong className="anim__mesure-attente" style={temps({ de: 900 })}>
                    …
                  </strong>
                  <strong className="anim__mesure-resultat" style={temps({ de: 1850 })}>
                    2,02 s
                  </strong>
                  <span className="anim__bouton-labo anim__tap" style={temps({ tap: 500 })}>
                    Lâcher la bille
                  </span>
                </div>
              </div>
              <Ecrit de={2400} pendant={1000} />
              <p className="anim__bulle anim__bulle--ia" style={temps({ de: 3400 })}>
                Pour comprendre pourquoi, lisez le chapitre :
                <span className="anim__lien anim__tap" style={temps({ tap: 4700 })}>
                  Cours · L’énergie mécanique →
                </span>
              </p>
            </div>
          ) : null}

          {scene.id === 'cours' ? (
            <div className="anim__cours" ref={cours}>
              <p className="anim__sur">Physique · 9 min de lecture</p>
              <p className="anim__titre">L’énergie mécanique</p>
              <p className="anim__resume">L’énergie cinétique, l’énergie de position et leurs échanges pendant une chute.</p>
              <p className="anim__intertitre">L’énergie cinétique</p>
              <p className="anim__texte">
                Un corps en mouvement possède une énergie liée à sa vitesse : l’énergie cinétique (Ec). Elle est
                d’autant plus grande que le corps est lourd et rapide.
              </p>
              <p className="anim__formule">Ec = ½ × m × v²</p>
              <p className="anim__intertitre">L’énergie de position</p>
              <p className="anim__texte">
                Un corps placé en hauteur possède une énergie liée à sa position : l’énergie de position (Ep). Une
                mangue accrochée à sa branche en possède ; en tombant, elle la transforme en mouvement.
              </p>
              <p className="anim__formule">Ep = m × g × h</p>
              <div className="anim__retenir">
                <strong>À retenir</strong>
                <span>L’énergie cinétique vaut Ec = ½ × m × v², en joules.</span>
                <span>L’énergie de position vaut Ep = m × g × h.</span>
              </div>
              <span className="anim__bouton anim__tap" style={temps({ tap: 4500 })}>
                Faire les 4 exercices
              </span>
            </div>
          ) : null}

          {scene.id === 'exercice' ? (
            <div className="anim__exercice">
              <p className="anim__question" style={temps({ de: 200 })}>
                Un objet tombe sans frottements. Que devient son énergie mécanique pendant la chute ?
              </p>
              <span className="anim__choix" style={temps({ de: 450 })}>
                Elle augmente
              </span>
              <span className="anim__choix" style={temps({ de: 550 })}>
                Elle diminue
              </span>
              <span className="anim__choix anim__choix--juste anim__tap" style={temps({ de: 650, tap: 1700 })}>
                Elle reste constante
              </span>
              <p className="anim__correction" style={temps({ de: 2200 })}>
                <strong>Juste.</strong> L’énergie de position perdue se retrouve en énergie cinétique.
              </p>
            </div>
          ) : null}

          {scene.id === 'carte' ? (
            <div className="anim__carte">
              <div className="anim__document" style={temps({ de: 150 })}>
                <span className="anim__fichier">PDF</span>
                <span className="anim__document-texte">
                  <strong>Mon cours de physique</strong>
                  <span>3 pages · L’énergie mécanique</span>
                </span>
              </div>
              <span className="anim__bouton anim__tap" style={temps({ tap: 1100 })}>
                Faire la carte mentale
              </span>
              <div className="anim__mindmap">
                <span className="anim__noeud anim__noeud--centre" style={temps({ de: 1800 })}>
                  L’énergie mécanique
                </span>
                <span className="anim__branches">
                  <span className="anim__noeud" style={temps({ de: 2300 })}>
                    Cinétique · Ec = ½ m v²
                  </span>
                  <span className="anim__noeud" style={temps({ de: 2700 })}>
                    Position · Ep = m g h
                  </span>
                  <span className="anim__noeud" style={temps({ de: 3100 })}>
                    Somme · Em = Ec + Ep
                  </span>
                  <span className="anim__noeud anim__noeud--retenir" style={temps({ de: 3500 })}>
                    Sans frottements, Em reste constante
                  </span>
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <ol className="anim__etapes" aria-hidden="true">
        {SCENES.map((s, i) => (
          <li key={s.id} className={i === rang ? 'anim__etape anim__etape--active' : 'anim__etape'} />
        ))}
      </ol>
      {fini && !calme ? (
        <button
          type="button"
          className="btn btn--ghost anim__revoir"
          onClick={() => {
            setTour((n) => n + 1)
            setFini(false)
          }}
        >
          Revoir la démonstration
        </button>
      ) : null}
    </div>
  )
}
