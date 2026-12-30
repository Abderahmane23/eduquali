import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { api } from '../api'
import {
  panneau,
  dossiersAVerifier,
  type CoursDuPanneau,
  type DirectEnregistre,
  type DocumentDEcole,
  type DossierAVerifier,
  type EcoleAVerifier,
  type PieceDeDossier,
} from '../api/server'
import { PageHead, RowItem, SegmentedToggle, Statut } from '../components/kit'
import { Banner, Button, Card, Dialogue, Field, Select, Skeleton, TextInput } from '../components/ui'
import { formatDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { Fiche as FicheDuCompte } from '../screens/Supervision'
import { FenetreDeLaPiece } from './Dossiers'
import { FenetreDeDecision } from './Ecoles'

/**
 * Les fiches du panneau de l'équipe (25/12).
 *
 * Demandes du propriétaire :
 *
 *   * un professeur : ses informations, son dossier complet lisible et
 *     téléchargeable (pièces d'identité, diplômes, CV en PDF), sa photo, et
 *     de quoi le bloquer ou le modifier — on y arrive en touchant sa carte ;
 *   * un établissement : la même chose, et la vérification ne se fait
 *     qu'après lecture de ses documents ;
 *   * les élèves : leurs noms (pas d'identifiant), leur fiche complète, et de
 *     quoi les créer, modifier, supprimer, et changer leur mot de passe ;
 *   * les vidéos : les regarder, les valider pour publication, les modifier
 *     ou les supprimer ; les directs enregistrés y sont aussi.
 *
 * Les gestes sur un COMPTE (modifier le nom ou le numéro, bloquer, mot de
 * passe provisoire, supprimer) sont ceux de la fiche de compte, partagée.
 */

const NOMS_DES_PIECES: Record<string, string> = {
  ID_FRONT: 'Pièce d’identité, recto',
  ID_BACK: 'Pièce d’identité, verso',
  SELFIE: 'Photo du professeur',
  DIPLOMA: 'Diplôme',
  CV: 'CV',
}

const ETATS: Record<string, { mot: string; ton: 'ok' | 'ko' | 'attente' }> = {
  VERIFIED: { mot: 'Vérifié', ton: 'ok' },
  REJECTED: { mot: 'Refusé', ton: 'ko' },
  PENDING: { mot: 'À vérifier', ton: 'attente' },
  UPLOADED: { mot: 'À vérifier', ton: 'attente' },
  EN_REVUE: { mot: 'À valider', ton: 'attente' },
  PUBLISHED: { mot: 'Publié', ton: 'ok' },
  HIDDEN: { mot: 'Masqué', ton: 'ko' },
  DRAFT: { mot: 'Brouillon', ton: 'attente' },
  READY: { mot: 'Enregistrement prêt', ton: 'ok' },
  RECORDING: { mot: 'En cours d’enregistrement', ton: 'attente' },
  TRANSFERRING: { mot: 'En préparation', ton: 'attente' },
  FAILED: { mot: 'Enregistrement perdu', ton: 'ko' },
}
const etat = (code: string) => ETATS[code] ?? { mot: code, ton: 'attente' as const }

const taille = (octets: number | null) =>
  octets === null ? '' : octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} ko` : `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`

/** Ouvrir dans un onglet : un PDF ou une photo se lit, puis s'enregistre depuis le navigateur. */
async function telecharger(lien: () => Promise<{ url: string }>, setErreur: (m: string) => void) {
  // L'onglet s'ouvre tout de suite : ouvert après l'attente, le navigateur le bloquerait.
  const onglet = window.open('', '_blank')
  try {
    const { url } = await lien()
    if (onglet) onglet.location.href = url
    else window.location.href = url
  } catch (cause) {
    onglet?.close()
    setErreur(cause instanceof Error ? cause.message : 'Le document n’a pas pu être ouvert.')
  }
}

function Chargement({ etat: e, children }: { etat: { loading: boolean; error?: string; reload: () => void }; children: () => React.ReactNode }) {
  if (e.loading) return <Skeleton height={120} count={2} />
  if (e.error) {
    return (
      <Banner tone="ko">
        {e.error} <Button variant="ghost" onClick={e.reload}>Réessayer</Button>
      </Banner>
    )
  }
  return <>{children()}</>
}

/* --- Un professeur ---------------------------------------------------------- */

export function FicheProfesseur() {
  const { teacherId = '' } = useParams()
  const navigate = useNavigate()
  const fiche = useAsync(() => panneau.professeur(teacherId), [teacherId])
  const [piece, setPiece] = useState<PieceDeDossier>()
  const [message, setMessage] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  return (
    <div className="screen stack stack--loose">
      <PageHead title={fiche.data?.nom ?? 'Professeur'} sur="Dossiers" onBack={() => navigate('/dossiers')} />
      {message ? <Banner tone="violette">{message}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Chargement etat={fiche}>
        {() => {
          const p = fiche.data!
          const dossier: DossierAVerifier = { teacherId: p.teacherId, nom: p.nom, titre: p.titre, ville: p.ville, identite: p.identite, diplome: p.diplome, depuis: p.depuis, pieces: p.pieces }
          return (
            <>
              <Card>
                <div className="fiche-panneau__tete">
                  {p.photo ? <img className="fiche-panneau__photo" src={p.photo} alt={`Photo de ${p.nom}`} /> : <span className="fiche-panneau__photo fiche-panneau__photo--vide" aria-hidden="true" />}
                  <div className="stack stack--tight">
                    <strong className="carte-titre">{p.nom}</strong>
                    <span className="muted small">{[p.titre, p.ville, p.phone].filter(Boolean).join(' · ')}</span>
                    <span className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                      <Statut ton={etat(p.identite).ton}>Identité : {etat(p.identite).mot}</Statut>
                      <Statut ton={etat(p.diplome).ton}>Diplôme : {etat(p.diplome).mot}</Statut>
                      {p.suspendu ? <Statut ton="ko">Bloqué</Statut> : null}
                    </span>
                    <span className="faint micro">
                      Inscrit le {formatDate(p.depuis)} · {p.cours} cours vidéo · {p.directs} cours en direct
                    </span>
                  </div>
                </div>
              </Card>

              <section className="stack stack--tight">
                <h2 className="section-title">Le dossier</h2>
                {p.pieces.length === 0 ? <p className="muted">Aucune pièce déposée.</p> : null}
                {p.pieces.map((d) => (
                  <Card key={d.id}>
                    <div className="row row--between" style={{ flexWrap: 'wrap', gap: 'var(--espace-2)' }}>
                      <span className="stack stack--tight" style={{ gap: 0 }}>
                        <strong>{NOMS_DES_PIECES[d.type] ?? d.type}</strong>
                        <span className="faint micro">
                          {d.genre === 'pdf' ? 'PDF' : 'Photo'} {taille(d.sizeBytes)} · reçue le {formatDate(d.recueLe)}
                          {d.motif ? ` · refusée : ${d.motif}` : ''}
                        </span>
                      </span>
                      <span className="row" style={{ gap: 'var(--espace-2)' }}>
                        <Statut ton={etat(d.status).ton}>{etat(d.status).mot}</Statut>
                        <Button variant="ghost" onClick={() => setPiece(d)}>Lire</Button>
                        <Button variant="quiet" onClick={() => void telecharger(() => dossiersAVerifier.lien(d.id), setErreur)}>
                          Télécharger
                        </Button>
                      </span>
                    </div>
                  </Card>
                ))}
              </section>

              {p.diplomes.length > 0 ? (
                <section className="stack stack--tight">
                  <h2 className="section-title">Diplômes déclarés</h2>
                  {p.diplomes.map((d) => (
                    <RowItem
                      key={d.id}
                      icon="diploma"
                      title={`${d.type} · ${d.annee}`}
                      sub={[d.etablissement, d.domaine].filter(Boolean).join(' · ')}
                      end={<Statut ton={etat(d.status).ton}>{etat(d.status).mot}</Statut>}
                    />
                  ))}
                </section>
              ) : null}

              <section className="stack stack--tight">
                <h2 className="section-title">Son compte</h2>
                <FicheDuCompte id={p.userId} onModifie={() => fiche.reload()} onSupprime={() => navigate('/dossiers')} />
              </section>

              {piece ? (
                <FenetreDeLaPiece
                  dossier={dossier}
                  piece={piece}
                  onFermer={() => setPiece(undefined)}
                  onTranchee={(phrase) => {
                    setPiece(undefined)
                    setMessage(phrase)
                    fiche.reload()
                  }}
                />
              ) : null}
            </>
          )
        }}
      </Chargement>
    </div>
  )
}

/* --- Un établissement ------------------------------------------------------- */

const NOMS_DES_DOCUMENTS: Record<DocumentDEcole['type'], string> = {
  AGREMENT: 'Agrément du ministère',
  REGISTRE: 'Registre du commerce (RCCM)',
  IDENTITE_RESPONSABLE: 'Pièce d’identité du responsable',
  AUTRE: 'Autre document',
}

export function FicheEcole() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const fiche = useAsync(() => panneau.ecole(id), [id])
  const [lu, setLu] = useState<{ doc: DocumentDEcole; url: string; genre: 'image' | 'pdf' }>()
  const [decision, setDecision] = useState<'VERIFIED' | 'REJECTED'>()
  const [message, setMessage] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const lire = async (doc: DocumentDEcole) => {
    setErreur(undefined)
    try {
      const lien = await panneau.lienDocumentDEcole(doc.id)
      setLu({ doc, url: lien.url, genre: lien.genre })
      // Ouvert : il compte comme lu, côté serveur aussi.
      fiche.modifier((f) => f && { ...f, documents: f.documents.map((d) => (d.id === doc.id ? { ...d, ouvert: true } : d)) })
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le document n’a pas pu être ouvert.')
    }
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title={fiche.data?.nom ?? 'Établissement'} sur="Établissements" onBack={() => navigate('/ecoles')} />
      {message ? <Banner tone="violette">{message}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Chargement etat={fiche}>
        {() => {
          const e = fiche.data!
          const nonLus = e.documents.filter((d) => !d.ouvert).length
          const peutVerifier = e.documents.length > 0 && nonLus === 0
          const pourDecision = { id: e.id, nom: e.nom } as unknown as EcoleAVerifier
          return (
            <>
              <Card>
                <div className="fiche-panneau__tete">
                  {e.logo ? <img className="fiche-panneau__photo" src={e.logo} alt={`Logo de ${e.nom}`} /> : <span className="fiche-panneau__photo fiche-panneau__photo--vide" aria-hidden="true" />}
                  <div className="stack stack--tight">
                    <strong className="carte-titre">{e.nom}</strong>
                    <span className="muted small">{[e.ville, e.commune, e.adresse].filter(Boolean).join(' · ')}</span>
                    <span>
                      <Statut ton={etat(e.etat).ton}>{etat(e.etat).mot}</Statut>
                    </span>
                    <span className="faint micro">
                      Depuis le {formatDate(e.depuis)} · {e.classes} classe{e.classes > 1 ? 's' : ''} · {e.eleves} élève{e.eleves > 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
                <dl className="equipe__fiche">
                  {[
                    ['Responsable', e.responsable],
                    ['Téléphone', e.phone],
                    ['Courriel', e.email],
                    ['Site', e.site],
                  ].map(([mot, valeur]) =>
                    valeur ? (
                      <div key={mot}>
                        <dt>{mot}</dt>
                        <dd>{valeur}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
              </Card>

              <section className="stack stack--tight">
                <h2 className="section-title">Ses documents</h2>
                {e.documents.length === 0 ? (
                  <p className="muted">Aucun document déposé : l’établissement les ajoute depuis son tableau de bord.</p>
                ) : null}
                {e.documents.map((d) => (
                  <Card key={d.id}>
                    <div className="row row--between" style={{ flexWrap: 'wrap', gap: 'var(--espace-2)' }}>
                      <span className="stack stack--tight" style={{ gap: 0 }}>
                        <strong>{NOMS_DES_DOCUMENTS[d.type]}</strong>
                        <span className="faint micro">
                          {d.nom ?? ''} {taille(d.sizeBytes)} · reçu le {formatDate(d.recuLe)}
                        </span>
                      </span>
                      <span className="row" style={{ gap: 'var(--espace-2)' }}>
                        <Statut ton={d.ouvert ? 'ok' : 'attente'}>{d.ouvert ? 'Lu' : 'Non lu'}</Statut>
                        <Button variant="ghost" onClick={() => void lire(d)}>Lire</Button>
                        <Button variant="quiet" onClick={() => void telecharger(() => panneau.lienDocumentDEcole(d.id), setErreur)}>
                          Télécharger
                        </Button>
                      </span>
                    </div>
                  </Card>
                ))}
              </section>

              <Card>
                <div className="stack stack--tight">
                  {/* Vérifier, c'est avoir lu (0114) : le serveur refuse aussi. */}
                  <p className="small">
                    {e.documents.length === 0
                      ? 'Il pourra être vérifié quand il aura déposé ses documents.'
                      : nonLus > 0
                        ? `Lisez ${nonLus > 1 ? `les ${nonLus} documents non lus` : 'le document non lu'} avant de le vérifier.`
                        : 'Tous ses documents sont lus.'}
                  </p>
                  <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                    {e.etat !== 'VERIFIED' ? (
                      <Button disabled={!peutVerifier} onClick={() => setDecision('VERIFIED')}>Vérifier l’établissement</Button>
                    ) : null}
                    {e.etat !== 'REJECTED' ? (
                      <Button variant="ghost" onClick={() => setDecision('REJECTED')}>Refuser</Button>
                    ) : null}
                  </div>
                </div>
              </Card>

              {e.historique.length > 0 ? (
                <section className="stack stack--tight">
                  <h2 className="section-title">Décisions passées</h2>
                  {e.historique.map((h, i) => (
                    <RowItem key={i} title={`${etat(h.decision).mot} le ${formatDate(h.le)}`} sub={h.motif} />
                  ))}
                </section>
              ) : null}

              {e.proprietaire ? (
                <section className="stack stack--tight">
                  <h2 className="section-title">Le compte de l’établissement</h2>
                  <FicheDuCompte id={e.proprietaire.userId} onModifie={() => fiche.reload()} onSupprime={() => navigate('/ecoles')} />
                </section>
              ) : null}

              {lu ? (
                <Dialogue titre={NOMS_DES_DOCUMENTS[lu.doc.type]} onFermer={() => setLu(undefined)}>
                  {lu.genre === 'pdf' ? (
                    <iframe className="fiche-panneau__document" src={lu.url} title={NOMS_DES_DOCUMENTS[lu.doc.type]} />
                  ) : (
                    <img className="fiche-panneau__document" src={lu.url} alt={NOMS_DES_DOCUMENTS[lu.doc.type]} />
                  )}
                  <a className="btn btn--ghost" href={lu.url} target="_blank" rel="noreferrer">Ouvrir dans un onglet</a>
                </Dialogue>
              ) : null}

              {decision ? (
                <FenetreDeDecision
                  ecole={pourDecision}
                  decision={decision}
                  onFermer={() => setDecision(undefined)}
                  onTranchee={(phrase) => {
                    setDecision(undefined)
                    setMessage(phrase)
                    fiche.reload()
                  }}
                />
              ) : null}
            </>
          )
        }}
      </Chargement>
    </div>
  )
}

/* --- Les élèves ------------------------------------------------------------- */

export function Eleves() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [cherche, setCherche] = useState('')
  const [page, setPage] = useState(1)
  const liste = useAsync(() => panneau.eleves(cherche, page), [cherche, page])

  return (
    <div className="screen stack stack--loose">
      <PageHead
        title="Élèves"
        action={<Link className="btn btn--ghost" to="/comptes">Créer un compte élève</Link>}
      />
      <form
        className="row"
        style={{ gap: 'var(--espace-2)' }}
        onSubmit={(ev) => {
          ev.preventDefault()
          setPage(1)
          setCherche(q)
        }}
      >
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, prénom ou numéro" aria-label="Chercher un élève" maxLength={60} />
        <Button type="submit">Chercher</Button>
      </form>
      <Chargement etat={liste}>
        {() => {
          const d = liste.data!
          return (
            <>
              <p className="muted small">{d.total} élève{d.total > 1 ? 's' : ''}</p>
              {d.eleves.length === 0 ? <p className="muted">Aucun élève ne correspond.</p> : null}
              {d.eleves.map((e) => (
                <RowItem
                  key={e.userId}
                  icon="user"
                  title={e.nom}
                  sub={[e.phone, e.ville, `inscrit le ${formatDate(e.depuis)}`].filter(Boolean).join(' · ')}
                  end={e.suspendu ? <Statut ton="ko">Bloqué</Statut> : undefined}
                  onClick={() => navigate(`/eleves/${e.userId}`)}
                />
              ))}
              <div className="row" style={{ gap: 'var(--espace-2)' }}>
                {page > 1 ? <Button variant="ghost" onClick={() => setPage(page - 1)}>Page précédente</Button> : null}
                {page * d.parPage < d.total ? <Button variant="ghost" onClick={() => setPage(page + 1)}>Page suivante</Button> : null}
              </div>
            </>
          )
        }}
      </Chargement>
    </div>
  )
}

export function FicheEleve() {
  const { userId = '' } = useParams()
  const navigate = useNavigate()
  const fiche = useAsync(() => panneau.eleve(userId), [userId])
  const niveaux = useAsync(() => api.levels(), [])
  const [edition, setEdition] = useState<{ niveauId: string; ecole: string; ville: string }>()
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const enregistrer = async () => {
    if (!edition) return
    setOccupe(true)
    setErreur(undefined)
    try {
      await panneau.modifierEleve(userId, { niveauId: edition.niveauId || null, ecole: edition.ecole, ville: edition.ville })
      setEdition(undefined)
      setMessage('La scolarité de l’élève est enregistrée.')
      fiche.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La modification n’a pas pu être enregistrée.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title={fiche.data?.nom ?? 'Élève'} sur="Élèves" onBack={() => navigate('/eleves')} />
      {message ? <Banner tone="violette">{message}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Chargement etat={fiche}>
        {() => {
          const e = fiche.data!
          return (
            <>
              <Card>
                <dl className="equipe__fiche">
                  {[
                    ['Nom', e.nom],
                    ['Téléphone', e.phone],
                    ['Ville', [e.ville, e.commune].filter(Boolean).join(', ')],
                    ['Niveau', e.niveau],
                    ['École déclarée', e.ecole],
                    ['Classes', e.classes.map((k) => `${k.classe} · ${k.ecole}${k.inscrit ? '' : ' (invité)'}`).join(' ; ')],
                    ['Réponses aux quiz', String(e.reponsesDeQuiz)],
                    ['Points', String(e.points)],
                    ['Inscrit le', formatDate(e.depuis)],
                  ].map(([mot, valeur]) =>
                    valeur ? (
                      <div key={mot}>
                        <dt>{mot}</dt>
                        <dd>{valeur}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
                {e.suspendu ? <Statut ton="ko">Bloqué</Statut> : null}
              </Card>

              <section className="stack stack--tight">
                <h2 className="section-title">Sa scolarité</h2>
                {edition ? (
                  <Card>
                    <div className="stack">
                      <Field label="Niveau">
                        <Select value={edition.niveauId} onChange={(ev) => setEdition({ ...edition, niveauId: ev.target.value })}>
                          <option value="">Non précisé</option>
                          {(niveaux.data ?? []).map((n) => (
                            <option key={n.id} value={n.id}>{n.name}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="École">
                        <TextInput value={edition.ecole} maxLength={120} onChange={(ev) => setEdition({ ...edition, ecole: ev.target.value })} />
                      </Field>
                      <Field label="Ville">
                        <TextInput value={edition.ville} maxLength={80} onChange={(ev) => setEdition({ ...edition, ville: ev.target.value })} />
                      </Field>
                      <div className="row" style={{ gap: 'var(--espace-2)' }}>
                        <Button onClick={() => void enregistrer()} occupe={occupe} libelleOccupe="Enregistrement…">Enregistrer</Button>
                        <Button variant="ghost" onClick={() => setEdition(undefined)} disabled={occupe}>Annuler</Button>
                      </div>
                    </div>
                  </Card>
                ) : (
                  <div>
                    <Button variant="ghost" onClick={() => setEdition({ niveauId: e.niveauId ?? '', ecole: e.ecole ?? '', ville: e.ville ?? '' })}>
                      Modifier sa scolarité
                    </Button>
                  </div>
                )}
              </section>

              <section className="stack stack--tight">
                {/* Le nom, le numéro, le blocage, le mot de passe, la suppression. */}
                <h2 className="section-title">Son compte</h2>
                <FicheDuCompte id={e.userId} onModifie={() => fiche.reload()} onSupprime={() => navigate('/eleves')} />
              </section>
            </>
          )
        }}
      </Chargement>
    </div>
  )
}

/* --- Les vidéos et les directs ---------------------------------------------- */

const ONGLETS_VIDEOS: { mot: string; etat: CoursDuPanneau['etat'] | 'DIRECTS' }[] = [
  { mot: 'À valider', etat: 'EN_REVUE' },
  { mot: 'Publiées', etat: 'PUBLISHED' },
  { mot: 'Masquées', etat: 'HIDDEN' },
  { mot: 'Brouillons', etat: 'DRAFT' },
  { mot: 'Directs', etat: 'DIRECTS' },
]

export function Videos() {
  const navigate = useNavigate()
  const [onglet, setOnglet] = useState(0)
  const choisi = ONGLETS_VIDEOS[onglet]!.etat
  const liste = useAsync<{ videos?: CoursDuPanneau[]; directs?: DirectEnregistre[] }>(
    () => (choisi === 'DIRECTS' ? panneau.directs() : panneau.videos(choisi)),
    [choisi],
  )
  return (
    <div className="screen stack stack--loose">
      <PageHead title="Vidéos" />
      <SegmentedToggle label="Quelles vidéos" labels={ONGLETS_VIDEOS.map((o) => o.mot)} selected={onglet} onSelect={setOnglet} />
      <Chargement etat={liste}>
        {() =>
          choisi === 'DIRECTS' ? (
            (liste.data?.directs ?? []).length === 0 ? (
              <p className="muted">Aucun direct enregistré pour l’instant.</p>
            ) : (
              <>
                {(liste.data?.directs ?? []).map((d) => (
                  <RowItem
                    key={d.id}
                    icon="play"
                    title={d.titre}
                    sub={`${d.professeur} · ${formatDate(d.le)} · ${d.minutes} min`}
                    end={<Statut ton={etat(d.etat).ton}>{etat(d.etat).mot}</Statut>}
                    onClick={() => navigate(`/videos/directs/${d.id}`)}
                  />
                ))}
              </>
            )
          ) : (liste.data?.videos ?? []).length === 0 ? (
            <p className="muted">{choisi === 'EN_REVUE' ? 'Aucune vidéo n’attend de validation.' : 'Aucune vidéo ici.'}</p>
          ) : (
            <>
              {(liste.data?.videos ?? []).map((v) => (
                <RowItem
                  key={v.id}
                  icon="play"
                  title={v.titre}
                  sub={`${v.professeur} · ${v.prix} GNF · ${v.achats} achat${v.achats > 1 ? 's' : ''} · ${formatDate(v.le)}`}
                  end={<Statut ton={etat(v.etat).ton}>{etat(v.etat).mot}</Statut>}
                  onClick={() => navigate(`/videos/${v.id}`)}
                />
              ))}
            </>
          )
        }
      </Chargement>
    </div>
  )
}

export function FicheVideo() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const fiche = useAsync(() => panneau.video(id), [id])
  const [geste, setGeste] = useState<'renvoyer' | 'masquer' | 'modifier' | 'supprimer'>()
  const [motif, setMotif] = useState('')
  const [titre, setTitre] = useState('')
  const [description, setDescription] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState<string>()
  const [erreur, setErreur] = useState<string>()

  const faire = async (action: () => Promise<unknown>, phrase: string, apres?: () => void) => {
    setOccupe(true)
    setErreur(undefined)
    try {
      await action()
      setMessage(phrase)
      setGeste(undefined)
      setMotif('')
      if (apres) apres()
      else fiche.reload()
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le geste n’a pas abouti.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div className="screen stack stack--loose">
      <PageHead title={fiche.data?.titre ?? 'Vidéo'} sur="Vidéos" onBack={() => navigate('/videos')} />
      {message ? <Banner tone="violette">{message}</Banner> : null}
      {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
      <Chargement etat={fiche}>
        {() => {
          const v = fiche.data!
          return (
            <>
              <Card>
                <div className="stack stack--tight">
                  <span className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                    <Statut ton={etat(v.etat).ton}>{etat(v.etat).mot}</Statut>
                    <span className="muted small">
                      Par <Link to={`/dossiers/${v.teacherId}`}>{v.professeur}</Link> · {v.prix} GNF · {v.achats} achat{v.achats > 1 ? 's' : ''}
                    </span>
                  </span>
                  {v.description ? <p className="small">{v.description}</p> : null}
                  {v.motif ? <p className="small">Renvoyé : {v.motif}</p> : null}
                </div>
              </Card>

              <section className="stack stack--tight">
                <h2 className="section-title">Ses vidéos</h2>
                {v.items.length === 0 ? <p className="muted">Aucune vidéo déposée.</p> : null}
                {v.items.map((item) => (
                  <Card key={item.id}>
                    <div className="stack stack--tight">
                      <strong>{item.titre}</strong>
                      <span className="faint micro">{[item.chapitre, item.minutes ? `${item.minutes} min` : null].filter(Boolean).join(' · ')}</span>
                      {item.lecture ? (
                        <div className="replay">
                          <iframe className="replay__cadre" src={item.lecture} title={item.titre} allow="accelerometer; gyroscope; encrypted-media; picture-in-picture;" allowFullScreen />
                        </div>
                      ) : (
                        <p className="muted small">{item.genre === 'VIDEO' ? (item.pret ? 'Lecture indisponible.' : 'Vidéo en préparation.') : 'Document ou lien.'}</p>
                      )}
                    </div>
                  </Card>
                ))}
              </section>

              <Card>
                <div className="stack">
                  <div className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                    {v.etat !== 'PUBLISHED' ? (
                      <Button occupe={occupe && !geste} onClick={() => void faire(() => panneau.deciderVideo(v.id, { decision: 'PUBLISHED' }), 'Le cours est publié. Le professeur est prévenu.')}>
                        Valider et publier
                      </Button>
                    ) : null}
                    <Button variant="ghost" onClick={() => setGeste('renvoyer')}>Renvoyer au professeur</Button>
                    {v.etat !== 'HIDDEN' ? <Button variant="ghost" onClick={() => setGeste('masquer')}>Masquer</Button> : null}
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setTitre(v.titre)
                        setDescription(v.description ?? '')
                        setGeste('modifier')
                      }}
                    >
                      Modifier
                    </Button>
                    <Button variant="quiet" onClick={() => setGeste('supprimer')}>Supprimer</Button>
                  </div>

                  {geste === 'renvoyer' || geste === 'masquer' ? (
                    <div className="stack stack--tight">
                      <Field label={geste === 'renvoyer' ? 'Ce que le professeur doit corriger' : 'Pourquoi le masquer'} hint="Le professeur le lira. 10 caractères au moins.">
                        <TextInput value={motif} maxLength={600} onChange={(ev) => setMotif(ev.target.value)} />
                      </Field>
                      <div className="row" style={{ gap: 'var(--espace-2)' }}>
                        <Button
                          disabled={motif.trim().length < 10}
                          occupe={occupe}
                          onClick={() =>
                            void faire(
                              () => panneau.deciderVideo(v.id, { decision: geste === 'renvoyer' ? 'DRAFT' : 'HIDDEN', motif: motif.trim() }),
                              geste === 'renvoyer' ? 'Le cours est renvoyé au professeur.' : 'Le cours est masqué.',
                            )
                          }
                        >
                          Confirmer
                        </Button>
                        <Button variant="ghost" onClick={() => setGeste(undefined)}>Annuler</Button>
                      </div>
                    </div>
                  ) : null}

                  {geste === 'modifier' ? (
                    <div className="stack stack--tight">
                      <Field label="Titre">
                        <TextInput value={titre} maxLength={120} onChange={(ev) => setTitre(ev.target.value)} />
                      </Field>
                      <Field label="Description">
                        <textarea className="field__input" rows={4} maxLength={4000} value={description} onChange={(ev) => setDescription(ev.target.value)} />
                      </Field>
                      <div className="row" style={{ gap: 'var(--espace-2)' }}>
                        <Button disabled={titre.trim().length < 3} occupe={occupe} onClick={() => void faire(() => panneau.modifierVideo(v.id, { titre: titre.trim(), description: description.trim() || null }), 'Le cours est modifié.')}>
                          Enregistrer
                        </Button>
                        <Button variant="ghost" onClick={() => setGeste(undefined)}>Annuler</Button>
                      </div>
                    </div>
                  ) : null}

                  {geste === 'supprimer' ? (
                    <div className="stack stack--tight">
                      <p className="small">Supprimer « {v.titre} » ? Un cours acheté ne se supprime pas : masquez-le.</p>
                      <div className="row" style={{ gap: 'var(--espace-2)' }}>
                        <Button occupe={occupe} onClick={() => void faire(() => panneau.supprimerVideo(v.id), 'Le cours est supprimé.', () => navigate('/videos'))}>
                          Supprimer le cours
                        </Button>
                        <Button variant="ghost" onClick={() => setGeste(undefined)}>Garder</Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </Card>
            </>
          )
        }}
      </Chargement>
    </div>
  )
}

export function FicheDirect() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const fiche = useAsync(() => panneau.direct(id), [id])
  return (
    <div className="screen stack stack--loose">
      <PageHead title={fiche.data?.titre ?? 'Direct enregistré'} sur="Vidéos · Directs" onBack={() => navigate('/videos')} />
      <Chargement etat={fiche}>
        {() => {
          const d = fiche.data!
          return (
            <Card>
              <div className="stack stack--tight">
                <span className="row" style={{ gap: 'var(--espace-2)', flexWrap: 'wrap' }}>
                  <Statut ton={etat(d.etat).ton}>{etat(d.etat).mot}</Statut>
                  <span className="muted small">{d.professeur} · {formatDate(d.le)} · {d.minutes} min</span>
                </span>
                {d.video ? (
                  <div className="replay">
                    <video className="replay__cadre" src={d.video} controls preload="none" playsInline title={d.titre} />
                  </div>
                ) : d.lecture ? (
                  <div className="replay">
                    <iframe className="replay__cadre" src={d.lecture} title={d.titre} allow="accelerometer; gyroscope; encrypted-media; picture-in-picture;" allowFullScreen />
                  </div>
                ) : (
                  <p className="muted">L’enregistrement n’est pas encore prêt à être regardé.</p>
                )}
              </div>
            </Card>
          )
        }}
      </Chargement>
    </div>
  )
}
