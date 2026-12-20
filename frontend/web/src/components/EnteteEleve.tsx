import { PageHead, SousOnglets } from './kit'

type Chiffres = Parameters<typeof PageHead>[0]['stats']

/**
 * Les rubriques fusionnées de l'élève (19/12).
 *
 * Demande du propriétaire : « Mes séances » et « Direct » ne font plus qu'un
 * onglet, « Quiz » et « Concours » aussi. Chaque page garde son adresse et
 * porte ces sous-onglets en tête, comme « Mes cours » chez le professeur.
 */
export function EnteteDirectEleve({ stats }: { stats?: Chiffres }) {
  return (
    <>
      <PageHead title="Direct" stats={stats} />
      <SousOnglets
        label="Direct"
        liens={[
          { to: '/direct', mot: 'Cours en direct' },
          { to: '/seances', mot: 'Mes séances' },
        ]}
      />
    </>
  )
}

export function EnteteQuizEleve({ stats }: { stats?: Chiffres }) {
  return (
    <>
      <PageHead title="Quiz" stats={stats} />
      <SousOnglets
        label="Quiz"
        liens={[
          { to: '/quiz', mot: 'Quiz' },
          { to: '/concours', mot: 'Concours' },
          { to: '/examens', mot: 'Examens' },
          { to: '/olympiades/equipe', mot: 'Olympiades' },
        ]}
      />
    </>
  )
}
