import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { avecAffiche } from './position-video'

const lire = (chemin: string) =>
  readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

/**
 * Revue de performance du 29/12, lot F, côté site.
 */
describe('le lot F de la revue de performance', () => {
  it('LE CLIENT SUPABASE N’EMBARQUE QUE LA CONNEXION ET LES LECTURES', () => {
    const client = lire('api/clientSupabase.ts')
    expect(client).toContain("from '@supabase/auth-js'")
    expect(client).toContain("from '@supabase/postgrest-js'")
    // La même clé que supabase-js : personne n'est déconnecté au passage.
    expect(client).toContain("storageKey: `sb-${base.hostname.split('.')[0]}-auth-token`")
    expect(lire('api/supabase.ts')).not.toContain('@supabase/supabase-js')
    const paquets = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'))
    expect(paquets.dependencies['@supabase/supabase-js']).toBeUndefined()
  })

  it('L’ATTENTE EST DESSINÉE AVANT LE JAVASCRIPT', () => {
    const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf-8')
    expect(page).toContain('<div id="root"><div class="chargement" role="status" aria-busy="true">')
  })

  it('LE LECTEUR MONTRE L’IMAGE DE LA VIDÉO AU POINT DE REPRISE', () => {
    const adresse = new URL(avecAffiche('https://x.example/abc/iframe', 'https://x.example/abc/thumbnails/thumbnail.jpg', 42))
    const affiche = new URL(adresse.searchParams.get('poster')!)
    expect(affiche.searchParams.get('time')).toBe('42s')
    expect(affiche.searchParams.get('height')).toBe('480')
    expect(avecAffiche('https://x.example/abc/iframe', undefined, 0)).toBe('https://x.example/abc/iframe')
    expect(lire('screens/CoursePlayer.tsx')).toContain('avecAffiche(adresseQuiReprend(')
  })

  it('L’ENVOI D’UNE VIDÉO DIT LE TEMPS QU’IL RESTE', () => {
    const studio = lire('screens/CourseStudio.tsx')
    expect(studio).toContain('tempsRestant(debutDeLEnvoi, avancement, Date.now())')
    expect(studio).toContain('En 720p')
  })
})

describe('l’envoi d’une vidéo (lot E, 26)', () => {
  it('DEMANDE LES ADRESSES PAR LOTS ET CONFIRME PENDANT LA PARTIE SUIVANTE', () => {
    const client = lire('api/server.ts')
    const envoi = client.slice(client.indexOf('async deposerVideo('), client.indexOf('function envoiDUnePartie('))
    expect(envoi).toContain('/envoi/adresses')
    expect(envoi).toContain('aEnvoyer.slice(rang, rang + 10)')
    // La confirmation précédente est attendue avant la suivante, et avant le recollage.
    expect(envoi.indexOf('if (confirmation) await confirmation')).toBeLessThan(envoi.indexOf('confirmation = appel('))
    expect(envoi.lastIndexOf('if (confirmation) await confirmation')).toBeLessThan(envoi.indexOf('/envoi/fermer'))
  })
})
