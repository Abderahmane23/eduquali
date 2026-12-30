import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { doitRecevoir, formatParDefaut, poidsLisible } from './donnees'
import { allerRetour, debitDescendant, debitKbps, lireTrace, mediane } from './mesure'

/**
 * Économiser les données de l'élève (31/12).
 *
 * Un Go coûte environ 9 300 GNF en journée chez Orange. Ces tests tiennent
 * ce qu'un écran télécharge : le format proposé, le poids affiché avant la
 * lecture, ce que le direct reçoit en mode économie, et la mesure du réseau.
 */

const source = (chemin: string) =>
  readFileSync(new URL(chemin, import.meta.url), 'utf-8')

describe('le poids d’un enregistrement, avant de le lancer', () => {
  it('se lit comme un forfait : Mo et Go décimaux, virgule française', () => {
    expect(poidsLisible(134_000_000)).toBe('134 Mo')
    expect(poidsLisible(4_500_000)).toBe('4,5 Mo')
    expect(poidsLisible(1_200_000_000)).toBe('1,2 Go')
    expect(poidsLisible(300_000)).toBe('moins de 1 Mo')
  })
})

describe('le format proposé en premier', () => {
  it('est l’audio seul quand l’élève économise ou qu’il est en 2G', () => {
    expect(formatParDefaut({ audioDisponible: true, connexion: { saveData: true } })).toBe('audio')
    expect(formatParDefaut({ audioDisponible: true, connexion: { effectiveType: '2g' } })).toBe('audio')
    expect(formatParDefaut({ audioDisponible: true, connexion: { effectiveType: '4g' } })).toBe('video')
  })

  it('est la vidéo quand il n’y a pas d’audio seul', () => {
    expect(formatParDefaut({ audioDisponible: false, connexion: { saveData: true } })).toBe('video')
  })
})

describe('le direct en mode économie', () => {
  it('ne reçoit plus les caméras, garde le son et l’écran partagé', () => {
    expect(doitRecevoir({ kind: 'video', source: 'camera', econome: true })).toBe(false)
    expect(doitRecevoir({ kind: 'audio', source: 'microphone', econome: true })).toBe(true)
    expect(doitRecevoir({ kind: 'video', source: 'screen_share', econome: true })).toBe(true)
    expect(doitRecevoir({ kind: 'video', source: 'camera', econome: false })).toBe(true)
  })

  it('n’abonne rien tout seul quand l’élève entre en audio seul', () => {
    const salle = source('../screens/Room.tsx')
    expect(salle).toMatch(/autoSubscribe: !sansVideo/)
    // Une piste publiée en cours de séance suit le mode du moment.
    expect(salle).toMatch(/RoomEvent\.TrackPublished, surPublication/)
    expect(salle).toMatch(/Économiser les données/)
  })

  it('la caméra du professeur part en 540p au plus', () => {
    expect(source('../screens/Room.tsx')).toMatch(/VideoPresets\.h540\.resolution/)
  })
})

describe('la rediffusion légère', () => {
  it('ne télécharge rien avant l’appui sur lecture, et montre le poids', () => {
    const ecran = source('../screens/Replay.tsx')
    const lecteur = ecran.slice(ecran.indexOf('function LecteurLeger'))
    expect(lecteur.match(/preload="none"/g)?.length).toBe(2)
    expect(lecteur).toMatch(/poidsLisible\(etat\.sizes\.video\)/)
    expect(lecteur).toMatch(/Télécharger pour revoir sans connexion/)
  })

  it('les anciennes séances gardent le lecteur de Stream', () => {
    expect(source('../screens/Replay.tsx')).toMatch(/etat\?\.available && !etat\.mp4 && etat\.embed/)
  })
})

describe('la mesure du réseau', () => {
  it('garde le point de présence et le pays, jamais l’adresse IP', () => {
    const trace = 'fl=1\nh=eduquali.com\nip=197.149.1.2\nts=1\ncolo=DKR\nloc=GN\n'
    expect(lireTrace(trace)).toEqual({ colo: 'DKR', pays: 'GN' })
    expect(source('../site/Mesure.tsx')).not.toMatch(/\.ip\b|ip:/)
  })

  it('prend la médiane, et ne compte pas l’ouverture de la connexion', async () => {
    expect(mediane([300, 100, 200])).toBe(200)
    expect(mediane([])).toBeNull()
    let horloge = 0
    const durees = [999, 120, 80, 100, 90, 110]
    let appel = 0
    const recuperer = async () => {
      horloge += durees[appel] ?? 0
      appel += 1
      return new Response('')
    }
    const maintenant = () => horloge
    // Le premier appel (999 ms) ouvre la connexion et n'entre pas dans la médiane.
    expect(await allerRetour('/x', { recuperer, maintenant })).toBe(100)
  })

  it('compte le débit en kb/s sur le fichier lu jusqu’au bout', async () => {
    expect(debitKbps(512 * 1024, 1000)).toBe(4194)
    let horloge = 0
    const recuperer = async () => {
      horloge += 2000
      return new Response(new Uint8Array(256 * 1024))
    }
    expect(await debitDescendant('/f', { recuperer, maintenant: () => horloge })).toBe(1049)
  })

  it('est une page publique, et l’échantillon existe', () => {
    expect(source('../App.tsx')).toMatch(/<Route path="\/mesure" element=\{<Mesure \/>\} \/>/)
    expect(readFileSync(new URL('../../public/mesure-echantillon.bin', import.meta.url)).byteLength).toBe(
      512 * 1024,
    )
  })
})
