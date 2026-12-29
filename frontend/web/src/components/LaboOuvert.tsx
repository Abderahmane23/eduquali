/**
 * Un labo à soi, affiché (28/12, lot 3).
 *
 * Son document est du HTML écrit par un modèle : il ne s'affiche que dans un
 * cadre isolé — `sandbox="allow-scripts"`, sans `allow-same-origin` — qui
 * n'a accès ni au compte, ni au stockage, ni au réseau (le serveur y a posé
 * une règle de sécurité qui l'interdit). Un élève ne le voit que validé.
 */
import { studioIa } from '../api/server'
import { useAsync } from '../lib/useAsync'
import { Banner, Skeleton } from './ui'

export function LaboOuvert({ id }: { id: string }) {
  const lu = useAsync(() => studioIa.lireLabo(id), [id])
  if (lu.loading) return <Skeleton height={320} />
  if (lu.error || !lu.data) return <Banner tone="ko">{lu.error ?? 'Ce labo n’est pas disponible.'}</Banner>
  return (
    <div className="stack stack--tight">
      {lu.data.statut !== 'VALIDE' ? (
        <Banner tone="attente">Aperçu : vos élèves le verront une fois validé par l’équipe.</Banner>
      ) : null}
      <iframe className="labo-perso__cadre" title={lu.data.titre} sandbox="allow-scripts" srcDoc={lu.data.html} />
    </div>
  )
}
