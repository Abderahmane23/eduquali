import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { isMockBackend as selonLaConfiguration } from './mode'
import { isMockBackend as selonLeClient } from './index'

/*
 * Le premier paquet (18/12).
 *
 * Mesuré : 543 Ko, dont 218 pour le client Supabase, téléchargés par chaque
 * visiteur de la page d'accueil avant la première ligne. Supabase n'arrive
 * plus qu'avec la session. Rien ne lève d'erreur quand un import statique le
 * ramène : ces épreuves lisent les fichiers qui composent le premier paquet.
 */
const lire = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')

/** Un import statique de `api/index.ts`, d'où qu'il soit écrit. */
const importeLIndex = /from '(\.\.?\/)+api(\/index)?'/

describe('le premier paquet', () => {
  it('NE CHARGE PAS L’API : ni l’ossature, ni la session, ni le gabarit du site', () => {
    for (const fichier of [
      'main.tsx',
      'App.tsx',
      'app/session.tsx',
      'lib/useAsync.ts',
      'components/ui.tsx',
      'components/kit.tsx',
      'components/ErrorBoundary.tsx',
      'site/PagePublique.tsx',
      'site/Visuels.tsx',
      'site/PiedDuSite.tsx',
      'screens/Accueil.tsx',
    ]) {
      expect(lire(fichier), fichier).not.toMatch(importeLIndex)
    }
  })

  it('ce qui sert à un compte arrive à la demande', () => {
    // Un `import type` s'efface à la compilation : il ne charge rien.
    const app = lire('App.tsx').replace(/^import type .*$/gm, '')
    for (const module of [
      './screens/Auth',
      './onboarding/Completer',
      './onboarding/profil',
      './onboarding/spec',
      './components/MenuDuCompte',
      './components/PresenceBanner',
      './components/RelanceEssai',
    ]) {
      expect(app, module).not.toContain(`from '${module}'`)
      expect(app, module).toContain(`import('${module}')`)
    }
    expect(lire('app/session.tsx')).toContain("import('../api')")
  })

  it('un visiteur n’interroge pas le serveur sur sa présence en cours', () => {
    expect(lire('App.tsx')).toMatch(/visiteur \? null : \(\s*<Suspense fallback=\{null\}>\s*<PresenceBanner \/>/)
  })

  it('le jeton se trouve même avant que la session ait chargé l’API', () => {
    expect(lire('api/server.ts')).toMatch(/const enAttente: Lecteur = async \(\) => \{\s*await import\('\.\/index'\)/)
  })

  it('le mode simulé se lit sans client, et dit la même chose', () => {
    expect(selonLaConfiguration).toBe(selonLeClient)
  })
})
