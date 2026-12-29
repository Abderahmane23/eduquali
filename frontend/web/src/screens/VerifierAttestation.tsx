import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { verifierAttestation } from '../api/server'
import { Banner, Button, Chip, EmptyState, Field, Skeleton, TextInput } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Vérifier une attestation (29/12, lot 5) : sans compte, par son numéro.
 * C'est la page qu'un employeur ouvre ; l'établissement l'imprime aussi.
 */
export function VerifierAttestation() {
  const { numero = '' } = useParams()
  const lecture = useAsync(
    () => (numero ? verifierAttestation(numero) : Promise.resolve(undefined)),
    [numero],
  )
  const a = lecture.data

  if (!numero) return <ChercherUnNumero />

  return (
    <div className="screen screen--narrow stack stack--loose">
      {lecture.loading ? <Skeleton height={320} /> : null}
      {lecture.error ? (
        <>
          <EmptyState
            chouette="cherche"
            title={lecture.error}
            action={
              <Link className="btn btn--primary" to="/attestation">
                Vérifier un autre numéro
              </Link>
            }
          />
        </>
      ) : null}
      {a ? (
        <>
          {a.valide ? (
            <p className="attestation__verdict">
              <Chip tone="ok">Vérifiée par EduQuali</Chip>
            </p>
          ) : (
            <Banner tone="ko">Cette attestation a été retirée le {formatDate(a.retireeLe!)}.</Banner>
          )}
          <article className="attestation" aria-labelledby="attestation-titre">
            <header className="attestation__tete">
              <img src="/favicon.svg" alt="" width={32} height={32} />
              <span className="muted small">eduquali.com</span>
            </header>
            <h1 id="attestation-titre" className="attestation__titre">
              Attestation de formation
            </h1>
            <p className="muted">Décernée à</p>
            <p className="attestation__nom">{a.apprenant}</p>
            <p className="muted">pour la formation</p>
            <p className="attestation__formation">{a.titre}</p>
            {a.detail ? <p>{a.detail}</p> : null}
            <p className="attestation__emetteur">
              Délivrée par <strong>{a.etablissement.nom}</strong>
              {a.etablissement.ville ? `, ${a.etablissement.ville}` : ''}, le {formatDate(a.delivreeLe)}.
            </p>
            <footer className="attestation__pied">
              <span>N° {a.numero}</span>
              <span className="muted small">Vérifiable sur eduquali.com/attestation/{a.numero}</span>
            </footer>
          </article>
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button onClick={() => window.print()}>Imprimer</Button>
            {a.etablissement.id ? (
              <Link className="btn btn--ghost" to={`/etablissements/${a.etablissement.id}`}>
                Voir l’établissement
              </Link>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  )
}

function ChercherUnNumero() {
  const navigate = useNavigate()
  const [saisi, setSaisi] = useState('')
  const [erreur, setErreur] = useState<string>()
  return (
    <div className="screen screen--narrow stack stack--loose">
      <h1 className="page-title">Vérifier une attestation</h1>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const numero = saisi.trim().toUpperCase()
          if (!/^EQ-[0-9]{4}-[A-Z0-9]{6}$/.test(numero)) {
            setErreur('Le numéro a la forme EQ-2026-XXXXXX.')
            return
          }
          navigate(`/attestation/${numero}`)
        }}
      >
        <Field label="Numéro de l’attestation" error={erreur}>
          <TextInput
            value={saisi}
            onChange={(e) => setSaisi(e.target.value)}
            placeholder="EQ-2026-7K3M9P"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </Field>
        <Button type="submit">Vérifier</Button>
      </form>
    </div>
  )
}
