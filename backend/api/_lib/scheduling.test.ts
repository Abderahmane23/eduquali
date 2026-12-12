import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  HORIZON_JOURS,
  SESSION_MINUTES,
  SLOTS,
  creneauPossible,
  isKnownSlot,
  lireCreneau,
  lireInstant,
  occurrencesFor,
  refusDuCreneau,
  slotById,
  slotMinutes,
} from './scheduling.ts'

/**
 * Les créneaux et la génération des séances.
 *
 * Deux choses sont testées ici, et ce sont les deux qui coûtent cher si elles
 * sont fausses : la grille elle-même — un créneau plus court qu'une séance
 * couperait un cours en plein milieu — et le calcul des dates, qui est
 * l'endroit classique des erreurs de bord.
 */

test('la grille tient la règle des 90 minutes', () => {
  assert.equal(SESSION_MINUTES, 90)
  assert.equal(SLOTS.length, 6)

  for (const slot of SLOTS) {
    assert.equal(
      slotMinutes(slot),
      SESSION_MINUTES,
      `${slot.id} ne dure pas ${SESSION_MINUTES} min`,
    )
  }
})

test('quatorze occurrences par semaine', () => {
  // 2 créneaux × 5 jours de semaine, plus 4 le samedi.
  const total = SLOTS.reduce((somme, slot) => somme + slot.days.length, 0)
  assert.equal(total, 14)
})

test('aucun chevauchement un même jour', () => {
  // Deux créneaux qui se croisent feraient deux cours au même moment dans la
  // même grille — et un professeur inscrit aux deux.
  for (const jour of ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']) {
    const duJour = SLOTS.filter((s) => s.days.includes(jour as never))
      .map((s) => ({
        id: s.id,
        debut: Number(s.start.slice(0, 2)) * 60 + Number(s.start.slice(3)),
        fin: Number(s.end.slice(0, 2)) * 60 + Number(s.end.slice(3)),
      }))
      .sort((a, b) => a.debut - b.debut)

    for (let i = 1; i < duJour.length; i++) {
      assert.ok(
        duJour[i].debut >= duJour[i - 1].fin,
        `${duJour[i - 1].id} et ${duJour[i].id} se chevauchent le ${jour}`,
      )
    }
  }
})

test('un créneau inconnu est refusé', () => {
  assert.equal(isKnownSlot('WD_18'), true)
  assert.equal(isKnownSlot('WD_17'), false)
  assert.equal(isKnownSlot(''), false)
  assert.equal(slotById('SAT_10')?.label, '10 h – 11 h 30')
  assert.equal(slotById('inventé'), undefined)
})

test('les séances tombent le bon jour, à la bonne heure', () => {
  // Jeudi 1er octobre 2026, 8 h UTC : avant tous les créneaux du jour.
  const depart = new Date('2026-10-01T08:00:00Z')
  const occurrences = occurrencesFor(['WD_18'], { from: depart, weeks: 1 })

  // Un créneau de semaine sur sept jours : jeudi, vendredi, lundi, mardi,
  // mercredi. Ni samedi ni dimanche.
  assert.equal(occurrences.length, 5)

  for (const o of occurrences) {
    assert.equal(o.slotId, 'WD_18')
    assert.equal(o.durationMinutes, 90)
    // La Guinée est à UTC+0 toute l'année : 18 h locales sont 18 h UTC.
    assert.equal(o.startsAt.getUTCHours(), 18)
    assert.equal(o.startsAt.getUTCMinutes(), 0)
    // Jamais le week-end pour ce créneau.
    assert.ok(o.startsAt.getUTCDay() >= 1 && o.startsAt.getUTCDay() <= 5)
  }

  // La première est le jeudi même, puisque 8 h précède 18 h.
  assert.equal(occurrences[0].startsAt.toISOString(), '2026-10-01T18:00:00.000Z')
})

test('une séance déjà commencée n’est pas créée', () => {
  // Jeudi 20 h : le créneau de 18 h du jour est passé. Regénérer ne doit pas
  // créer une séance qu'on ne pourrait ni annuler ni tenir.
  const depart = new Date('2026-10-01T20:00:00Z')
  const occurrences = occurrencesFor(['WD_18'], { from: depart, weeks: 1 })

  assert.ok(
    occurrences.every((o) => o.startsAt.getTime() > depart.getTime()),
    'une occurrence est dans le passé',
  )
  // Le jeudi est perdu, le vendredi devient le premier.
  assert.equal(occurrences[0].startsAt.toISOString(), '2026-10-02T18:00:00.000Z')
})

test('les créneaux du samedi ne tombent que le samedi', () => {
  const depart = new Date('2026-10-01T00:00:00Z')
  const occurrences = occurrencesFor(
    ['SAT_10', 'SAT_12', 'SAT_1730', 'SAT_19'],
    { from: depart, weeks: 2 },
  )

  // Quatre créneaux, deux samedis.
  assert.equal(occurrences.length, 8)
  for (const o of occurrences) {
    assert.equal(o.startsAt.getUTCDay(), 6, 'pas un samedi')
  }
})

test('les occurrences sortent triées', () => {
  // La grille se lit dans l'ordre du temps ; trier à l'affichage serait un
  // travail refait à chaque lecture.
  const occurrences = occurrencesFor(['SAT_19', 'WD_18', 'SAT_10'], {
    from: new Date('2026-10-01T00:00:00Z'),
    weeks: 2,
  })
  for (let i = 1; i < occurrences.length; i++) {
    assert.ok(
      occurrences[i].startsAt.getTime() >= occurrences[i - 1].startsAt.getTime(),
      'occurrences non triées',
    )
  }
})

test('quatre semaines d’un cours à deux créneaux', () => {
  // Le cas réel : un professeur choisit mardi et jeudi 18 h, le générateur
  // tourne pour quatre semaines.
  const occurrences = occurrencesFor(['WD_18', 'WD_20'], {
    from: new Date('2026-10-01T00:00:00Z'),
    weeks: 4,
  })
  // 2 créneaux × 5 jours ouvrés × 4 semaines = 40.
  assert.equal(occurrences.length, 40)
})

test('un créneau inconnu ne produit rien, et ne lève pas', () => {
  // Le générateur tourne sans personne pour lire une erreur : il ignore. C'est
  // l'écriture du cours qui doit refuser, avec `isKnownSlot`.
  const occurrences = occurrencesFor(['PAS_UN_CRENEAU'], {
    from: new Date('2026-10-01T00:00:00Z'),
    weeks: 4,
  })
  assert.equal(occurrences.length, 0)
})

// === Un creneau est une paire (jour, plage) — 25/10 ======================
//
// Le modele d'origine donnait une plage pour **plusieurs jours en bloc** :
// `WD_18` signifie « lundi a vendredi, 18 h – 19 h 30 ». Un professeur qui
// cochait `WD_18` s'engageait sur cinq seances par semaine sans que l'ecran
// le dise, et il ne pouvait pas en choisir trois.

test('un identifiant nu garde son sens : tous les jours de la plage', () => {
  /*
   * **La compatibilite, et elle n'est pas un detail** : les cours deja en
   * ligne portent `['WD_18']`. Si cet identifiant cessait de valoir « tous
   * les jours », leurs seances cesseraient de se generer — et ca ne se
   * verrait qu'a la semaine suivante, quand plus aucun eleve ne pourrait
   * s'inscrire.
   */
  assert.deepEqual(lireCreneau('WD_18'), { jour: null, slotId: 'WD_18' })

  const occurrences = occurrencesFor(['WD_18'], {
    from: new Date('2026-10-01T00:00:00Z'),
    weeks: 1,
  })
  /*
   * Cinq, et l arithmetique merite d etre ecrite parce que je l ai eue
   * fausse : `weeks: 1` ne veut pas dire « la semaine civile en cours », il
   * veut dire **sept jours balayes en avant**. Depuis le jeudi 1er octobre
   * 2026, ca donne jeudi, vendredi, lundi, mardi, mercredi — les cinq jours
   * ouvres que `WD_18` sert.
   *
   * C est tout l enjeu du changement : un seul identifiant nu engage le
   * professeur sur cinq seances par semaine, et rien a l ecran ne le disait.
   */
  assert.equal(occurrences.length, 5)
})

test('un identifiant composite ne cree que son jour', () => {
  const occurrences = occurrencesFor(['FRI:WD_18'], {
    from: new Date('2026-10-01T00:00:00Z'),
    weeks: 1,
  })
  assert.equal(occurrences.length, 1)
  // L'identifiant **tel qu'il a ete choisi** : c'est par lui qu'on retrouve
  // la seance, et y mettre `WD_18` nu perdrait le jour.
  assert.equal(occurrences[0].slotId, 'FRI:WD_18')
})

test('quatre creneaux font quatre seances par semaine', () => {
  /*
   * C'est tout l'objet du changement. Avant, quatre creneaux pouvaient faire
   * vingt seances — et « jusqu'a quatre creneaux » n'aurait rien voulu dire.
   */
  const occurrences = occurrencesFor(
    ['MON:WD_18', 'WED:WD_18', 'FRI:WD_20', 'SAT:SAT_10'],
    { from: new Date('2026-10-04T00:00:00Z'), weeks: 1 },
  )
  assert.equal(occurrences.length, 4)
})

test('une plage qui ne sert pas ce jour-la est refusee', () => {
  /*
   * `SUN:WD_18` est syntaxiquement valable et n'existe pas : le jeu partage
   * ne donne `WD_18` que du lundi au vendredi.
   *
   * Sans ce refus, le cours s'ecrirait et **aucune seance ne serait
   * generee** — `occurrencesFor` ignore en silence un jour que la plage ne
   * sert pas. Le professeur verrait « cours publie » et pas une seule
   * seance, ce qui est la forme de panne que ce depot produit le plus.
   */
  assert.equal(creneauPossible('SUN:WD_18'), false)
  assert.equal(
    occurrencesFor(['SUN:WD_18'], {
      from: new Date('2026-10-01T00:00:00Z'),
      weeks: 4,
    }).length,
    0,
  )
})

test('et les combinaisons qui existent sont acceptees', () => {
  for (const bon of ['WD_18', 'MON:WD_18', 'FRI:WD_20', 'SAT:SAT_1730']) {
    assert.equal(creneauPossible(bon), true, bon)
  }
  for (const mauvais of [
    'SUN:WD_18',  // la plage ne sert pas le dimanche
    'MON:SAT_10', // ni le samedi en semaine
    'MON:INVENTE', // ni une plage qui n'existe pas
    'PAS_UN_CRENEAU',
  ]) {
    assert.equal(creneauPossible(mauvais), false, mauvais)
  }
})

test('le dimanche n a aucun creneau, et c est le jeu partage qui le dit', () => {
  /*
   * L'ecran affiche les sept jours — c'est la demande — et le dimanche
   * n'offre rien, parce que `shared/scheduling/slots.json` ne lui donne
   * aucune plage.
   *
   * Ce test est la pour que ce soit un **fait verifie** et non une
   * impression : le jour ou une plage du dimanche est ajoutee au jeu
   * partage, il tombe, et l'ecran n'a rien a changer.
   */
  const duDimanche = SLOTS.filter((s) => s.days.includes('SUN'))
  assert.deepEqual(
    duDimanche,
    [],
    'une plage du dimanche est apparue : l ecran la servira, et ce test doit '
      + 'partir avec la decision',
  )
})

/*
 * --- La date et l'heure écrites (28/10) ---------------------------------
 *
 * `'2026-11-03T18:30'` : une séance, ce jour-là, à cette heure.
 *
 * Toutes les épreuves qui suivent passent une horloge en paramètre. Sans
 * cela, la moitié d'entre elles seraient vraies aujourd'hui et fausses dans
 * six mois — et une épreuve qui tombe pour cause de calendrier finit par
 * être désactivée plutôt que lue.
 */

/** Un mardi, 12 h, pour juger. */
const MAINTENANT = new Date('2026-11-03T12:00:00.000Z')

test('une date ecrite est lue comme une heure de Conakry, donc en UTC', () => {
  const instant = lireInstant('2026-11-03T18:30')
  assert.ok(instant)
  assert.equal(instant.toISOString(), '2026-11-03T18:30:00.000Z')
})

test('LA LECTURE NE DEPEND PAS DU FUSEAU DE LA MACHINE', () => {
  /*
   * **L'épreuve qui compte, et elle a failli ne rien vérifier.**
   *
   * `new Date('2026-11-03T18:30')` — une forme sans fuseau écrit — est lue
   * dans le fuseau **de la machine**. Le navigateur du professeur et le
   * Worker n'ont aucune raison d'être dans le même, et un professeur en
   * voyage encore moins : le cours ne commencerait pas à l'heure annoncée.
   *
   * La première version de ce test comparait le résultat à
   * `Date.UTC(2026, 10, 3, 18, 30)`. Elle était **verte avec la mauvaise
   * implémentation** : cette machine et le Worker tournent en UTC, donc
   * `new Date(chaîne)` y rend exactement la même valeur. Le test regardait
   * le fuseau de la machine, pas le code.
   *
   * On déplace donc l'horloge. `process.env.TZ` réinitialise le cache de
   * fuseau de Node, et une lecture naïve rend alors 23 h 30 UTC — cinq
   * heures d'écart, soit tout le cours.
   */
  const avant = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'

    // Le temoin : la mauvaise implementation, sous ce fuseau-la.
    assert.equal(
      new Date('2026-11-03T18:30').toISOString(),
      '2026-11-03T23:30:00.000Z',
      'le fuseau n a pas pris : cette epreuve ne verifie plus rien',
    )

    const ecrit = lireInstant('2026-11-03T18:30')
    assert.ok(ecrit)
    assert.equal(ecrit.toISOString(), '2026-11-03T18:30:00.000Z')
  } finally {
    // Remis en place quoi qu'il arrive : un fuseau qui fuit ferait tomber
    // les epreuves suivantes pour une raison introuvable.
    if (avant === undefined) delete process.env.TZ
    else process.env.TZ = avant
  }
})

test('une date qui ne se reporte pas : le 31 fevrier est refuse', () => {
  /*
   * `2026-02-31T18:30` s'écrit sans faute de forme. `Date.UTC(2026, 1, 31)`
   * **reporte** au 3 mars sans rien dire, et le professeur aurait vu sa
   * séance posée un jour qu'il n'a pas choisi.
   */
  assert.equal(lireInstant('2026-02-31T18:30'), null)
  assert.equal(lireInstant('2026-13-01T18:30'), null)
  assert.equal(lireInstant('2026-11-03T25:00'), null)
  assert.equal(lireInstant('2026-11-03T18:70'), null)
})

test('les autres formes ne sont pas des dates', () => {
  for (const autre of ['WD_18', 'MON:WD_18', '2026-11-03', '18:30', '']) {
    assert.equal(lireInstant(autre), null, autre)
  }
})

test('UNE DATE ECRITE N EST PAS CONFONDUE AVEC UNE PLAGE', () => {
  /*
   * `lireCreneau` coupe au **premier** deux-points. `'2026-11-03T18:30'` lui
   * donne donc `{ jour: null, slotId: '30' }` — et le jour où une plage
   * s'appellerait `30`, une date libre serait acceptée comme cette plage et
   * générerait cinq séances par semaine au lieu d'une.
   *
   * C'est pour cela que `creneauPossible` lit la forme libre **avant**
   * d'appeler `lireCreneau`. Ce test fixe cet ordre.
   */
  assert.deepEqual(lireCreneau('2026-11-03T18:30'), {
    jour: null,
    slotId: '30',
  })
  assert.equal(
    SLOTS.some((s) => s.id === '30'),
    false,
    'une plage nommee « 30 » rendrait ce desordre visible : il faudrait '
      + 'alors que `creneauPossible` continue de lire la date d abord',
  )
})

test('une date a venir est acceptee', () => {
  assert.equal(creneauPossible('2026-11-03T18:30', MAINTENANT), true)
  assert.equal(refusDuCreneau('2026-11-03T18:30', MAINTENANT), null)
})

test('UNE DATE PASSEE EST REFUSEE, ET PAS SEULEMENT IGNOREE', () => {
  /*
   * **Le refus qui évite une panne silencieuse.** `occurrencesFor` écarte le
   * passé sans rien dire — à raison, c'est un générateur que personne ne
   * lit. Mais si l'écriture du cours l'acceptait, un professeur qui se
   * trompe d'une journée verrait « cours publié » et **pas une seule
   * séance**, sans aucun message, nulle part.
   */
  assert.equal(creneauPossible('2026-11-03T08:00', MAINTENANT), false)
  assert.match(
    refusDuCreneau('2026-11-03T08:00', MAINTENANT) ?? '',
    /2026-11-03.*passée/,
  )

  // Et le bord exact : l'heure qui vient de sonner n'est plus a venir.
  assert.equal(creneauPossible('2026-11-03T12:00', MAINTENANT), false)
  assert.equal(creneauPossible('2026-11-03T12:01', MAINTENANT), true)
})

test('une date trop loin est refusee, avec sa borne dans le message', () => {
  const horizon = new Date(
    MAINTENANT.getTime() + (HORIZON_JOURS + 2) * 24 * 60 * 60 * 1000,
  )
  const brut = `${horizon.toISOString().slice(0, 10)}T18:30`

  assert.equal(creneauPossible(brut, MAINTENANT), false)
  assert.match(refusDuCreneau(brut, MAINTENANT) ?? '', /trop loin/)
})

test('un refus nomme toujours sa raison', () => {
  // Trois refus, trois messages differents. Un seul message pour les trois
  // enverrait chercher une faute de frappe la ou il y a une date passee.
  const raisons = [
    refusDuCreneau('2026-11-03T08:00', MAINTENANT),
    refusDuCreneau('2026-02-31T18:30', MAINTENANT),
    refusDuCreneau('PAS_UN_CRENEAU', MAINTENANT),
  ]
  assert.equal(new Set(raisons).size, 3, raisons.join(' | '))
  assert.match(raisons[1] ?? '', /n'existe pas/)
})

test('une date ecrite rend UNE seance, de la duree d une seance', () => {
  const occurrences = occurrencesFor(['2026-11-03T18:30'], {
    from: MAINTENANT,
    weeks: 4,
  })

  assert.equal(occurrences.length, 1)
  assert.equal(occurrences[0].slotId, '2026-11-03T18:30')
  assert.equal(occurrences[0].startsAt.toISOString(), '2026-11-03T18:30:00.000Z')
  assert.equal(occurrences[0].durationMinutes, SESSION_MINUTES)
})

test('une date hors de la fenetre de quatre semaines est quand meme generee', () => {
  /*
   * `weeks` borne une **récurrence** : un mois d'agenda, regarni par le cron.
   * Une date précise est un engagement unique. La soumettre à la fenêtre la
   * ferait apparaître trois semaines avant la séance — et personne ne peut
   * réserver ce qui n'existe pas encore.
   */
  const occurrences = occurrencesFor(['2026-12-24T16:00'], {
    from: MAINTENANT,
    weeks: 4,
  })
  assert.equal(occurrences.length, 1)
  assert.equal(occurrences[0].startsAt.toISOString(), '2026-12-24T16:00:00.000Z')
})

test('une date passee ne genere rien, et ne fait pas tomber le generateur', () => {
  assert.deepEqual(
    occurrencesFor(['2026-10-01T18:30'], { from: MAINTENANT }),
    [],
  )
})

test('les trois formes cohabitent dans un meme cours', () => {
  /*
   * C'est la raison d'avoir gardé la colonne telle quelle : un cours publié
   * avant le 25/10 porte `['WD_18']`, un cours du 26/10 porte `['MON:WD_18']`,
   * et un cours d'aujourd'hui peut porter une date. Les trois doivent se
   * générer ensemble, sans migration.
   */
  const occurrences = occurrencesFor(
    ['WD_18', 'MON:WD_20', '2026-11-05T16:00'],
    { from: MAINTENANT, weeks: 1 },
  )

  const libre = occurrences.filter((o) => o.slotId === '2026-11-05T16:00')
  assert.equal(libre.length, 1)

  // La plage nue sert ses jours de semaine, la composee un seul : les deux
  // formes gardent leur sens a cote de la troisieme.
  //
  // Cinq et non quatre, et le compte merite d etre ecrit : la fenetre balaie
  // sept jours a partir d un **mardi**, donc mardi, mercredi, jeudi, vendredi
  // — puis le lundi suivant. « Une semaine » n est pas « une semaine civile »,
  // et c est exactement le genre de bord sur lequel ce calcul se trompe.
  assert.equal(occurrences.filter((o) => o.slotId === 'WD_18').length, 5)
  assert.equal(occurrences.filter((o) => o.slotId === 'MON:WD_20').length, 1)

  // Et le tri reste global, toutes formes confondues : l'agenda se lit dans
  // l'ordre du temps.
  for (let i = 1; i < occurrences.length; i++) {
    assert.ok(
      occurrences[i - 1].startsAt.getTime() <= occurrences[i].startsAt.getTime(),
      'les occurrences ne sont plus triees',
    )
  }
})
