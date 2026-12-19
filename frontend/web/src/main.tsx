import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { SessionProvider } from './app/session'
import './styles/tokens.css'
import './styles/app.css'
import { noterLaProvenance } from './lib/provenance'

// D'où vient ce visiteur (19/12) : un lien `?ref=` ou `?source=`, retenu
// dès la première page, rattaché au compte à l'inscription.
noterLaProvenance()

const container = document.getElementById('root')
if (!container) throw new Error('Element racine introuvable')

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
)
