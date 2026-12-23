import { useState } from 'react'

import {
  ConsigneDuDefi,
  Lecture,
  PanneauDefis,
  useDefisDuLabo,
  useVerifier,
  type Commun,
} from '../communs'
import {
  candidatsPhrase,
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
 */
const HORS_DEFI = 'Touchez un défi du jour pour charger sa phrase.'

export function LaboPhrase({ c, jour }: { c: Commun; jour: string }) {
  const defis = useDefisDuLabo('phrase', jour, candidatsPhrase)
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
  const charger = (id: string | undefined) => {
    if (id) setEtat(depart(id))
  }

  return (
    <div className="labo__banc">
      <div className="labo__scene labo__scene--phrase">
        <ConsigneDuDefi laboId="phrase" defis={defis} c={c} enCours={enCours} horsDefi={HORS_DEFI} />
        {/* La phrase qui se construit. `lang` : un lecteur d'écran lit l'anglais en anglais. */}
        <div className={`labo__phrase${finie ? ' labo__phrase--juste' : ''}`} role="group" aria-label="Votre phrase" lang={point.langue}>
          {finie ? (
            <p className="labo__phrase-finie">{ecrire(etat)}</p>
          ) : etat.poses.length === 0 ? (
            <p className="labo__phrase-vide" lang="fr">Touchez les morceaux dans l’ordre de la phrase.</p>
          ) : (
            etat.poses.map((rang) => (
              <button
                key={rang}
                type="button"
                className="labo__morceau labo__morceau--pose"
                aria-label={`Retirer : ${phrase.morceaux[rang]}`}
                onClick={() => setEtat(retirer(etat, rang))}
              >
                {phrase.morceaux[rang]}
              </button>
            ))
          )}
        </div>
        {finie ? null : (
          <div className="labo__morceaux" role="group" aria-label="Morceaux à poser" lang={point.langue}>
            {aPoser.map((rang) => (
              <button key={rang} type="button" className="labo__morceau" onClick={() => setEtat(poser(etat, rang))}>
                {phrase.morceaux[rang]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="labo__panneau">
        <Lecture
          titre={LANGUES[point.langue]}
          valeur={point.nom}
          detail={finie ? `La règle : ${point.regle}` : undefined}
        />
        {finie ? (
          suivant ? (
            <button type="button" className="btn btn--primary" onClick={() => charger(suivant.cible)}>
              Passer à la phrase suivante
            </button>
          ) : null
        ) : (
          <p className="labo__formule" aria-live="polite">
            {fautes > 0
              ? `${fautes} morceaux ne sont pas à leur place. Touchez-en un pour le reprendre.`
              : etat.poses.length === 0
                ? `${phrase.morceaux.length} morceaux à poser.`
                : `${etat.poses.length} morceau${etat.poses.length > 1 ? 'x' : ''} sur ${phrase.morceaux.length}. Touchez un morceau posé pour le reprendre.`}
          </p>
        )}
        {etat.poses.length > 0 ? (
          <button type="button" className="btn btn--quiet" onClick={() => charger(etat.phrase)}>
            {finie ? 'Refaire cette phrase' : 'Reprendre tous les morceaux'}
          </button>
        ) : null}
        <PanneauDefis laboId="phrase" defis={defis} c={c} onChoisir={(d) => charger(d.cible)} enCours={enCours} horsDefi={HORS_DEFI} />
      </div>
    </div>
  )
}
