import { useQuizAFaire } from '../lib/quizAFaire'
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
  // Les quiz pas encore passés, sur le sous-onglet « Quiz » (20/12).
  const aFaire = useQuizAFaire()
  return (
    <>
      <PageHead title="Examens blancs" stats={stats} />
      {/*
        Les examens blancs d'abord, puis les quiz (20/12). Les concours sont
        partis, et les Olympiades se proposent en fenêtre à l'approche de la
        saison : l'entraînement se concentre sur le BEPC et le BAC.
      */}
      <SousOnglets
        label="Examens blancs"
        liens={[
          // Les fiches tirées d'un cours y entrent le 21/12 (carte mentale,
          // fiches, QCM, résumé) ; le Labo garde son onglet dans la barre.
          { to: '/examens', mot: 'Examens blancs' },
          { to: '/quiz', mot: 'Quiz', compte: aFaire },
          { to: '/fiches', mot: 'Mes fiches' },
        ]}
      />
    </>
  )
}
