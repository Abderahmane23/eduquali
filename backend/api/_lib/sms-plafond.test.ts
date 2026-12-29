import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Revue de sécurité du 29/12 : un établissement envoyait 50 SMS par requête,
 * sans plafond cumulé. Chaque envoi passe maintenant par `numerosAPrevenir`
 * (un SMS par numéro et par 24 h, 200 par établissement et par jour) et part
 * par lots de huit, noté dans `sms_envois` (0131).
 */
const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const migration = readFileSync(new URL('../../supabase/migrations/0131_sms_envois.sql', import.meta.url), 'utf-8')

describe('les SMS d’un établissement', () => {
  it('passent tous par le plafond, et plus aucun ne part un par un', () => {
    assert.equal((worker.match(/await envoyerSms\(/g) ?? []).length, 0)
    assert.equal((worker.match(/await numerosAPrevenir\(institutionId, /g) ?? []).length, 2)
    assert.match(worker, /const SMS_PAR_JOUR_ET_ETABLISSEMENT = 200/)
    assert.match(worker, /\.in\('numero', \[\.\.\.numeros\]\)\.gte\('created_at', depuis\)/)
  })
  it('chaque SMS parti est noté', () => {
    assert.match(worker, /\.from\('sms_envois'\)\n\s+\.insert\(partis\.map/)
    assert.match(migration, /create table if not exists sms_envois/)
    assert.match(migration, /alter table sms_envois enable row level security/)
  })
})
