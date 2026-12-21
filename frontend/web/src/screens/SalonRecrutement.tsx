import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'

import { recrutement, serveurDisponible, type Salon } from '../api/server'
import { PageHead, RowItem, gnf } from '../components/kit'
import {
  Banner,
  Button,
  Chip,
  EmptyState,
  Field,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { relative } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { RecruterSelonLeRole } from '../components/ActionVide'
import { MotDeChouette } from '../components/Chouette'

/**
 * Le recrutement après « Retenir » (17/12).
 *
 * Sur le téléphone, ce parcours ne vivait que sur l'appareil de l'école : le
 * professeur ne voyait jamais le salon. Le serveur le porte désormais, et les
 * deux parties le suivent ici : messages, entretien, proposition, contrat
 * signé des deux noms, embauche. Les coordonnées restent masquées jusqu'à la
 * signature.
 */
const ETAPES: [string, string][] = [
  ['SHORTLISTED', 'Retenu'],
  ['INTERVIEW', 'Entretien'],
  ['OFFER_SENT', 'Proposition'],
  ['OFFER_ACCEPTED', 'Acceptée'],
  ['CONTRACT_SIGNED', 'Contrat signé'],
  ['HIRED', 'Embauché'],
]
const motEtape = (code: string) => ETAPES.find(([c]) => c === code)?.[1] ?? 'Candidature'

export function MesSalons() {
  const salons = useAsync(
    () => (serveurDisponible ? recrutement.salons() : Promise.resolve({ salons: [] })),
    [],
  )
  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title="Recrutements en cours" />
      {salons.loading ? <Skeleton height={64} count={3} /> : null}
      {salons.error ? <Banner tone="ko">{salons.error}</Banner> : null}
      {salons.data && salons.data.salons.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title="Aucun recrutement en cours"
          description="Un salon s’ouvre quand une école contacte un candidat retenu."
          action={<RecruterSelonLeRole />}
        />
      ) : null}
      {(salons.data?.salons ?? []).map((s) => (
        <Link key={s.id} className="block-link" to={`/recrutement/${s.id}`}>
          <RowItem icon="briefcase" title={`${s.poste} · ${s.avec}`} sub={`${motEtape(s.etape)} · ${relative(s.misAJour)}`} />
        </Link>
      ))}
    </div>
  )
}

export function SalonRecrutement() {
  const { id = '' } = useParams()
  const lecture = useAsync(() => recrutement.salon(id), [id])
  const [erreur, setErreur] = useState<string>()

  if (lecture.loading && !lecture.data) {
    return (
      <div className="screen">
        <Skeleton height={96} count={3} />
      </div>
    )
  }
  if (lecture.error || !lecture.data) {
    return (
      <div className="screen stack">
        <Banner tone="ko">{lecture.error ?? 'Salon introuvable.'}</Banner>
        <Link className="btn btn--ghost" to="/recrutement">
          Mes recrutements
        </Link>
      </div>
    )
  }

  const salon = lecture.data
  const ecole = salon.qui === 'ECOLE'
  const agir = async (geste: () => Promise<unknown>) => {
    setErreur(undefined)
    try {
      await geste()
      lecture.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Réessayez.')
    }
  }

  return (
    <div className="screen screen--narrow stack stack--loose">
      <PageHead title={salon.poste} />
      <p className="muted small">
        {ecole ? salon.professeur : salon.ecole} ·{' '}
        <Link to={ecole ? `/professeurs/${salon.teacherId}` : '/offres'}>
          {ecole ? 'voir la fiche' : 'voir les offres'}
        </Link>
      </p>
      <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
        {ETAPES.map(([code, mot]) => (
          <Chip key={code} tone={code === salon.etape ? 'violette' : undefined}>
            {mot}
          </Chip>
        ))}
      </div>
      {/* Le sommet du parcours, dit en haut (21/12) : il était au bas de la carte « Contrat ». */}
      {salon.etape === 'HIRED' ? (
        <MotDeChouette pose={ecole ? 'bravo' : 'fete'}>
          {ecole
            ? `L’embauche de ${salon.professeur} est confirmée.`
            : `Votre embauche chez ${salon.ecole} est confirmée.`}
        </MotDeChouette>
      ) : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}

      <Entretien salon={salon} ecole={ecole} agir={agir} />
      <Proposition salon={salon} ecole={ecole} agir={agir} />
      <Contrat salon={salon} ecole={ecole} agir={agir} />
      <Fil salon={salon} agir={agir} />
    </div>
  )
}

type Agir = (geste: () => Promise<unknown>) => Promise<void>

function Fil({ salon, agir }: { salon: Salon; agir: Agir }) {
  const [texte, setTexte] = useState('')
  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    if (!texte.trim()) return
    await agir(() => recrutement.ecrire(salon.id, texte.trim()))
    setTexte('')
  }
  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Messages</h2>
      {salon.messages.length === 0 ? (
        <p className="muted small">Personne n’a encore écrit.</p>
      ) : (
        salon.messages.map((m) => (
          <div key={m.id} className={`bubble${m.deMoi ? ' bubble--mine' : ''}`}>
            {m.texte}
            <span className="bubble__time">{relative(m.envoyeLe)}</span>
          </div>
        ))
      )}
      <form className="row" style={{ gap: 'var(--espace-2)' }} onSubmit={envoyer}>
        <TextInput value={texte} maxLength={2000} placeholder="Écrire…" aria-label="Votre message" onChange={(e) => setTexte(e.target.value)} />
        <Button type="submit" disabled={!texte.trim()}>
          Envoyer
        </Button>
      </form>
      <p className="faint micro">
        Les numéros et les courriels restent masqués jusqu’à la signature du contrat.
      </p>
    </section>
  )
}

function Entretien({ salon, ecole, agir }: { salon: Salon; ecole: boolean; agir: Agir }) {
  const [le, setLe] = useState('')
  const [mode, setMode] = useState<'ON_SITE' | 'ONLINE'>('ON_SITE')
  const [lieu, setLieu] = useState('')
  const dernier = salon.entretiens[salon.entretiens.length - 1]
  const statut = (s: string) => (s === 'ACCEPTED' ? 'Accepté' : s === 'DECLINED' ? 'Décliné' : 'Proposé')
  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Entretien</h2>
      {dernier ? (
        <p className="small">
          {new Date(dernier.le).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })} ·{' '}
          {dernier.mode === 'ONLINE' ? 'en ligne' : dernier.lieu ?? 'sur place'} · {statut(dernier.statut)}
        </p>
      ) : (
        <p className="muted small">Aucun entretien proposé.</p>
      )}
      {!ecole && dernier?.statut === 'PROPOSED' ? (
        <div className="row" style={{ gap: 'var(--espace-2)' }}>
          <Button onClick={() => agir(() => recrutement.repondreEntretien(dernier.id, true))}>Accepter</Button>
          <Button variant="ghost" onClick={() => agir(() => recrutement.repondreEntretien(dernier.id, false))}>
            Décliner
          </Button>
        </div>
      ) : null}
      {ecole ? (
        <div className="stack stack--tight">
          <Field label="Date et heure">
            <TextInput type="datetime-local" value={le} onChange={(e) => setLe(e.target.value)} />
          </Field>
          <Field label="Où">
            <Select value={mode} onChange={(e) => setMode(e.target.value as 'ON_SITE' | 'ONLINE')}>
              <option value="ON_SITE">Dans l’établissement</option>
              <option value="ONLINE">En ligne</option>
            </Select>
          </Field>
          <Field label={mode === 'ONLINE' ? 'Lien de la réunion' : 'Adresse (facultatif)'}>
            <TextInput value={lieu} maxLength={300} onChange={(e) => setLieu(e.target.value)} />
          </Field>
          <Button
            variant="ghost"
            disabled={!le}
            onClick={() =>
              agir(() =>
                recrutement.proposerEntretien(salon.id, {
                  scheduledAt: new Date(le).toISOString(),
                  mode,
                  ...(mode === 'ONLINE' ? { meetingLink: lieu || undefined } : { location: lieu || undefined }),
                }),
              )
            }
          >
            Proposer cet entretien
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function Proposition({ salon, ecole, agir }: { salon: Salon; ecole: boolean; agir: Agir }) {
  const p = salon.proposition
  const [poste, setPoste] = useState(salon.poste)
  const [type, setType] = useState('FIXED_TERM')
  const [salaire, setSalaire] = useState('')
  const [debut, setDebut] = useState('')
  const [duree, setDuree] = useState('')
  const [note, setNote] = useState('')
  const statut = (s: string) =>
    ({ SENT: 'En attente de réponse', ACCEPTED: 'Acceptée', DECLINED: 'Déclinée', CHANGES_REQUESTED: 'Modification demandée' })[s] ?? s
  const peutProposer = ecole && (!p || p.statut === 'CHANGES_REQUESTED' || p.statut === 'DECLINED')
  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Proposition</h2>
      {p ? (
        <div className="stack stack--tight small">
          <span>
            {p.poste} · {gnf(p.salaireMensuel)} par mois · à partir du{' '}
            {new Date(p.debut).toLocaleDateString('fr-FR')}
            {p.dureeMois ? ` · ${p.dureeMois} mois` : ''}
          </span>
          <Chip tone={p.statut === 'ACCEPTED' ? 'ok' : undefined}>{statut(p.statut)}</Chip>
          {p.demande ? <span className="muted">Demande : {p.demande}</span> : null}
        </div>
      ) : (
        <p className="muted small">Aucune proposition pour l’instant.</p>
      )}
      {!ecole && p?.statut === 'SENT' ? (
        <div className="stack stack--tight">
          <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
            <Button onClick={() => agir(() => recrutement.repondreProposition(p.id, 'ACCEPTED'))}>Accepter</Button>
            <Button variant="ghost" onClick={() => agir(() => recrutement.repondreProposition(p.id, 'DECLINED'))}>
              Décliner
            </Button>
          </div>
          <Field label="Demander une modification (facultatif)">
            <TextInput value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button
            variant="quiet"
            disabled={!note.trim()}
            onClick={() => agir(() => recrutement.repondreProposition(p.id, 'CHANGES_REQUESTED', note.trim()))}
          >
            Envoyer la demande
          </Button>
        </div>
      ) : null}
      {peutProposer ? (
        <div className="stack stack--tight">
          <Field label="Poste">
            <TextInput value={poste} maxLength={120} onChange={(e) => setPoste(e.target.value)} />
          </Field>
          <Field label="Contrat">
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="PERMANENT">CDI</option>
              <option value="FIXED_TERM">CDD</option>
              <option value="HOURLY">Vacation</option>
            </Select>
          </Field>
          <Field label="Salaire mensuel (GNF)">
            <TextInput type="number" inputMode="numeric" value={salaire} onChange={(e) => setSalaire(e.target.value)} />
          </Field>
          <Field label="Début">
            <TextInput type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
          </Field>
          {type === 'FIXED_TERM' ? (
            <Field label="Durée en mois">
              <TextInput type="number" inputMode="numeric" value={duree} onChange={(e) => setDuree(e.target.value)} />
            </Field>
          ) : null}
          <Button
            disabled={!poste.trim() || !salaire || !debut}
            onClick={() =>
              agir(() =>
                recrutement.proposer(salon.id, {
                  position: poste.trim(),
                  contractType: type,
                  monthlySalary: Number(salaire),
                  startDate: debut,
                  ...(duree ? { durationMonths: Number(duree) } : {}),
                }),
              )
            }
          >
            Envoyer la proposition
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function Contrat({ salon, ecole, agir }: { salon: Salon; ecole: boolean; agir: Agir }) {
  const c = salon.contrat
  const [nom, setNom] = useState('')
  const dejaSigne = c ? (ecole ? c.signeParLEcole : c.signeParLeProfesseur) : null
  return (
    <section className="card stack stack--tight">
      <h2 className="section-title">Contrat</h2>
      {!c ? (
        ecole && salon.proposition?.statut === 'ACCEPTED' ? (
          <Button onClick={() => agir(() => recrutement.preparerContrat(salon.id))}>Préparer le contrat</Button>
        ) : (
          <p className="muted small">Le contrat se prépare une fois la proposition acceptée.</p>
        )
      ) : (
        <>
          <pre className="small" style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }}>
            {c.texte}
          </pre>
          <p className="small">
            Établissement : {c.signeParLEcole ? `signé par ${c.signataireEcole ?? '—'}` : 'à signer'} ·
            Professeur : {c.signeParLeProfesseur ? `signé par ${c.signataireProfesseur ?? '—'}` : 'à signer'}
          </p>
          {dejaSigne ? null : (
            <div className="stack stack--tight">
              <Field label="Votre nom complet, pour signer">
                <TextInput value={nom} maxLength={120} onChange={(e) => setNom(e.target.value)} />
              </Field>
              <Button disabled={nom.trim().length < 3} onClick={() => agir(() => recrutement.signer(c.id, nom.trim()))}>
                Signer le contrat
              </Button>
            </div>
          )}
          {ecole && c.statut === 'SIGNED' && salon.etape !== 'HIRED' ? (
            <Button onClick={() => agir(() => recrutement.embaucher(salon.id))}>Confirmer l’embauche</Button>
          ) : null}
        </>
      )}
    </section>
  )
}

/** Les salons en cours, en tête des candidatures ; rien quand il n'y en a pas. */
export function SalonsEnCours() {
  const salons = useAsync(
    () => (serveurDisponible ? recrutement.salons().catch(() => ({ salons: [] })) : Promise.resolve({ salons: [] })),
    [],
  )
  const liste = salons.data?.salons ?? []
  if (liste.length === 0) return null
  return (
    <section className="stack stack--tight">
      <h2 className="section-title">Recrutements en cours</h2>
      {liste.map((s) => (
        <Link key={s.id} className="block-link" to={`/recrutement/${s.id}`}>
          <RowItem icon="briefcase" title={`${s.poste} · ${s.avec}`} sub={motEtape(s.etape)} />
        </Link>
      ))}
    </section>
  )
}
