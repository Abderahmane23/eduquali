import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Fire } from '@phosphor-icons/react/dist/csr/Fire'

import { progression, type Progression } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { Anneau } from './Anneau'
import { BadgeDessine } from './BadgeDessine'
import { ChiffreQuiMonte, celebrer } from './Reussite'

/**
 * « Votre semaine », en tête de l'accueil de l'élève (20/12).
 *
 * Trois choses, d'après l'étude des concurrents :
 *
 *   * la série, comptée en SEMAINES (Khan Academy), pas en jours : un élève
 *     qui paie ses données ne doit pas la perdre pour un jour sans réseau ;
 *   * l'objectif de la semaine, séparé de la série (Duolingo y a gagné
 *     3,3 % de rétention à 14 jours) ;
 *   * les badges, sur des étapes réelles, chacun avec son chemin.
 *
 * Jamais vide : à zéro, la carte dit ce qui fait démarrer la série.
 */
export function MaSemaine() {
  const etat = useAsync<Progression>(() => progression.lire(), [])
  if (etat.error) return null
  const p = etat.data

  const semaines = p?.serie.semaines ?? 0
  const fait = p?.objectif.fait ?? 0
  const cible = p?.objectif.cible ?? 2
  const obtenus = p?.badges.filter((b) => b.obtenu).length ?? 0
  const prochain = p?.badges.find((b) => !b.obtenu)
  const { message: nouveau, badges: badgesNeufs, allumage } = useNouveaute(p)

  return (
    <section className="ma-semaine card" aria-labelledby="ma-semaine-titre" aria-busy={etat.loading}>
      <h2 id="ma-semaine-titre" className="ma-semaine__titre">Votre semaine</h2>
      {nouveau && <p className="ma-semaine__nouveau" role="status">{nouveau}</p>}

      <div className="ma-semaine__grille">
        <div className={`serie${semaines > 0 ? ' serie--active' : ''}${allumage ? ' serie--allumage' : ''}`}>
          <Fire className="serie__icone" weight="duotone" aria-hidden="true" />
          <div>
            <p className="serie__chiffre">
              <ChiffreQuiMonte
                valeur={semaines}
                ecrire={(n) => `${Math.round(n)} semaine${Math.round(n) > 1 ? 's' : ''}`}
              />
            </p>
            <p className="serie__mot">
              {p?.serie.enDanger
                ? 'Un quiz d’ici dimanche, et la série continue.'
                : semaines > 0
                  ? 'de travail d’affilée'
                  : 'Un quiz ou une séance cette semaine lance votre série.'}
            </p>
          </div>
        </div>

        <div className="objectif">
          <Anneau
            valeur={cible > 0 ? fait / cible : 0}
            description={`Objectif de la semaine : ${fait} sur ${cible}`}
          >
            <strong>{fait}/{cible}</strong>
          </Anneau>
          <p className="objectif__mot">
            {p?.objectif.atteint
              ? 'Objectif de la semaine atteint.'
              : 'Deux activités cette semaine : un quiz terminé ou une séance suivie.'}
          </p>
        </div>
      </div>

      {/*
        Huit icônes et une phrase : le prochain badge, avec son chemin. La
        liste des huit phrases faisait défiler tout l'écran d'un téléphone.
      */}
      <ul className="badges" aria-label={`Badges : ${obtenus} sur ${p?.badges.length ?? 8}`}>
        {(p?.badges ?? []).map((b) => (
          <li
            key={b.id}
            className={`badge${badgesNeufs.includes(b.id) ? ' badge--nouveau' : ''}`}
            title={b.obtenu ? b.titre : b.pourLObtenir}
            aria-label={b.obtenu ? `Obtenu : ${b.titre}` : `À obtenir : ${b.pourLObtenir}`}
          >
            <BadgeDessine id={b.id} obtenu={b.obtenu} taille={44} />
          </li>
        ))}
      </ul>
      {p && (
        <p className="badges__prochain">
          {obtenus} badge{obtenus > 1 ? 's' : ''} sur {p.badges.length}.
          {prochain ? ` Prochain : ${prochain.pourLObtenir}` : ' Vous les avez tous.'}
        </p>
      )}

      <div className="ma-semaine__liens">
        <Link className="btn btn--primary" to="/quiz">Faire un quiz</Link>
        <Link className="btn btn--quiet" to="/rapport">Envoyer à mes parents</Link>
      </div>
    </section>
  )
}

/**
 * Un badge gagné, ou l'objectif atteint, depuis la dernière visite (20/12) :
 * une phrase et des confettis légers, une fois. Ce qui a déjà été vu est
 * gardé dans ce navigateur ; sans stockage, il n'y a simplement pas de fête.
 */
function useNouveaute(p: Progression | undefined): {
  message: string | null
  badges: string[]
  allumage: boolean
} {
  const [message, setMessage] = useState<string | null>(null)
  const [badges, setBadges] = useState<string[]>([])
  const [allumage, setAllumage] = useState(false)
  useEffect(() => {
    if (!p) return
    const semaine = new Date().toISOString().slice(0, 10)
    const obtenus = p.badges.filter((b) => b.obtenu).map((b) => b.id)
    let vus: string[] | null = null
    let objectifVu = ''
    try {
      const brut = window.localStorage.getItem('badges-vus')
      vus = brut ? (JSON.parse(brut) as string[]) : null
      objectifVu = window.localStorage.getItem('objectif-vu') ?? ''
    } catch {
      return
    }
    const nouveaux = vus === null ? [] : p.badges.filter((b) => b.obtenu && !vus!.includes(b.id))
    const lundi = lundiDe(semaine)
    const objectifNeuf = p.objectif.atteint && objectifVu !== lundi
    // La flamme s'allume la première fois qu'on la voit active cette semaine.
    let flammeVue = ''
    try {
      flammeVue = window.localStorage.getItem('flamme-vue') ?? ''
    } catch {
      flammeVue = lundi
    }
    if (p.serie.actifCetteSemaine && flammeVue !== lundi) setAllumage(true)
    try {
      window.localStorage.setItem('badges-vus', JSON.stringify(obtenus))
      if (p.objectif.atteint) window.localStorage.setItem('objectif-vu', lundi)
      if (p.serie.actifCetteSemaine) window.localStorage.setItem('flamme-vue', lundi)
    } catch {
      // Rien : la fête n'aura simplement pas lieu.
    }
    setBadges(nouveaux.map((b) => b.id))
    if (nouveaux.length > 0) {
      setMessage(`Nouveau badge : ${nouveaux.map((b) => b.titre).join(', ')}.`)
      void celebrer({ leger: true })
    } else if (objectifNeuf) {
      setMessage('Objectif de la semaine atteint.')
      void celebrer({ leger: true })
    }
  }, [p])
  return { message, badges, allumage }
}

/** Le lundi de la semaine d'un jour « AAAA-MM-JJ ». */
function lundiDe(jour: string): string {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
