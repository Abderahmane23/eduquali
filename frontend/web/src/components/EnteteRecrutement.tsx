import { PageHead, SousOnglets } from './kit'

/**
 * La rubrique « Recrutement » d'une école, et ses trois pages.
 *
 * Mes offres, les candidatures reçues, et l'annuaire des professeurs — vu par
 * quelqu'un qui recrute. Les trois portaient trois titres différents et se
 * rejoignaient par des boutons empilés ; l'annuaire, lui, était la même page
 * que celle d'un élève qui cherche un cours.
 *
 * Un composant à part, et non une fonction de `Recrutement.tsx` : l'annuaire
 * est public, et l'importer depuis l'écran de l'école ferait télécharger tout
 * l'espace école à un visiteur.
 */
export function EnteteRecrutement({ aTraiter }: { aTraiter?: number }) {
  return (
    <>
      <PageHead title="Recrutement" />
      <SousOnglets
        label="Recrutement"
        // Les professeurs d'abord (19/12, demande du propriétaire) : une
        // école vient chercher qui recruter avant de rédiger une offre.
        liens={[
          { to: '/professeurs', mot: 'Professeurs' },
          { to: '/offres', mot: 'Offres' },
          { to: '/candidatures', mot: 'Candidatures', compte: aTraiter },
        ]}
      />
    </>
  )
}
