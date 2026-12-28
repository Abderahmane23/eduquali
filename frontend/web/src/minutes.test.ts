import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { dureeEnMots } from './lib/format'

const lire = (chemin: string) => readFileSync(new URL(`./${chemin}`, import.meta.url), 'utf-8')

/**
 * Le suivi des minutes (27/12) : « obligatoire, chez le professeur avec le
 * cours concerné, et dans le tableau de bord de l'école ».
 */
describe('la durée en mots', () => {
  it('EN MINUTES SOUS UNE HEURE, EN HEURES ET MINUTES AU-DELÀ', () => {
    expect(dureeEnMots(0)).toBe('0 min')
    expect(dureeEnMots(45)).toBe('45 min')
    expect(dureeEnMots(60)).toBe('1 h')
    expect(dureeEnMots(725)).toBe('12 h 05')
    expect(dureeEnMots(1240)).toBe('20 h 40')
  })
})

describe('les minutes chez le professeur', () => {
  const tableau = lire('screens/Dashboard.tsx')

  it('LE TEMPS SUIVI EST LE PREMIER CHIFFRE, ET CHAQUE COURS A SA LIGNE', () => {
    expect(tableau).toContain('const minutes = useAsync(() => prof.minutes(30), [])')
    expect(tableau.indexOf('libelle="Temps suivi"')).toBeLessThan(tableau.indexOf('libelle="Élèves"'))
    expect(tableau).toContain('<MinutesParCours lecture={minutes} />')
    expect(tableau).toContain('{dureeEnMots(c.suivies)} suivies sur {dureeEnMots(c.dues)}')
  })

  it('LA CARTE BLEUE EST PARTIE : UN EN-TÊTE FIN, PUIS L’URGENT', () => {
    expect(tableau).not.toContain('<PageHead marque')
    expect(tableau.indexOf('<header className="tdb-tete">')).toBeLessThan(tableau.indexOf('<Kpis libelle="Vos chiffres">'))
  })

  it('CHAQUE SÉANCE PASSÉE DIT SON TEMPS SUIVI ET SES PRÉSENTS', () => {
    const seances = lire('screens/MesSeancesProf.tsx')
    expect(seances).toContain('const minutes = useAsync(() => prof.minutes(90), [])')
    expect(seances).toContain('minutes={minutes.data?.parSeance[s.id]}')
    expect(seances).toContain('<strong>{dureeEnMots(minutes.suivies)}</strong> suivies sur {dureeEnMots(minutes.dues)}')
  })
})

describe('les minutes à l’école', () => {
  const ecole = lire('screens/Ecole.tsx')

  it('LES HEURES SUIVIES ET L’ÉTAT DES CLASSES, TOUT DE SUITE', () => {
    expect(ecole.indexOf('libelle="Heures suivies"')).toBeLessThan(ecole.indexOf('<EtatDesClasses tableau={tableau} />'))
    expect(ecole.indexOf('<EtatDesClasses tableau={tableau} />')).toBeLessThan(ecole.indexOf('<DocumentsDeLEcole />'))
    expect(ecole).toContain('<HeuresParCours tableau={tableau} />')
    // Une classe mène à ses élèves.
    expect(ecole).toContain('<Link className="tdb-ligne" to={`/classes/${classe.id}`}>')
  })

  it('L’ÉTAT D’UNE CLASSE SE DIT EN UN MOT', async () => {
    const { etatDeLaClasse } = await import('./screens/Ecole')
    expect(etatDeLaClasse(0, 0).mot).toBe('Aucune séance')
    expect(etatDeLaClasse(10, 0.8).mot).toBe('Bonne présence')
    expect(etatDeLaClasse(10, 0.6).mot).toBe('À surveiller')
    expect(etatDeLaClasse(10, 0.3).mot).toBe('Présence faible')
  })

  it('CHAQUE ÉLÈVE MÈNE À SA FICHE : COURS, HEURES ET MINUTES, QUIZ, INFORMATIONS', () => {
    // 27/12, soir : un élève est une carte, dans la classe qu'on a ouverte.
    expect(ecole).toContain('<Link className="carte-eleve-presence" to={`/presence/eleves/${eleve.id}`}>')
    expect(lire('screens/ClasseEcole.tsx')).toContain('to={`/presence/eleves/${e.id}`}')
    expect(lire('App.tsx')).toContain('path="/presence/eleves/:id"')
    const fiche = lire('screens/FicheEleve.tsx')
    for (const titre of ['Cours suivis', 'Dernières séances', 'Quiz terminés', 'Informations']) expect(fiche).toContain(`>${titre}</h2>`)
    expect(lire('api/server.ts')).toContain('eleve: (id: string) => appel<FicheEleveEcole>(`/institution/eleves/${encodeURIComponent(id)}`)')
  })

  it('CHAQUE SÉANCE DIT SON TEMPS SUIVI, À LA PRÉSENCE', () => {
    expect(ecole).toContain('`${dureeEnMots(seance.minutesSuivies)} suivies sur ${dureeEnMots(seance.minutesDues ?? 0)}`')
  })
})
