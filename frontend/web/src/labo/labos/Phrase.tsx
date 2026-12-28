import { useRef, useState, type ReactNode } from 'react'

import { tirer } from '../defis'
import {
  Choix,
  ConsigneDuDefi,
  PanneauDefis,
  Retour,
  useDefisDuLabo,
  useFocusApres,
  useVerifier,
  type Commun,
} from '../communs'
import {
  CANDIDATS_PAR_LANGUE,
  complete,
  depart,
  ecrire,
  juste,
  LANGUES,
  malPlaces,
  PHRASES,
  phraseDe,
  pointDe,
  poser,
  restants,
  retirer,
  type EtatPhrase,
  type Langue,
} from './phrase.regles'

/**
 * Le labo « La phrase en morceaux » (23/12, lot 4).
 *
 * Les groupes de mots d'une phrase, mélangés. On en touche un pour le poser
 * à la suite ; on touche un morceau posé pour le reprendre. Une phrase
 * complète mais mal rangée dit combien de morceaux sont à déplacer, sans
 * dire lesquels : la règle, elle, est chez la chouette.
 *
 * Comme pour la balance, toucher un défi charge sa phrase.
 *
 * Pas de grand titre (24/12) : la consigne en tête de scène dit déjà la
 * langue et le point de grammaire. La règle s'écrit une fois la phrase juste.
 */
const HORS_DEFI = 'Touchez un défi du jour pour ouvrir sa phrase.'

/**
 * La règle, avec ses mots anglais dits en anglais : « always », « does ».
 * Sans cela, un lecteur d'écran les prononce à la française.
 */
function regleDite(regle: string, langue: Langue): ReactNode {
  if (langue !== 'en') return regle
  return regle.split(/(« [^»]+ »)/).map((bout, i) =>
    bout.startsWith('« ') ? (
      <span key={i}>
        « <span lang="en">{bout.slice(2, -2)}</span> »
      </span>
    ) : (
      bout
    ),
  )
}

const CLE_LANGUE = 'labo-phrase-langue'

const langueRetenue = (): Langue => {
  try {
    return localStorage.getItem(CLE_LANGUE) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

export function LaboPhrase({ c, jour }: { c: Commun; jour: string }) {
  // Le choix de la langue (28/12) : les défis du jour viennent de celle-ci.
  const [langue, setLangue] = useState<Langue>(langueRetenue)
  const defis = useDefisDuLabo('phrase', jour, CANDIDATS_PAR_LANGUE[langue])
  // À l'ouverture : la phrase du premier défi du jour.
  const [etat, setEtat] = useState<EtatPhrase>(() => depart(defis[0]?.cible ?? PHRASES[0]!.id))
  useVerifier('phrase', defis, etat, c)

  const phrase = phraseDe(etat.phrase)
  const point = pointDe(phrase)
  const finie = juste(etat)
  const aPoser = restants(etat)
  const fautes = complete(etat) ? malPlaces(etat) : 0
  const enCours = defis.find((d) => d.cible === etat.phrase && !c.faits.has(`phrase:${d.id}`))
  const suivant = defis.find((d) => d.cible !== etat.phrase && !c.faits.has(`phrase:${d.id}`))

  /*
   * Le focus (24/12). Poser un morceau le retire de la réserve : le focus
   * retombait en haut de la page, et un élève au lecteur d'écran retraversait
   * la barre et le menu pour chacun des six morceaux. Il passe donc au
   * morceau voisin ; la phrase finie, au bouton de la suite.
   */
  const scene = useRef<HTMLDivElement>(null)
  const panneau = useRef<HTMLDivElement>(null)
  const focusApres = useFocusApres()
  const morceau = (zone: 'labo__morceaux' | 'labo__phrase', place: number) => {
    const boutons = scene.current?.querySelectorAll<HTMLElement>(`.${zone} .labo__morceau`)
    return boutons && boutons.length > 0 ? boutons[Math.min(place, boutons.length - 1)] : null
  }
  const laSuite = () =>
    panneau.current?.querySelector<HTMLElement>('[data-suite]') ?? panneau.current?.querySelector<HTMLElement>('[data-reprendre]')

  const charger = (id: string | undefined) => {
    if (!id) return
    focusApres(() => morceau('labo__morceaux', 0))
    setEtat(depart(id))
  }
  const prendre = (rang: number, place: number) => {
    // Le voisin dans la réserve ; sinon la phrase est complète : la suite si
    // elle est juste, le premier morceau posé si elle est à corriger.
    focusApres(() => morceau('labo__morceaux', place) ?? (scene.current?.querySelector('.labo__phrase--juste') ? laSuite() : morceau('labo__phrase', 0)))
    setEtat(poser(etat, rang))
  }
  const reprendre = (rang: number, place: number) => {
    focusApres(() => morceau('labo__phrase', place) ?? morceau('labo__morceaux', 0))
    setEtat(retirer(etat, rang))
  }

  return (
    <div className="labo__banc">
      <div className="labo__scene labo__scene--phrase" ref={scene}>
        <ConsigneDuDefi laboId="phrase" defis={defis} c={c} enCours={enCours} horsDefi={HORS_DEFI} />
        {/* La phrase qui se construit. La langue est posée sur chaque morceau,
            pas sur le groupe : son nom, lui, est en français. */}
        <div className={`labo__phrase${finie ? ' labo__phrase--juste' : ''}`} role="group" aria-label="Votre phrase">
          {finie ? (
            <p className="labo__phrase-finie" lang={point.langue}>
              {ecrire(etat)}
            </p>
          ) : etat.poses.length === 0 ? (
            <p className="labo__phrase-vide">Touchez les morceaux dans l’ordre de la phrase.</p>
          ) : (
            etat.poses.map((rang, place) => (
              <button key={rang} type="button" className="labo__morceau labo__morceau--pose" onClick={() => reprendre(rang, place)}>
                <span className="sr-only">Retirer : </span>
                <span lang={point.langue}>{phrase.morceaux[rang]}</span>
              </button>
            ))
          )}
        </div>
        {finie ? null : (
          <div className="labo__morceaux" role="group" aria-label="Morceaux à poser">
            {aPoser.map((rang, place) => (
              <button key={rang} type="button" className="labo__morceau" lang={point.langue} onClick={() => prendre(rang, place)}>
                {phrase.morceaux[rang]}
              </button>
            ))}
          </div>
        )}
        {/* Le retour est dans la scène (24/12) : sous la phrase, là où l'on regarde. */}
        {finie ? null : (
          <Retour ton={fautes > 0 ? 'ko' : 'neutre'}>
            {fautes > 0
              ? `${fautes > 1 ? `${fautes} morceaux ne sont pas à leur place` : 'Un morceau n’est pas à sa place'}. Touchez-en un pour le reprendre.`
              : etat.poses.length === 0
                ? `${phrase.morceaux.length} morceaux à poser.`
                : `${etat.poses.length} morceau${etat.poses.length > 1 ? 'x' : ''} sur ${phrase.morceaux.length}. Touchez un morceau posé pour le reprendre.`}
          </Retour>
        )}
      </div>
      <div className="labo__panneau" ref={panneau}>
        <Choix
          libelle="Langue"
          valeurs={['fr', 'en'] as const}
          valeur={langue}
          ecrire={(l) => LANGUES[l]}
          onChange={(l) => {
            setLangue(l)
            try {
              localStorage.setItem(CLE_LANGUE, l)
            } catch {
              // Un navigateur sans stockage garde le choix jusqu'à la fermeture.
            }
            const premier = tirer(jour, 'phrase', CANDIDATS_PAR_LANGUE[l]())[0]
            charger(premier?.cible ?? PHRASES.find((p) => p.point.startsWith(`${l}-`))?.id)
          }}
        />
        {finie ? <p className="labo__detail">La règle : {regleDite(point.regle, point.langue)}</p> : null}
        {finie && suivant ? (
          <button type="button" className="btn btn--primary" data-suite onClick={() => charger(suivant.cible)}>
            Passer à la phrase suivante
          </button>
        ) : null}
        {etat.poses.length > 0 ? (
          <button type="button" className="btn btn--quiet" data-reprendre onClick={() => charger(etat.phrase)}>
            {finie ? 'Refaire cette phrase' : 'Reprendre tous les morceaux'}
          </button>
        ) : null}
        <PanneauDefis
          laboId="phrase"
          defis={defis}
          c={c}
          onChoisir={(d) => charger(d.cible)}
          enCours={enCours}
          horsDefi={HORS_DEFI}
          suivantAuBouton={Boolean(suivant)}
        />
      </div>
    </div>
  )
}
