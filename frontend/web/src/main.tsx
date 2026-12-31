import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { estLEspaceAdmin } from './admin/hote'
import { SessionProvider } from './app/session'
import { FournisseurDeMarque } from './app/marque'
import './styles/tokens.css'
import './styles/app.css'
import { noterLaProvenance } from './lib/provenance'

/*
 * Le panneau de l'équipe (22/12) : sur `admin.eduquali.com`, le même paquet
 * rend une autre application, avec sa propre connexion. Chargée à la demande :
 * un visiteur du site n'en télécharge rien.
 */
const admin = estLEspaceAdmin()
const PanneauDeLEquipe = lazy(() => import('./admin/AdminApp'))

// D'où vient ce visiteur (19/12) : un lien `?ref=` ou `?source=`, retenu
// dès la première page, rattaché au compte à l'inscription. Pas sur le
// panneau de l'équipe : personne ne s'y inscrit.
if (!admin) noterLaProvenance()

/*
 * La coquille hors ligne (25/12) : rouvrir le site sans réseau montre les
 * écrans déjà vus, au lieu de la page d'erreur du navigateur. Voir
 * `public/sw.js`. Pas en développement (Vite sert ses fichiers autrement),
 * ni sur le panneau de l'équipe, qu'on n'ouvre qu'en ligne.
 */
if (import.meta.env.PROD && !admin && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

const container = document.getElementById('root')
if (!container) throw new Error('Element racine introuvable')

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        {admin ? (
          <Suspense fallback={null}>
            <PanneauDeLEquipe />
          </Suspense>
        ) : (
          // La marque blanche (31/12) : la couleur et le logo de
          // l'établissement du compte connecté.
          <FournisseurDeMarque>
            <App />
          </FournisseurDeMarque>
        )}
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
)
