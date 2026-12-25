import { useRef, useState } from 'react'

import { documentsDeLEcole, serveurDisponible, type DocumentDEcole } from '../api/server'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { RowItem } from './kit'
import { Banner, Button, Card, Field, Select } from './ui'

/**
 * Les documents de l'établissement, pour sa vérification (25/12, 0114).
 *
 * L'équipe ne vérifie plus un établissement sur sa seule parole : elle lit
 * ses documents d'abord. Ils se déposent ici, un PDF ou une photo chacun.
 */
const TYPES: { code: DocumentDEcole['type']; mot: string }[] = [
  { code: 'AGREMENT', mot: 'Agrément du ministère' },
  { code: 'REGISTRE', mot: 'Registre du commerce (RCCM)' },
  { code: 'IDENTITE_RESPONSABLE', mot: 'Pièce d’identité du responsable' },
  { code: 'AUTRE', mot: 'Autre document' },
]
const motDe = (code: string) => TYPES.find((t) => t.code === code)?.mot ?? code

export function DocumentsDeLEcole() {
  const liste = useAsync(() => (serveurDisponible ? documentsDeLEcole.liste() : Promise.resolve({ documents: [] })), [])
  const [type, setType] = useState<DocumentDEcole['type']>('AGREMENT')
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState<string>()
  const [erreur, setErreur] = useState<string>()
  const champ = useRef<HTMLInputElement>(null)

  const deposer = async (fichier: File | undefined) => {
    if (!fichier) return
    setOccupe(true)
    setErreur(undefined)
    setMessage(undefined)
    try {
      await documentsDeLEcole.deposer(fichier, type)
      setMessage(`${motDe(type)} : reçu. L’équipe le lira avant de vérifier votre établissement.`)
      liste.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le document n’a pas pu être envoyé.')
    } finally {
      setOccupe(false)
      if (champ.current) champ.current.value = ''
    }
  }

  const documents = liste.data?.documents ?? []

  return (
    <Card>
      <div className="stack stack--tight">
        <strong className="carte-titre">Vos documents de vérification</strong>
        <p className="muted small">
          L’agrément, le registre et la pièce du responsable : l’équipe les lit avant de vérifier votre établissement.
        </p>
        {documents.map((d) => (
          <RowItem key={d.id} icon="file" title={motDe(d.type)} sub={`${d.nom ?? ''} · reçu le ${formatDate(d.recuLe)}`} />
        ))}
        <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Field label="Document">
            <Select value={type} onChange={(e) => setType(e.target.value as DocumentDEcole['type'])}>
              {TYPES.map((t) => (
                <option key={t.code} value={t.code}>{t.mot}</option>
              ))}
            </Select>
          </Field>
          <Button variant="ghost" occupe={occupe} libelleOccupe="Envoi…" onClick={() => champ.current?.click()}>
            Choisir le fichier
          </Button>
          <input
            ref={champ}
            type="file"
            hidden
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => void deposer(e.target.files?.[0])}
          />
        </div>
        {message ? <Banner tone="violette">{message}</Banner> : null}
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      </div>
    </Card>
  )
}
