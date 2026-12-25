import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

/** Etat d'un chargement asynchrone. */
export interface AsyncState<T> {
  data: T | undefined
  loading: boolean
  error: string | undefined
  /**
   * Le corps du refus, quand le serveur en a envoyé un.
   *
   * Un refus porte parfois plus que sa phrase : la fin d'abonnement
   * rend `reason`, `endedAt` et `graceDays`, et c’est avec eux que
   * l’écran compte les sept jours. Garder le seul message obligeait à
   * reconnaître la situation à sa formulation — une phrase retouchée et
   * l’écran retombait sur un bandeau générique.
   */
  details: Record<string, unknown> | undefined
  reload: () => void
  /**
   * Change la valeur affichée sans attendre le serveur (25/12).
   *
   * Pour un geste optimiste : l'écran change tout de suite, l'appel part
   * ensuite, et l'écran revient en arrière si l'appel échoue. Voir
   * `geste()` dans `lib/optimiste.ts`.
   */
  modifier: (f: (avant: T | undefined) => T | undefined) => void
}

/**
 * Charge une valeur et suit son etat.
 *
 * Le message d'erreur est toujours redige a destination de l'utilisateur : il
 * decrit ce qui s'est passe et ne lui reproche rien.
 */
export function useAsync<T>(
  loader: () => Promise<T>,
  deps: unknown[] = [],
): AsyncState<T> {
  const [data, setData] = useState<T>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [details, setDetails] = useState<Record<string, unknown>>()
  const [tick, setTick] = useState(0)

  // Une réponse tardive ne doit pas ecraser un chargement plus recent.
  const runId = useRef(0)

  useEffect(() => {
    const current = ++runId.current
    setLoading(true)
    setError(undefined)
    setDetails(undefined)

    loader()
      .then((value) => {
        if (runId.current === current) setData(value)
      })
      .catch((cause: unknown) => {
        if (runId.current !== current) return
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Le chargement n’a pas abouti. Réessayez.',
        )
        if (cause instanceof ApiError) setDetails(cause.details)
      })
      .finally(() => {
        if (runId.current === current) setLoading(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const modifier = useCallback((f: (avant: T | undefined) => T | undefined) => setData(f), [])

  return { data, loading, error, details, reload, modifier }
}
