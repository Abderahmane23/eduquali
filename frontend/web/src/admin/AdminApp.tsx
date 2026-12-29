import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'

import { numeroEnForme } from '../api/numero'
import { useSession } from '../app/session'
import { Banner, Button, Field, Skeleton, TextInput } from '../components/ui'
import { MotDePasse } from '../components/MotDePasse'

/**
 * Le panneau de l'équipe (22/12), sur `admin.eduquali.com`.
 *
 * --- Pourquoi une application à part ---------------------------------------
 *
 * L'exploitation et la supervision vivaient dans le site, derrière le même
 * écran de connexion que les élèves. L'équipe a maintenant son adresse, sa
 * propre connexion, et un premier écran qui manquait : la vérification des
 * pièces des professeurs, sans laquelle aucun cours en direct ne s'ouvre.
 *
 * --- Ce que cet écran ne protège pas ---------------------------------------
 *
 * Rien, par lui-même. Chaque route de l'équipe vérifie côté serveur que le
 * compte est `ADMIN` (`operateurOf`) ; ce garde-ci évite seulement d'afficher
 * un écran qui échouerait. Un compte qui n'est pas de l'équipe est
 * déconnecté aussitôt : il ne reste pas ouvert sur cette adresse.
 *
 * --- La session ------------------------------------------------------------
 *
 * Pas de « se souvenir de moi » : elle se ferme avec l'onglet. Un poste de
 * l'équipe se partage, et ce panneau montre des pièces d'identité.
 */
const TableauDeBord = lazy(() =>
  import('./TableauDeBord').then((m) => ({ default: m.TableauDeBord })),
)
const Dossiers = lazy(() => import('./Dossiers').then((m) => ({ default: m.Dossiers })))
const Ecoles = lazy(() => import('./Ecoles').then((m) => ({ default: m.Ecoles })))
const Exploitation = lazy(() =>
  import('../screens/Exploitation').then((m) => ({ default: m.Exploitation })),
)
const Supervision = lazy(() =>
  import('../screens/Supervision').then((m) => ({ default: m.Supervision })),
)
// Les fiches (25/12) : un professeur, un établissement, un élève, une vidéo, un direct.
const FicheProfesseur = lazy(() => import('./Fiches').then((m) => ({ default: m.FicheProfesseur })))
const FicheEcole = lazy(() => import('./Fiches').then((m) => ({ default: m.FicheEcole })))
const Eleves = lazy(() => import('./Fiches').then((m) => ({ default: m.Eleves })))
const FicheEleve = lazy(() => import('./Fiches').then((m) => ({ default: m.FicheEleve })))
const Videos = lazy(() => import('./Fiches').then((m) => ({ default: m.Videos })))
const FicheVideo = lazy(() => import('./Fiches').then((m) => ({ default: m.FicheVideo })))
const FicheDirect = lazy(() => import('./Fiches').then((m) => ({ default: m.FicheDirect })))
// Les annonces (28/12, 0121) : valider, encaisser, facturer, répondre.
const Annonces = lazy(() => import('./Annonces').then((m) => ({ default: m.Annonces })))
// Les labos à soi écrits par l'IA, à valider avant les élèves (lot 3).
const Labos = lazy(() => import('./Labos').then((m) => ({ default: m.Labos })))
// Les cours en direct, quiz et offres d'emploi relus après publication (lot 6).
const Publications = lazy(() => import('./Publications').then((m) => ({ default: m.Publications })))
const FicheFactureDAnnonce = lazy(() => import('./Annonces').then((m) => ({ default: m.FicheFactureDAnnonce })))

/*
 * L'ordre du travail (23/12) : les chiffres d'abord, puis ce qui se vérifie
 * (les professeurs, les établissements), puis les comptes, puis l'argent et
 * les contenus. « Comptes » est l'ancienne supervision : chercher quelqu'un,
 * ouvrir sa fiche, le suspendre, lui donner un mot de passe provisoire.
 */
const RUBRIQUES = [
  { to: '/', mot: 'Tableau', fin: true },
  // « Professeurs » (25/12) : c'est là qu'on touche la carte d'un professeur pour ouvrir sa fiche.
  { to: '/dossiers', mot: 'Professeurs', fin: false },
  { to: '/ecoles', mot: 'Établissements', fin: false },
  { to: '/eleves', mot: 'Élèves', fin: false },
  { to: '/videos', mot: 'Vidéos', fin: false },
  { to: '/annonces', mot: 'Annonces', fin: false },
  { to: '/labos', mot: 'Labos', fin: false },
  { to: '/publications', mot: 'Publications', fin: false },
  { to: '/comptes', mot: 'Comptes', fin: false },
  { to: '/exploitation', mot: 'Exploitation', fin: false },
]

export default function AdminApp() {
  const { session, ready, logout } = useSession()
  const [refuse, setRefuse] = useState(false)

  // Le panneau ne s'indexe pas, et son onglet dit où l'on est.
  useEffect(() => {
    document.title = 'EduQuali — Équipe'
    if (document.querySelector('meta[name="robots"]')) return
    const balise = document.createElement('meta')
    balise.name = 'robots'
    balise.content = 'noindex, nofollow'
    document.head.appendChild(balise)
  }, [])

  // Sur un téléphone, les rubriques défilent : celle qui est ouverte vient à l'écran.
  const rubriques = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    rubriques.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname, session])

  // Un compte qui n'est pas de l'équipe ne reste pas ouvert ici.
  const etranger = session !== null && session.role !== 'ADMIN'
  useEffect(() => {
    if (!etranger) return
    setRefuse(true)
    logout()
  }, [etranger, logout])

  if (!ready) return <div className="screen" />
  if (!session || etranger) {
    return <ConnexionDeLEquipe refuse={refuse} onEssai={() => setRefuse(false)} />
  }

  return (
    <div className="admin">
      <header className="admin__tete">
        <span className="admin__marque">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          EduQuali · Équipe
        </span>
        <nav ref={rubriques} className="admin__nav" aria-label="Rubriques de l’équipe">
          {RUBRIQUES.map((rubrique) => (
            <NavLink key={rubrique.to} to={rubrique.to} end={rubrique.fin} className="admin__lien">
              {rubrique.mot}
            </NavLink>
          ))}
        </nav>
        <Button variant="ghost" onClick={logout}>
          Me déconnecter
        </Button>
      </header>
      <main id="contenu" className="admin__corps">
        <Suspense fallback={<Skeleton />}>
          <Routes>
            <Route path="/" element={<TableauDeBord />} />
            <Route path="/dossiers" element={<Dossiers />} />
            <Route path="/dossiers/:teacherId" element={<FicheProfesseur />} />
            <Route path="/ecoles" element={<Ecoles />} />
            <Route path="/ecoles/:id" element={<FicheEcole />} />
            <Route path="/eleves" element={<Eleves />} />
            <Route path="/eleves/:userId" element={<FicheEleve />} />
            <Route path="/videos" element={<Videos />} />
            <Route path="/videos/directs/:id" element={<FicheDirect />} />
            <Route path="/videos/:id" element={<FicheVideo />} />
            <Route path="/annonces" element={<Annonces />} />
            <Route path="/labos" element={<Labos />} />
            <Route path="/publications" element={<Publications />} />
            <Route path="/annonces/factures/:id" element={<FicheFactureDAnnonce />} />
            <Route path="/comptes" element={<Supervision />} />
            <Route path="/exploitation" element={<Exploitation />} />
            {/* Une adresse du site collée ici ramène à la file, pas à une page vide. */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}

function ConnexionDeLEquipe({ refuse, onEssai }: { refuse: boolean; onEssai: () => void }) {
  const { login } = useSession()
  const [numero, setNumero] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const entrer = async (event: FormEvent) => {
    event.preventDefault()
    setOccupe(true)
    setErreur(undefined)
    onEssai()
    try {
      // `false` : la session se ferme avec l'onglet, voir l'en-tête.
      await login(numero, motDePasse, false)
    } catch {
      // Une seule phrase pour un numéro inconnu et un mauvais mot de passe :
      // cet écran ne dit pas quels numéros ont un compte.
      setErreur('Numéro ou mot de passe incorrect.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div className="admin admin--porte">
      <div className="auth">
        <form className="auth__carte stack" onSubmit={entrer}>
          <span className="auth__enseigne">
            <img src="/favicon.svg" alt="" width={28} height={28} />
            EduQuali
          </span>
          <h1 className="auth__titre">Espace de l’équipe</h1>

          {refuse ? (
            <Banner tone="ko">
              Ce compte n’est pas un compte de l’équipe. Il a été déconnecté de cette adresse.
            </Banner>
          ) : null}

          <Field label="Numéro de téléphone" hint="9 chiffres, sans l’indicatif.">
            <span className="field__phone">
              <span className="field__prefix" aria-hidden="true">
                +224
              </span>
              <TextInput
                type="tel"
                aria-label="Numéro de téléphone (indicatif +224)"
                inputMode="tel"
                name="username"
                autoComplete="username"
                maxLength={12}
                value={numeroEnForme(numero)}
                onChange={(e) => setNumero(e.target.value)}
              />
            </span>
          </Field>

          <Field label="Mot de passe" error={erreur}>
            <MotDePasse
              name="password"
              autoComplete="current-password"
              maxLength={128}
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
          </Field>

          <Button type="submit" disabled={occupe || numero.trim() === '' || motDePasse === ''}>
            {occupe ? 'Connexion…' : 'Entrer dans l’espace de l’équipe'}
          </Button>

          <p className="auth__pied">
            Cette adresse est réservée à l’équipe d’EduQuali.{' '}
            <a href="https://eduquali.com">Aller sur le site</a>
          </p>
        </form>
      </div>
    </div>
  )
}
