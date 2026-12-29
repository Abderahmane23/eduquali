import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ecole, type Attestation, type CahierDesPaiements, type MoyenDePaiement } from '../api/server'
import { PageHead, gnf } from '../components/kit'
import { TuileIcone } from '../components/Kpi'
import { Banner, Button, Card, Chip, Dialogue, EmptyState, Field, Select, Skeleton, TextInput } from '../components/ui'
import { lienCourriel, lienWhatsApp } from '../lib/contact'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'

/**
 * Les services aux établissements (29/12, lot 5) : les attestations, le
 * suivi des paiements des cabinets, l'IA et les labos sur mesure. Ce que
 * l'abonnement ne comprend pas se dit, avec le moyen d'en changer.
 */

const CHANGER_D_ABONNEMENT = (
  <Link className="btn btn--primary" to="/configuration" state={{ ouvrir: 'abonnement' }}>
    Changer d’abonnement
  </Link>
)

/* --- Les attestations -------------------------------------------------------- */

export function AttestationsDeLEtablissement() {
  const lecture = useAsync(() => ecole.attestations(), [])
  const [delivrer, setDelivrer] = useState(false)
  const [aRetirer, setARetirer] = useState<Attestation | null>(null)
  const [retrait, setRetrait] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const liste = lecture.data?.attestations ?? []

  const retirer = async () => {
    if (!aRetirer) return
    setRetrait(true)
    setErreur(undefined)
    try {
      await ecole.retirerAttestation(aRetirer.id)
      setARetirer(null)
      lecture.reload()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Le retrait n’a pas abouti.')
    } finally {
      setRetrait(false)
    }
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Attestations" />
      {lecture.loading ? <Skeleton height={56} count={3} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {lecture.data && !lecture.data.comprises ? (
        <EmptyState icon="shield" title="Les attestations sont comprises dans Pro et Ultime" action={CHANGER_D_ABONNEMENT} />
      ) : null}

      {lecture.data?.comprises ? (
        <>
          <p className="muted small">Chaque attestation porte un numéro que tout employeur vérifie sur eduquali.com.</p>
          <div>
            <Button onClick={() => setDelivrer(true)}>Délivrer une attestation</Button>
          </div>
          {liste.length === 0 ? (
            <EmptyState
              icon="shield"
              title="Aucune attestation délivrée"
              action={<Button onClick={() => setDelivrer(true)}>Délivrer une attestation</Button>}
            />
          ) : null}
          {liste.map((a) => (
            <Card key={a.id}>
              <div className="ligne-service">
                <span className="stack stack--tight" style={{ minWidth: 0 }}>
                  <strong>{a.apprenant}</strong>
                  <span className="muted small">
                    {[a.titre, `n° ${a.numero}`, `le ${formatDate(a.delivreeLe)}`].join(' · ')}
                  </span>
                </span>
                <span className="ligne-service__gestes">
                  <Chip tone={a.retireeLe ? 'ko' : 'ok'}>{a.retireeLe ? 'Retirée' : 'Valide'}</Chip>
                  <Link className="btn btn--ghost" to={`/attestation/${a.numero}`}>
                    Imprimer
                  </Link>
                  {a.retireeLe ? null : (
                    <Button variant="quiet" onClick={() => setARetirer(a)}>
                      Retirer
                    </Button>
                  )}
                </span>
              </div>
            </Card>
          ))}
        </>
      ) : null}

      {delivrer ? (
        <DelivrerUneAttestation
          onFermer={() => setDelivrer(false)}
          onDelivree={() => {
            setDelivrer(false)
            lecture.reload()
          }}
        />
      ) : null}

      {aRetirer ? (
        <Dialogue titre="Retirer cette attestation ?" onFermer={() => setARetirer(null)}>
          <p>
            Celle de {aRetirer.apprenant}, n° {aRetirer.numero}. Sa vérification dira qu’elle a été retirée.
          </p>
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button occupe={retrait} libelleOccupe="Retrait…" onClick={() => void retirer()}>
              Retirer l’attestation
            </Button>
            <Button variant="ghost" onClick={() => setARetirer(null)}>
              La garder
            </Button>
          </div>
        </Dialogue>
      ) : null}
    </div>
  )
}

function DelivrerUneAttestation({ onFermer, onDelivree }: { onFermer: () => void; onDelivree: () => void }) {
  const eleves = useAsync(() => ecole.eleves(), [])
  const [inscriptionId, setInscriptionId] = useState('')
  const [titre, setTitre] = useState('')
  const [detail, setDetail] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const envoyer = async () => {
    setErreur(undefined)
    if (!inscriptionId || titre.trim().length < 3) {
      setErreur('Choisissez l’apprenant et écrivez l’intitulé de la formation.')
      return
    }
    setEnvoi(true)
    try {
      await ecole.delivrerAttestation({ inscriptionId, titre: titre.trim(), detail: detail.trim() || undefined })
      onDelivree()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'L’attestation n’a pas pu être délivrée.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre="Délivrer une attestation" onFermer={onFermer}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void envoyer()
        }}
      >
        <Field label="Apprenant">
          <Select value={inscriptionId} onChange={(e) => setInscriptionId(e.target.value)} required>
            <option value="">{eleves.loading ? 'Chargement…' : 'Choisir'}</option>
            {(eleves.data?.eleves ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.classe ? `${e.nom} · ${e.classe}` : e.nom}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Formation suivie">
          <TextInput value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={120} placeholder="Comptabilité générale" />
        </Field>
        <Field label="Précision" hint="Facultatif : durée, dates ou mention.">
          <TextInput value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={300} placeholder="120 heures, d’octobre à décembre 2026" />
        </Field>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <Button type="submit" occupe={envoi} libelleOccupe="Délivrance…">
          Délivrer l’attestation
        </Button>
      </form>
    </Dialogue>
  )
}

/* --- La page Services -------------------------------------------------------- */

export function ServicesDeLEtablissement() {
  const lecture = useAsync(() => ecole.services(), [])
  const s = lecture.data
  const nom = s?.etablissement || 'notre établissement'
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Services" />
      {lecture.loading ? <Skeleton height={96} count={3} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {s ? (
        <div className="services">
          {s.cabinet ? (
            <Card>
              <div className="service">
                <TuileIcone icone="wallet" ton="vert" />
                <h2 className="carte-titre">Paiements des apprenants</h2>
                <p>Notez ce que chaque apprenant doit et ce qu’il a versé. EduQuali n’encaisse rien.</p>
                {s.formule.paiements ? (
                  <Link className="btn btn--primary" to="/etablissement/paiements">
                    Ouvrir le cahier
                  </Link>
                ) : (
                  <>
                    <Chip tone="attente">Compris dans Pro et Ultime</Chip>
                    {CHANGER_D_ABONNEMENT}
                  </>
                )}
              </div>
            </Card>
          ) : null}
          <Card>
            <div className="service">
              <TuileIcone icone="sparkle" ton="violette" />
              <h2 className="carte-titre">Votre IA personnalisée</h2>
              <p>Confiez-nous vos cours et vos documents. Nous en faisons un assistant qui répond comme vos formateurs.</p>
              <a
                className="btn btn--primary"
                href={lienWhatsApp(`Bonjour, nous voulons une IA personnalisée pour ${nom}.`)}
                target="_blank"
                rel="noreferrer"
              >
                Contactez-nous
              </a>
              <a className="muted small" href={lienCourriel(`IA personnalisée — ${nom}`)}>
                ou par courriel
              </a>
            </div>
          </Card>
          <Card>
            <div className="service">
              <TuileIcone icone="flask" ton="jaune" />
              <h2 className="carte-titre">Vos labos personnalisés</h2>
              <p>Expliquez-nous les notions de vos formations. Nous construisons les labos et les plaçons dans vos cours.</p>
              {s.formule.labosPersonnalises > 0 ? (
                <Chip tone="ok">
                  {s.formule.labosPersonnalises} labo compris dans l’abonnement {s.formule.nom}
                </Chip>
              ) : null}
              <a
                className="btn btn--primary"
                href={lienWhatsApp(`Bonjour, nous voulons un labo personnalisé pour ${nom}.`)}
                target="_blank"
                rel="noreferrer"
              >
                Contactez-nous
              </a>
              <a className="muted small" href={lienCourriel(`Labo personnalisé — ${nom}`)}>
                ou par courriel
              </a>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  )
}

/* --- Le cahier des paiements (cabinets) -------------------------------------- */

const MOYENS: Record<MoyenDePaiement, string> = {
  ESPECES: 'Espèces',
  ORANGE_MONEY: 'Orange Money',
  MTN_MOMO: 'MTN MoMo',
  VIREMENT: 'Virement',
  AUTRE: 'Autre',
}

type ElevePaiement = CahierDesPaiements['eleves'][number]

export function PaiementsDesApprenants() {
  const lecture = useAsync(() => ecole.paiements(), [])
  const [versement, setVersement] = useState<string | null>(null)
  const [frais, setFrais] = useState<ElevePaiement | null>(null)
  const [cherche, setCherche] = useState('')
  const [erreur, setErreur] = useState<string>()
  const c = lecture.data
  const eleves = c?.eleves ?? []
  const filtre = cherche.trim().toLowerCase()
  const visibles = filtre ? eleves.filter((e) => `${e.nom} ${e.classe}`.toLowerCase().includes(filtre)) : eleves
  const du = eleves.reduce((n, e) => n + (e.duGnf ?? 0), 0)
  const paye = eleves.reduce((n, e) => n + e.payeGnf, 0)
  const reste = eleves.reduce((n, e) => n + (e.resteGnf ?? 0), 0)

  const effacer = async (id: string) => {
    setErreur(undefined)
    try {
      await ecole.effacerPaiement(id)
      lecture.reload()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'La suppression n’a pas abouti.')
    }
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title="Paiements des apprenants" />
      {lecture.loading ? <Skeleton height={56} count={4} /> : null}
      {lecture.error ? <Banner tone="ko">{lecture.error}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      {c && !c.compris ? (
        <EmptyState icon="wallet" title="Le suivi des paiements est compris dans Pro et Ultime" action={CHANGER_D_ABONNEMENT} />
      ) : null}

      {c?.compris && eleves.length === 0 ? (
        <EmptyState
          icon="users"
          title="Aucun apprenant pour l’instant"
          action={<Link className="btn btn--primary" to="/configuration">Ouvrir mes classes</Link>}
        />
      ) : null}

      {c?.compris && eleves.length > 0 ? (
        <>
          <div className="cahier__totaux">
            <span>
              <span className="muted small">À percevoir</span>
              <strong>{gnf(du)}</strong>
            </span>
            <span>
              <span className="muted small">Versé</span>
              <strong>{gnf(paye)}</strong>
            </span>
            <span>
              <span className="muted small">Reste</span>
              <strong>{gnf(reste)}</strong>
            </span>
          </div>
          <div>
            <Button onClick={() => setVersement('')}>Noter un versement</Button>
          </div>
          <TextInput
            value={cherche}
            onChange={(e) => setCherche(e.target.value)}
            placeholder="Chercher un apprenant ou une classe"
            aria-label="Chercher un apprenant"
          />
          <div className="lignes">
            {visibles.map((e) => (
              <div key={e.id} className="ligne-service ligne-service--ligne">
                <span className="stack stack--tight" style={{ minWidth: 0 }}>
                  <strong>{e.nom}</strong>
                  <span className="muted small">
                    {[
                      e.classe,
                      e.duGnf == null ? `${gnf(e.payeGnf)} versés` : `${gnf(e.payeGnf)} versés sur ${gnf(e.duGnf)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {e.resteGnf == null ? null : e.resteGnf === 0 ? (
                    <Chip tone="ok">Soldé</Chip>
                  ) : (
                    <Chip tone="attente">Reste {gnf(e.resteGnf)}</Chip>
                  )}
                </span>
                <span className="ligne-service__gestes">
                  <Button variant="ghost" onClick={() => setVersement(e.id)}>
                    Versement
                  </Button>
                  <Button variant="quiet" onClick={() => setFrais(e)}>
                    {e.duGnf == null ? 'Fixer le montant' : 'Montant'}
                  </Button>
                </span>
              </div>
            ))}
          </div>

          {c.paiements.length > 0 ? (
            <section className="stack">
              <h2 className="carte-titre">Derniers versements</h2>
              <div className="lignes">
                {c.paiements.slice(0, 30).map((p) => (
                  <div key={p.id} className="ligne-service ligne-service--ligne">
                    <span className="stack stack--tight" style={{ minWidth: 0 }}>
                      <strong>{p.apprenant}</strong>
                      <span className="muted small">
                        {[formatDate(p.payeLe), MOYENS[p.moyen], p.note].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="ligne-service__gestes">
                      <strong>{gnf(p.montantGnf)}</strong>
                      <Button variant="quiet" onClick={() => void effacer(p.id)}>
                        Effacer
                      </Button>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {versement !== null && c ? (
        <NoterUnVersement
          eleves={eleves}
          inscriptionId={versement}
          onFermer={() => setVersement(null)}
          onNote={() => {
            setVersement(null)
            lecture.reload()
          }}
        />
      ) : null}

      {frais ? (
        <FixerLeMontant
          eleve={frais}
          onFermer={() => setFrais(null)}
          onFixe={() => {
            setFrais(null)
            lecture.reload()
          }}
        />
      ) : null}
    </div>
  )
}

/** « 150 000 » ou « 150000 » : les chiffres seuls. */
const montantSaisi = (texte: string) => Number(texte.replace(/\D/g, '') || '0')

function NoterUnVersement({
  eleves,
  inscriptionId: initial,
  onFermer,
  onNote,
}: {
  eleves: readonly ElevePaiement[]
  inscriptionId: string
  onFermer: () => void
  onNote: () => void
}) {
  const [inscriptionId, setInscriptionId] = useState(initial)
  const [montant, setMontant] = useState('')
  const [payeLe, setPayeLe] = useState(() => new Date().toISOString().slice(0, 10))
  const [moyen, setMoyen] = useState<MoyenDePaiement>('ESPECES')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const envoyer = async () => {
    setErreur(undefined)
    const montantGnf = montantSaisi(montant)
    if (!inscriptionId || montantGnf < 1) {
      setErreur('Choisissez l’apprenant et écrivez le montant versé.')
      return
    }
    setEnvoi(true)
    try {
      await ecole.noterPaiement({ inscriptionId, montantGnf, payeLe, moyen, note: note.trim() || undefined })
      onNote()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Le versement n’a pas été noté.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre="Noter un versement" onFermer={onFermer}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void envoyer()
        }}
      >
        <Field label="Apprenant">
          <Select value={inscriptionId} onChange={(e) => setInscriptionId(e.target.value)} required>
            <option value="">Choisir</option>
            {eleves.map((e) => (
              <option key={e.id} value={e.id}>
                {e.classe ? `${e.nom} · ${e.classe}` : e.nom}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Montant versé (GNF)">
          <TextInput inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="150 000" />
        </Field>
        <Field label="Date">
          <TextInput type="date" value={payeLe} onChange={(e) => setPayeLe(e.target.value)} />
        </Field>
        <Field label="Moyen">
          <Select value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenDePaiement)}>
            {(Object.keys(MOYENS) as MoyenDePaiement[]).map((m) => (
              <option key={m} value={m}>
                {MOYENS[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note" hint="Facultatif : reçu, tranche, remarque.">
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        </Field>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <Button type="submit" occupe={envoi} libelleOccupe="Enregistrement…">
          Noter le versement
        </Button>
      </form>
    </Dialogue>
  )
}

function FixerLeMontant({ eleve, onFermer, onFixe }: { eleve: ElevePaiement; onFermer: () => void; onFixe: () => void }) {
  const [montant, setMontant] = useState(eleve.duGnf == null ? '' : String(eleve.duGnf))
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string>()

  const envoyer = async () => {
    setErreur(undefined)
    setEnvoi(true)
    try {
      await ecole.fixerFrais(eleve.id, montantSaisi(montant))
      onFixe()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Le montant n’a pas été enregistré.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialogue titre={`Formation de ${eleve.nom}`} onFermer={onFermer}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void envoyer()
        }}
      >
        <Field label="Montant de la formation (GNF)" hint="0 efface le montant.">
          <TextInput inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="1 200 000" />
        </Field>
        {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
        <Button type="submit" occupe={envoi} libelleOccupe="Enregistrement…">
          Enregistrer le montant
        </Button>
      </form>
    </Dialogue>
  )
}
