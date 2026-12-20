import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { configSms, envoyerSms, numeroInternational } from './sms.ts'

describe('le SMS par Nimba : posé, pas encore branché (20/12)', () => {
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

  it('AUCUN SMS NE PART AUJOURD’HUI, ET L’APPELANT LE SAIT', async () => {
    assert.deepEqual(await envoyerSms({}, '620000000', 'x'), { envoye: false, raison: 'non-configure' })
    assert.deepEqual(
      await envoyerSms(
        { NIMBA_SERVICE_ID: 'a', NIMBA_SECRET_TOKEN: 'b', NIMBA_SENDER_NAME: 'EduQuali' },
        '620000000',
        'x',
      ),
      { envoye: false, raison: 'pas-encore-branche' },
    )
  })

  it('les trois variables sont décrites dans .env.example, commentées', () => {
    const exemple = readFileSync(new URL('../../.env.example', import.meta.url), 'utf-8')
    for (const nom of ['NIMBA_SERVICE_ID', 'NIMBA_SECRET_TOKEN', 'NIMBA_SENDER_NAME']) {
      assert.match(exemple, new RegExp(`^# ${nom}=$`, 'm'))
    }
  })
})
