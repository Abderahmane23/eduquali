import type { R2 } from './r2'

/**
 * Un dépôt R2 répond-il, avec ces clés ? (17/12)
 *
 * « Configuré » veut dire « une valeur est là », pas « elle marche ». Après le
 * renouvellement des clés R2, rien ne disait si les nouvelles étaient bien
 * celles du serveur : une clé périmée se découvrait au premier enregistrement
 * de cours perdu, ou au premier diplôme qui ne se déposait pas.
 *
 * L'essai fait ce que fait le produit : déposer, relire, effacer un petit
 * fichier, par des adresses signées. Le même code sert au script local
 * (`npm run check:r2`) et à la route du serveur (`/stockage/etat`).
 *
 * Il ne rend jamais une clé : seulement oui/non, le statut HTTP et le code
 * d'erreur de R2 (`InvalidAccessKeyId`, `SignatureDoesNotMatch`,
 * `NoSuchBucket`…), qui disent quoi corriger.
 */
export interface EssaiDepot {
  ecriture: boolean
  lecture: boolean
  suppression: boolean
  statut?: number
  motif?: string
}

async function motifR2(reponse: Response): Promise<string | undefined> {
  const texte = await reponse.text().catch(() => '')
  return texte.match(/<Code>([^<]{1,80})<\/Code>/)?.[1]
}

/**
 * `maintenant` : l'heure à signer. Le serveur prend la sienne ; un poste dont
 * l'horloge retarde passe celle du serveur, sinon R2 refuse une signature
 * pourtant valable (`RequestTimeTooSkewed`).
 */
export async function essaiDuDepot(
  depot: R2,
  maintenant: () => Date = () => new Date(),
): Promise<EssaiDepot> {
  const cle = `controle/essai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`
  const contenu = `controle EduQuali ${maintenant().toISOString()}`
  const signer = (method: 'GET' | 'PUT' | 'DELETE') =>
    depot.presign({ method, key: cle, expiresInSeconds: 120, now: maintenant() })

  try {
    const depose = await fetch(await signer('PUT'), { method: 'PUT', body: contenu })
    if (!depose.ok) {
      return {
        ecriture: false,
        lecture: false,
        suppression: false,
        statut: depose.status,
        motif: await motifR2(depose),
      }
    }

    const relu = await fetch(await signer('GET'))
    // Le corps se lit une fois : le texte sert à comparer ET au motif.
    const texte = await relu.text().catch(() => '')
    const lecture = relu.ok && texte === contenu

    const efface = await fetch(await signer('DELETE'), { method: 'DELETE' })
    const suppression = efface.ok || efface.status === 404

    return {
      ecriture: true,
      lecture,
      suppression,
      ...(lecture
        ? {}
        : { statut: relu.status, motif: texte.match(/<Code>([^<]{1,80})<\/Code>/)?.[1] }),
      ...(suppression ? {} : { statut: efface.status, motif: await motifR2(efface) }),
    }
  } catch (cause) {
    return {
      ecriture: false,
      lecture: false,
      suppression: false,
      motif: `injoignable : ${String(cause instanceof Error ? cause.message : cause).slice(0, 120)}`,
    }
  }
}
