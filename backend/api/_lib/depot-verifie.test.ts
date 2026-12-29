import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { genreDesOctets } from './depot-verifie.ts'

const octets = (...v: (number | string)[]) =>
  new Uint8Array(v.flatMap((x) => (typeof x === 'string' ? [...x].map((ch) => ch.charCodeAt(0)) : [x])))

describe('le genre d’un fichier se lit dans ses premiers octets (29/12)', () => {
  it('reconnaît images, PDF et vidéos', () => {
    assert.equal(genreDesOctets(octets(0xff, 0xd8, 0xff, 0xe0)), 'jpeg')
    assert.equal(genreDesOctets(octets(0x89, 'PNG', 0x0d, 0x0a)), 'png')
    assert.equal(genreDesOctets(octets('RIFF', 0, 0, 0, 0, 'WEBP')), 'webp')
    assert.equal(genreDesOctets(octets('%PDF-1.7')), 'pdf')
    assert.equal(genreDesOctets(octets(0, 0, 0, 0x20, 'ftypisom')), 'mp4')
    assert.equal(genreDesOctets(octets(0, 0, 0, 0x14, 'ftypqt  ')), 'mp4')
    assert.equal(genreDesOctets(octets(0x1a, 0x45, 0xdf, 0xa3)), 'webm')
  })
  it('une page HTML ou un SVG déguisés ne passent pas', () => {
    assert.equal(genreDesOctets(octets('<!doctype html>')), 'inconnu')
    assert.equal(genreDesOctets(octets('<svg xmlns=')), 'inconnu')
  })
})
