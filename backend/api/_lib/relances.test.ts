import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import type { Serie } from './progression.ts'
import {
  heureDesRelances,
  heureDuRapport,
  notificationDuRapport,
  relanceDuJour,
  type EleveARelancer,
} from './relances.ts'

const SANS_SERIE: Serie = { semaines: 0, actifCetteSemaine: false, enDanger: false, gels: [] }

function eleve(partiel: Partial<EleveARelancer>): EleveARelancer {
  return {
    userId: 'u1',
    creeLe: new Date('2026-11-01T10:00:00Z'),
    derniereActivite: null,
    serie: SANS_SERIE,
    examenEnAttente: null,
    ...partiel,
  }
}

// Samedi 19 et dimanche 20 décembre 2026, 9 h.
const SAMEDI = new Date('2026-12-19T09:05:00Z')
const DIMANCHE = new Date('2026-12-20T09:05:00Z')
const MARDI = new Date('2026-12-15T09:05:00Z')

describe('les relances automatiques (20/12)', () => {
  it('LES RELANCES PARTENT À 9 H, LE RAPPORT LE DIMANCHE À 18 H', () => {
    assert.equal(heureDesRelances(MARDI), true)
    assert.equal(heureDesRelances(new Date('2026-12-15T10:00:00Z')), false)
    assert.equal(heureDuRapport(new Date('2026-12-20T18:10:00Z')), true)
    assert.equal(heureDuRapport(new Date('2026-12-19T18:10:00Z')), false)
  })

  it('LE LENDEMAIN DE L’INSCRIPTION, SANS ACTIVITÉ : LE PREMIER QUIZ', () => {
    const r = relanceDuJour(eleve({ creeLe: new Date('2026-12-14T09:00:00Z') }), MARDI)
    assert.equal(r?.id, 'relance:premier-quiz:u1')
    assert.equal(r?.route, '/quiz')
  })

  it('LE SAMEDI, UNE SÉRIE EN DANGER', () => {
    const r = relanceDuJour(
      eleve({
        derniereActivite: new Date('2026-12-10T09:00:00Z'),
        serie: { semaines: 3, actifCetteSemaine: false, enDanger: true, gels: [] },
      }),
      SAMEDI,
    )
    assert.equal(r?.id, 'relance:serie:u1:2026-12-14')
    assert.match(r!.title, /3 semaines/)
  })

  it('LE DIMANCHE, L’EXAMEN BLANC QUI ATTEND', () => {
    const r = relanceDuJour(
      eleve({ derniereActivite: new Date('2026-12-18T09:00:00Z'), examenEnAttente: 'BAC' }),
      DIMANCHE,
    )
    assert.equal(r?.route, '/examens')
    assert.match(r!.title, /BAC/)
  })

  it('APRÈS 7 JOURS SANS RIEN, UNE FOIS PAR SEMAINE, UN MOIS AU PLUS', () => {
    const r = relanceDuJour(eleve({ derniereActivite: new Date('2026-12-05T09:00:00Z') }), MARDI)
    assert.equal(r?.id, 'relance:inactif:u1:2026-12-14')
    assert.equal(
      relanceDuJour(eleve({ derniereActivite: new Date('2026-10-01T09:00:00Z') }), MARDI),
      null,
    )
  })

  it('un élève actif cette semaine ne reçoit rien', () => {
    assert.equal(
      relanceDuJour(eleve({ derniereActivite: new Date('2026-12-14T09:00:00Z') }), MARDI),
      null,
    )
  })

  it('le rapport du dimanche : un identifiant par élève et par semaine', () => {
    const n = notificationDuRapport('u1', new Date('2026-12-20T18:00:00Z'))
    assert.equal(n.id, 'rapport:u1:2026-12-14')
    assert.equal(n.route, '/rapport')
  })
})

const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
const worker = readFileSync(new URL('../../worker.ts', import.meta.url), 'utf-8')
const bloc = (debut: string) => {
  const i = route.indexOf(debut)
  assert.ok(i > -1, `${debut} a disparu`)
  return route.slice(i, route.indexOf('\napp.', i + debut.length))
}

describe('les routes de la série du 20/12', () => {
  it('LES RELANCES : LE CRON SEUL, TOUS LES QUARTS D’HEURE, SANS DOUBLON', () => {
    const b = bloc("app.post('/relances'")
    assert.match(b, /X-Service-Key/)
    assert.match(b, /ignoreDuplicates: true/)
    assert.match(worker, /'\/api\/v1\/relances'/)
  })

  it('AVANT D’INSCRIRE : PUBLIÉ, ÉPREUVE DANS SA SEMAINE, CHRONOMÈTRE DU SERVEUR', () => {
    const b = bloc("app.post('/quiz/etapes/:id/corriger'")
    assert.ok(b.indexOf("rpc('controle_de_l_etape'") < b.indexOf("rpc('repondre_etape'"))
    assert.match(b, /status !== 'PUBLISHED'/)
    assert.match(b, /dansLaSemaine\(/)
    assert.match(b, /dansLeTemps\(/)
  })

  it('UN QUIZ NON PUBLIÉ OU UNE ÉPREUVE HORS DE SA SEMAINE NE S’OUVRE PAS', () => {
    const b = bloc("app.get('/quiz/:id'")
    assert.ok(b.indexOf('verrouDuQuiz(') < b.indexOf("rpc('quiz_a_passer'"))
  })

  it('UNE ÉPREUVE : HORS CATALOGUE, UN QUIZ NEUF, JAMAIS DEUX FOIS', () => {
    // La liste vit dans `quizDuCatalogue` depuis le 29/12 (la pastille compte avec elle).
    assert.match(bloc('async function quizDuCatalogue'), /olympiades_epreuves/)
    const b = bloc("app.post('/olympiades/epreuves'")
    assert.match(b, /déjà été passé/)
    assert.match(b, /visibility: 'PRIVATE'/)
  })

  it('LA RELECTURE DU CONTENU : L’ÉQUIPE SEULE', () => {
    assert.match(bloc("app.get('/admin/contenus'"), /operateurOf\(userId\)/)
    assert.match(bloc("app.post('/admin/contenus/:id/publier'"), /operateurOf\(userId\)/)
  })

  it('LE RAPPORT DU PARENT : UN JETON, ET LE PRÉNOM SEUL', () => {
    const b = bloc("app.get('/rapport/:jeton'")
    assert.match(b, /jetonValide\(jeton\)/)
    const lecture = route.slice(route.indexOf('async function rapportDe'), route.indexOf('async function jetonDuParent'))
    assert.match(lecture, /select\('first_name'\)/)
    assert.doesNotMatch(lecture, /last_name|phone/)
  })

  it('LES OLYMPIADES : PUBLIQUES, SANS NOM D’ÉLÈVE', () => {
    const b = bloc("app.get('/olympiades'")
    assert.doesNotMatch(b, /first_name|last_name/)
  })
})
