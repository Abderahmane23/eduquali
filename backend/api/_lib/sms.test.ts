import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { configSms, envoyerSms, invitationDEleve, numeroInternational, numeroNimba } from './sms.ts'

const CONFIG = { NIMBA_SERVICE_ID: 'id-du-service', NIMBA_SECRET_TOKEN: 'jeton', NIMBA_SENDER_NAME: 'EduQuali' }

describe('le SMS par Nimba : posé le 20/12, branché le 25/12', () => {
  it('ÉTEINT TANT QU’UNE DES TROIS VALEURS MANQUE', () => {
    assert.equal(configSms({}), null)
    assert.equal(configSms({ NIMBA_SERVICE_ID: 'a', NIMBA_SECRET_TOKEN: 'b' }), null)
    assert.ok(configSms({ NIMBA_SERVICE_ID: 'a', NIMBA_SECRET_TOKEN: 'b', NIMBA_SENDER_NAME: 'EduQuali' }))
  })

  it('le numéro part au format international', () => {
    assert.equal(numeroInternational('620 00 00 00'), '+224620000000')
    assert.equal(numeroInternational('+224620000000'), '+224620000000')
    assert.equal(numeroInternational('12'), null)
  })

  it('RIEN NE PART SANS LES TROIS VALEURS, NI VERS UN NUMÉRO FAUX', async () => {
    let appels = 0
    const espion = (async () => {
      appels += 1
      return new Response('{}')
    }) as typeof fetch
    assert.deepEqual(await envoyerSms({}, '620000000', 'x', espion), { envoye: false, raison: 'non-configure' })
    assert.deepEqual(await envoyerSms(CONFIG, '12', 'x', espion), { envoye: false, raison: 'numero-invalide' })
    assert.equal(appels, 0)
  })

  it('L’APPEL DU SDK OFFICIEL : POST, BASIC « ID:SECRET », NEUF CHIFFRES', async () => {
    let vu: { url: string; init: RequestInit } | null = null
    const espion = (async (url: string | URL | Request, init?: RequestInit) => {
      vu = { url: String(url), init: init ?? {} }
      return new Response('{"messageid":"1"}', { status: 201 })
    }) as typeof fetch
    assert.deepEqual(await envoyerSms(CONFIG, '+224 620 12 34 56', 'Bonjour', espion), { envoye: true })
    assert.ok(vu)
    const { url, init } = vu as { url: string; init: RequestInit }
    assert.equal(url, 'https://api.nimbasms.com/v1/messages')
    assert.equal(init.method, 'POST')
    assert.equal((init.headers as Record<string, string>).Authorization, `Basic ${btoa('id-du-service:jeton')}`)
    assert.deepEqual(JSON.parse(String(init.body)), { sender_name: 'EduQuali', to: ['620123456'], message: 'Bonjour' })
    assert.equal(numeroNimba('620 12 34 56'), '620123456')
  })

  it('UN REFUS OU UNE PANNE NE LÈVE PAS : L’ÉLÈVE EST AJOUTÉ QUAND MÊME', async () => {
    const refus = (async () => new Response('{"detail":"sender"}', { status: 400 })) as typeof fetch
    const panne = (async () => {
      throw new TypeError('fetch failed')
    }) as typeof fetch
    assert.deepEqual(await envoyerSms(CONFIG, '620000000', 'x', refus), { envoye: false, raison: 'refuse' })
    assert.deepEqual(await envoyerSms(CONFIG, '620000000', 'x', panne), { envoye: false, raison: 'injoignable' })
  })

  it('L’INVITATION TIENT EN UN SMS, EN CARACTÈRES DE BASE', () => {
    const texte = invitationDEleve({ prenom: 'Mamadou', ecole: 'Collège Sainte Marie’s', lien: 'https://eduquali.com/inscription/eleve' })
    assert.ok(texte.length <= 160, texte)
    assert.ok(texte.includes('https://eduquali.com/inscription/eleve'))
    // L'apostrophe courbe ferait passer le SMS en Unicode (70 caractères).
    assert.ok(!/[’‘«»êô]/.test(texte), texte)
  })

  it('LA ROUTE D’AJOUT D’ÉLÈVES ENVOIE L’INVITATION AUX SEULS NOUVEAUX SANS COMPTE', () => {
    const routes = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
    const fonction = routes.slice(routes.indexOf('async function inviterLesNouveaux'), routes.indexOf("app.post('/institution/classes/:id/eleves'"))
    assert.ok(fonction.includes(".eq('status', 'INVITED')"))
    assert.ok(fonction.includes(".is('student_user_id', null)"))
    assert.ok(fonction.includes(".gte('created_at', depuis)"))
    assert.ok(routes.includes("const sms = await inviterLesNouveaux(c.req.param('id'), depuis)"))
  })

  it('les trois variables sont décrites dans .env.example, commentées', () => {
    const exemple = readFileSync(new URL('../../.env.example', import.meta.url), 'utf-8')
    for (const nom of ['NIMBA_SERVICE_ID', 'NIMBA_SECRET_TOKEN', 'NIMBA_SENDER_NAME']) {
      assert.match(exemple, new RegExp(`^# ${nom}=$`, 'm'))
    }
  })
})
