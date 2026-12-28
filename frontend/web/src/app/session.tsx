import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { RegisterInput } from '../api/client'
import type { Session } from '../api/types'
import {
  daterSiBesoin,
  oublier,
  retenir,
  sessionExpiree,
  stockage,
} from '../lib/souvenir'
import { lireLaProvenance, oublierLaProvenance } from '../lib/provenance'
import { garderPourLeCompte, oublierLesEcrans } from '../lib/garde'
import { oublierLeMontant } from '../lib/montant'
import { oublierLesBrouillons } from '../lib/brouillon'

/** Session utilisateur, conservee entre deux visites. */

const STORAGE_KEY = 'veriprof.session'

/*
 * L'API se charge à la demande (18/12). Avec elle vient le client Supabase,
 * 218 Ko sur 543, et un visiteur de la page d'accueil n'en a aucun usage :
 * il la téléchargeait avant de voir la première ligne.
 */
const chargerApi = () => import('../api')

/**
 * Y a-t-il une session à retrouver dans ce navigateur ?
 *
 * La copie locale, le jeton gardé par Supabase (`sb-<projet>-auth-token`), ou
 * un jeton qui arrive dans l'adresse après un lien de connexion. Sans aucun
 * des trois, personne n'est connecté, et rien n'est à charger.
 */
function sessionARetrouver(): boolean {
  try {
    // Les deux stockages : « Se souvenir de moi » décoché garde la session
    // dans celui de l'onglet (19/12).
    for (const lieu of [localStorage, sessionStorage]) {
      if (lieu.getItem(STORAGE_KEY)) return true
      for (let i = 0; i < lieu.length; i += 1) {
        const cle = lieu.key(i) ?? ''
        if (cle.startsWith('sb-') && cle.endsWith('-auth-token')) return true
      }
    }
  } catch {
    // Stockage indisponible : on regarde seulement l'adresse.
  }
  return /access_token=|[?&]code=/.test(window.location.hash + window.location.search)
}

/**
 * Efface la session de cet appareil : la copie locale et le jeton Supabase,
 * des deux stockages. Sert à l'expiration des trois jours (19/12).
 */
function effacerLaSession(): void {
  try {
    for (const lieu of [localStorage, sessionStorage]) {
      lieu.removeItem(STORAGE_KEY)
      for (let i = lieu.length - 1; i >= 0; i -= 1) {
        const cle = lieu.key(i) ?? ''
        if (cle.startsWith('sb-') && cle.endsWith('-auth-token')) lieu.removeItem(cle)
      }
    }
  } catch {
    // rien à effacer
  }
  oublier()
}

interface SessionContextValue {
  session: Session | null
  ready: boolean
  /** `souvenir` : la case « Se souvenir de moi », cochée par défaut. */
  login(phone: string, password: string, souvenir?: boolean): Promise<void>
  register(input: RegisterInput): Promise<void>
  logout(): void
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let vivant = true

    // Trois jours depuis la connexion, puis on se reconnecte (19/12). Une
    // session ouverte avant cette regle prend sa date maintenant.
    if (sessionExpiree()) effacerLaSession()
    else if (sessionARetrouver()) daterSiBesoin()

    // La copie locale sert d'affichage immediat : sans elle, un rechargement
    // montre l'ecran d'accueil une fraction de seconde avant de retrouver la
    // session, et cela ressemble a une deconnexion.
    try {
      const stored = stockage().getItem(STORAGE_KEY)
      if (stored) {
        const retrouvee = JSON.parse(stored) as Session
        garderPourLeCompte(retrouvee.userId)
        setSession(retrouvee)
      }
    } catch {
      // Un stockage indisponible (navigation privee) ne doit pas empecher
      // l'application de demarrer : on repart d'une session vide.
    }

    // Personne a retrouver : le visiteur est servi tout de suite, sans
    // charger l'API.
    if (!sessionARetrouver()) {
      setReady(true)
      return () => {
        vivant = false
      }
    }

    // Puis on demande a qui de droit. Quand l'authentification vit ailleurs
    // — Supabase detient le jeton et le rafraichit — la copie locale n'est
    // qu'un souvenir : elle survit a une expiration, a une revocation et a
    // une deconnexion faite dans un autre onglet.
    void (async () => {
      try {
        const { api, isSupabaseBackend } = await chargerApi()
        const confirmed = await api.currentSession()
        if (!vivant) return
        // `null` rendu par le backend simule ne veut pas dire « deconnecte » :
        // il n'a simplement pas de session a rendre. On ne jette donc la
        // copie locale que si l'implementation en tient vraiment une.
        if (confirmed) persistRef.current(confirmed)
        else if (isSupabaseBackend) persistRef.current(null)
      } catch {
        // Serveur injoignable : on garde ce qu'on affichait. Deconnecter
        // quelqu'un parce que le reseau a hoquete serait pire que le mal.
      } finally {
        if (vivant) setReady(true)
      }
    })()

    return () => {
      vivant = false
    }
  }, [])

  const persist = useCallback((next: Session | null) => {
    garderPourLeCompte(next?.userId ?? null)
    setSession(next)
    try {
      if (next) stockage().setItem(STORAGE_KEY, JSON.stringify(next))
      else {
        localStorage.removeItem(STORAGE_KEY)
        sessionStorage.removeItem(STORAGE_KEY)
      }
    } catch {
      /* sans persistance, la session reste valable le temps de l'onglet */
    }
  }, [])

  const persistRef = useRef(persist)
  persistRef.current = persist

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      ready,
      login: async (phone, password, souvenir = true) => {
        // Le choix d'abord : il dit où le jeton sera écrit.
        retenir(souvenir)
        const { api } = await chargerApi()
        persist(await api.login(phone, password))
      },
      register: async (input) => {
        // Un compte qui vient d'être créé reste ouvert, trois jours.
        retenir(true)
        const { api } = await chargerApi()
        persist(await api.register(input))
        // D'où il vient, et qui l'a invité (19/12) : rattaché une fois, par
        // le serveur. Un échec ici ne touche pas à l'inscription.
        const provenance = lireLaProvenance()
        if (provenance.code || provenance.source) {
          void import('../api/server')
            .then(({ parrainage }) =>
              parrainage.lier({ code: provenance.code, provenance: provenance.source }),
            )
            .then(oublierLaProvenance)
            .catch(() => undefined)
        }
      },
      logout: () => {
        oublier()
        // Les écrans gardés pour le réseau faible partent avec le compte.
        oublierLesEcrans()
        oublierLeMontant()
        oublierLesBrouillons()
        // On oublie d'abord, on previent ensuite : si le reseau tombe, le
        // compte doit quand meme etre quitte sur cet appareil. Un telephone
        // se prete.
        persist(null)
        void chargerApi().then(({ api }) => api.logout())
      },
    }),
    [session, ready, persist],
  )

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  )
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession hors SessionProvider')
  return context
}
