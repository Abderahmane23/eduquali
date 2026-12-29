import { useRef, useState } from 'react'

import { photoDuProfil } from '../api/server'
import { reduireImage } from '../lib/reduireImage'
import { useAsync } from '../lib/useAsync'
import { Banner, Button, Card } from './ui'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const UN_MO = 1024 * 1024

/**
 * La photo de profil du professeur (29/12, lot 9).
 *
 * Il la dépose, puis choisit de la montrer : sur sa page, dans l'annuaire et
 * sur ses cours. Décochée, elle ne sort pas du dépôt fermé.
 */
export function PhotoDuProfil() {
  const lecture = useAsync(() => photoDuProfil.lire(), [])
  const fichier = useRef<HTMLInputElement>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const p = lecture.data

  const deposer = async (original: File) => {
    setErreur(undefined)
    if (!TYPES.includes(original.type)) {
      setErreur('Une photo JPEG, PNG ou WebP est attendue.')
      return
    }
    setEnvoi(true)
    // Affichée en 400 px au plus : réduite à 800 avant l'envoi.
    const choisi = await reduireImage(original, { cote: 800, maxOctets: 300_000 })
    if (choisi.size > UN_MO) {
      setErreur('La photo doit peser moins de 1 Mo.')
      setEnvoi(false)
      return
    }
    try {
      const depot = await photoDuProfil.depot(choisi.type, choisi.size)
      const envoye = await fetch(depot.uploadUrl, { method: 'PUT', body: choisi, headers: { 'Content-Type': choisi.type } })
      if (!envoye.ok) throw new Error('La photo n’a pas pu être envoyée. Réessayez dans un instant.')
      // Une nouvelle photo se montre si l'ancienne l'était déjà, ou dès la première.
      await photoDuProfil.enregistrer({ cle: depot.key, publique: p?.photo ? p.publique : true })
      lecture.reload()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'La photo n’a pas pu être enregistrée.')
    } finally {
      setEnvoi(false)
      if (fichier.current) fichier.current.value = ''
    }
  }

  const montrer = async (publique: boolean) => {
    setErreur(undefined)
    try {
      await photoDuProfil.enregistrer({ publique })
      lecture.reload()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Le choix n’a pas été enregistré.')
    }
  }

  if (!p) return null

  return (
    <Card>
      <div className="photo-profil">
        {p.photo ? (
          <img className="photo-profil__image" src={p.photo} alt="Votre photo de profil" />
        ) : (
          <span className="photo-profil__image photo-profil__image--vide" aria-hidden="true" />
        )}
        <div className="stack stack--tight" style={{ minWidth: 0 }}>
          <strong>Photo de profil</strong>
          {p.photo ? (
            <label className="photo-profil__choix">
              <input type="checkbox" checked={p.publique} onChange={(e) => void montrer(e.target.checked)} />
              <span>Montrer ma photo sur ma page, dans l’annuaire et sur mes cours</span>
            </label>
          ) : (
            <span className="muted small">Une photo nette de votre visage inspire confiance aux familles.</span>
          )}
          <input
            ref={fichier}
            type="file"
            accept={TYPES.join(',')}
            hidden
            onChange={(e) => {
              const choisi = e.target.files?.[0]
              if (choisi) void deposer(choisi)
            }}
          />
          <div>
            <Button variant="ghost" occupe={envoi} libelleOccupe="Envoi…" onClick={() => fichier.current?.click()}>
              {p.photo ? 'Changer de photo' : 'Ajouter une photo'}
            </Button>
          </div>
          {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        </div>
      </div>
    </Card>
  )
}
