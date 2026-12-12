import { describe, expect, it } from 'vitest'

import {
  instantDe,
  instantVers,
  jourISO,
  jourLimite,
  labelInstant,
} from './slots'

/**
 * La date et l'heure qu'un professeur écrit.
 *
 * --- Ce que ce fichier garde, et ce qu'il ne garde pas -------------------
 *
 * Il ne vérifie **aucune règle de validité** : ni le passé, ni l'horizon de
 * six mois, ni le 31 février. C'est volontaire et c'est le point important —
 * ces trois refus vivent dans `backend/api/_lib/scheduling.ts`, et les
 * réécrire ici donnerait deux jugements à maintenir. Le jour où ils
 * divergeraient, le formulaire dirait oui et le serveur non.
 *
 * Ce qu'il garde, c'est la **composition** et la **lecture** : une chaîne que
 * le serveur reconnaît, et un instant qui ne dépend pas de la machine.
 */

/** Les libellés de jours, comme `slots.json` les donne. */
const JOURS = {
  MON: 'Lundi',
  TUE: 'Mardi',
  WED: 'Mercredi',
  THU: 'Jeudi',
  FRI: 'Vendredi',
  SAT: 'Samedi',
  SUN: 'Dimanche',
}

describe('la date écrite par le professeur', () => {
  it('se compose dans la forme que le serveur reconnaît', () => {
    /*
     * `scheduling.ts` lit `/^(\d{4})-(\d{2})-(\d{2})T(\d{1,2}):(\d{2})$/`.
     * Un séparateur différent — une espace, un tiret — passerait les contrôles
     * de ce fichier et serait refusé par le serveur avec « Créneau inconnu ».
     */
    expect(instantDe('2026-11-03', '18:30')).toBe('2026-11-03T18:30')
    expect(instantDe('2026-11-03', '18:30')).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{1,2}:\d{2}$/,
    )
  })

  it('L’INSTANT NE DÉPEND PAS DU FUSEAU DU NAVIGATEUR', () => {
    /*
     * **L'épreuve qui compte, et elle a d'abord été écrite fausse.**
     *
     * `new Date('2026-11-03T18:30')` — sans fuseau écrit — est lu dans le
     * fuseau de la machine. Le navigateur du professeur n'a aucune raison
     * d'être dans celui du serveur, et un professeur en voyage encore moins :
     * son cours de 18 h 30 serait annoncé à une autre heure que celle qu'il a
     * tapée, sans qu'aucune erreur n'apparaisse.
     *
     * La Guinée est à UTC+0 toute l'année, donc « 18 h 30 à Conakry » est
     * « 18 h 30 UTC », et `instantVers` ajoute le `Z` qui le dit.
     *
     * --- Pourquoi cette épreuve déplace l'horloge elle-même ---------------
     *
     * La première version comparait simplement le résultat à
     * `'2026-11-03T18:30:00.000Z'`. Elle était **verte avec la mauvaise
     * implémentation** : cette machine tourne en UTC, donc `new Date(chaîne)`
     * y rend exactement la même valeur. Vérifié en cassant `instantVers` —
     * les huit épreuves passaient quand même.
     *
     * Et la régler de l'extérieur (`TZ=America/New_York npx vitest`) ne
     * marche pas ici : le préfixe n'atteint pas le processus, `process.env.TZ`
     * y vaut `undefined`. L'épreuve pose donc le fuseau elle-même, et vérifie
     * d'abord qu'il a bien pris — sans ce témoin, elle redeviendrait verte en
     * ne regardant rien.
     */
    const avant = process.env.TZ
    try {
      process.env.TZ = 'America/New_York'

      expect(
        new Date('2026-11-03T18:30').toISOString(),
        'le fuseau n’a pas pris : cette épreuve ne vérifie plus rien',
      ).toBe('2026-11-03T23:30:00.000Z')

      const instant = instantVers('2026-11-03T18:30')
      expect(instant).not.toBeNull()
      expect(instant?.toISOString()).toBe('2026-11-03T18:30:00.000Z')
    } finally {
      // Remis quoi qu'il arrive : un fuseau qui fuit ferait tomber les
      // épreuves suivantes pour une raison introuvable.
      if (avant === undefined) delete process.env.TZ
      else process.env.TZ = avant
    }
  })

  it('et une chaîne sans T n’est pas un instant', () => {
    // `WD_18` et `MON:WD_18` sont les deux autres formes qu'un cours peut
    // porter. Les lire comme des dates afficherait « Invalid Date » dans la
    // liste des séances, à la place du libellé de la plage.
    for (const autre of ['WD_18', 'MON:WD_18', '', '2026-11-03']) {
      expect(instantVers(autre), autre).toBeNull()
    }
  })

  it('se lit « mardi 3 novembre, 18 h 30 »', () => {
    /*
     * Le format français, et pas celui du navigateur : `toLocaleString` rend
     * « 18:30 » sur une machine en anglais, ce que ce dépôt a déjà corrigé
     * une fois ailleurs.
     */
    expect(labelInstant('2026-11-03T18:30', JOURS)).toBe(
      'mardi 3 novembre, 18 h 30',
    )
  })

  it('et un créneau qu’elle ne sait pas lire s’affiche tel quel', () => {
    // Plutôt que « Invalid Date » : un cours publié avant le 28/10 porte
    // `WD_18`, et cette liste ne doit pas devenir illisible pour autant.
    expect(labelInstant('WD_18', JOURS)).toBe('WD_18')
  })
})

describe('les bornes du champ de date', () => {
  it('le plancher est aujourd’hui, en date ISO', () => {
    const aujourdhui = jourISO(new Date('2026-11-03T18:30:00.000Z'))
    expect(aujourdhui).toBe('2026-11-03')
  })

  it('le plafond suit `horizonDays`, la valeur que le serveur lit', () => {
    /*
     * Les deux bornes servent le même but : le sélecteur du navigateur grise
     * ce que le serveur refuserait. Une valeur écrite en dur ici finirait par
     * différer de `HORIZON_JOURS`, et le professeur découvrirait le refus
     * après avoir rempli tout le formulaire.
     */
    const depuis = new Date('2026-11-03T18:30:00.000Z')
    expect(jourLimite(180, depuis)).toBe('2027-05-02')
    expect(jourLimite(1, depuis)).toBe('2026-11-04')
  })

  it('et la grille partagée porte bien `horizonDays`', async () => {
    /*
     * Lu dans le fichier que `shared/onboarding/sync.mjs` recopie. Sans cette
     * clé, `jourLimite(undefined)` rendrait « Invalid Date », le champ
     * perdrait son `max`, et le refus reviendrait au serveur — exactement ce
     * que ces bornes existent pour éviter.
     */
    const grille = JSON.parse(
      await import('node:fs').then((fs) =>
        fs.readFileSync('public/data/scheduling/slots.json', 'utf-8'),
      ),
    ) as { horizonDays?: unknown; sessionMinutes?: unknown }

    expect(typeof grille.horizonDays).toBe('number')
    expect(grille.horizonDays).toBeGreaterThan(6)
  })
})
