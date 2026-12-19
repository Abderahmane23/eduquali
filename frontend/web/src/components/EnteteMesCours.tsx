import { PageHead, SousOnglets } from './kit'

type Chiffres = Parameters<typeof PageHead>[0]['stats']

/**
 * La rubrique « Mes cours » du professeur, et ses trois pages (19/12).
 *
 * Demande du propriétaire : « Direct » et « À domicile » étaient deux onglets
 * du menu ; ils n'en font plus qu'un. Les cours vidéo y entrent aussi : ce
 * sont les trois façons dont un professeur donne cours, et chacune garde sa
 * page et son adresse.
 *
 * Un composant à part, sur le modèle d'`EnteteRecrutement` : chaque page le
 * pose en tête, avec ses propres chiffres.
 */
export function EnteteMesCours({ stats }: { stats?: Chiffres }) {
  return (
    <>
      <PageHead title="Mes cours" stats={stats} />
      <SousOnglets
        label="Mes cours"
        liens={[
          { to: '/direct/mes-seances', mot: 'En direct' },
          { to: '/domicile', mot: 'À domicile' },
          { to: '/cours/mes-cours', mot: 'Vidéos' },
        ]}
      />
    </>
  )
}
