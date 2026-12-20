import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Fire } from '@phosphor-icons/react/dist/csr/Fire'

import { progression, type Badge, type NiveauDeBadge, type Progression } from '../api/server'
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
 *   * les badges, à quatre niveaux (bronze, argent, or, platine), chacun
 *     avec sa marche suivante.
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
  const prochain = p ? marcheLaPlusProche(p.badges) : undefined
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
        Six badges et une phrase : la marche la plus proche, avec où en est
        l'élève. La couleur dit le niveau, la pastille le nombre atteint.
      */}
      <ul className="badges" aria-label={`Badges : ${obtenus} sur ${p?.badges.length ?? 6}`}>
        {(p?.badges ?? []).map((b) => (
          <li
            key={b.id}
            className={`badge${badgesNeufs.includes(b.id) ? ' badge--nouveau' : ''}`}
            title={`${b.titre}. ${b.pourLObtenir}`}
            aria-label={b.obtenu ? `${b.titre}. ${b.pourLObtenir}` : `À obtenir : ${b.pourLObtenir}`}
          >
            <BadgeDessine id={b.id} niveau={niveauDe(b)} nombre={nombreDe(b)} taille={44} />
          </li>
        ))}
      </ul>
      {p && (
        <p className="badges__prochain">
          {prochain
            ? `Prochain : ${prochain.pourLObtenir.replace(/\.$/, '')}${
                prochain.seuil ? ` (${prochain.valeur ?? 0} sur ${prochain.seuil})` : ''
              }.`
            : 'Tous vos badges sont au platine.'}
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
/** Le niveau d'un badge ; un serveur d'avant le 20/12 n'en a qu'un. */
function niveauDe(b: Badge): NiveauDeBadge | null {
  if (b.niveau !== undefined) return b.niveau
  return b.obtenu ? 'bronze' : null
}

/** Le nombre de la pastille : le seuil atteint, ou le premier à atteindre. */
function nombreDe(b: Badge): number | undefined {
  const seuils = b.seuils
  if (!seuils || seuils.length === 0) return undefined
  const rang = ['bronze', 'argent', 'or', 'platine'].indexOf(niveauDe(b) ?? '')
  return rang >= 0 ? seuils[rang] : seuils[0]
}

/**
 * La marche la plus proche : le badge dont l'élève a fait la plus grande part
 * du chemin vers le niveau suivant. Un élève à 2 quiz sur 3 voit « 3 quiz »,
 * pas « 180 questions du jour ».
 */
export function marcheLaPlusProche(badges: Badge[]): Badge | undefined {
  const restants = badges.filter((b) => (b.seuil === undefined ? !b.obtenu : b.seuil !== null))
  return restants.reduce<Badge | undefined>((meilleur, b) => {
    const part = b.seuil ? (b.valeur ?? 0) / b.seuil : 0
    const sienne = meilleur?.seuil ? (meilleur.valeur ?? 0) / meilleur.seuil : -1
    return part > sienne ? b : meilleur
  }, undefined)
}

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
    // Un niveau gagné est une nouveauté : la clé porte le niveau (20/12).
    const cle = (b: Badge) => `${b.id}:${niveauDe(b)}`
    const obtenus = p.badges.filter((b) => b.obtenu).map(cle)
    let vus: string[] | null = null
    let objectifVu = ''
    try {
      const brut = window.localStorage.getItem('badges-vus-2')
      vus = brut ? (JSON.parse(brut) as string[]) : null
      objectifVu = window.localStorage.getItem('objectif-vu') ?? ''
    } catch {
      return
    }
    const nouveaux = vus === null ? [] : p.badges.filter((b) => b.obtenu && !vus!.includes(cle(b)))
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
      window.localStorage.setItem('badges-vus-2', JSON.stringify(obtenus))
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
