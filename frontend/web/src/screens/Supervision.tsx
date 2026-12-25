import { useState } from 'react'

import {
  serveurDisponible,
  supervision,
  type CompteTrouve,
  type FicheDeCompte,
  type NouveauCompte,
} from '../api/server'
import {
  AppBar,
  Banner,
  Button,
  Card,
  Dialogue,
  EmptyState,
  Field,
  Select,
  Skeleton,
  TextInput,
} from '../components/ui'
import { StatStrip } from '../components/kit'
import { useAsync } from '../lib/useAsync'
import { abonnementLabel, formatDate, institutionTypeLabel, roleLabel } from '../lib/format'

/**
 * La supervision : les totaux, et les listes derrière.
 *
 * --- Nombres ET listes, et ce que cela coûte ------------------------------
 *
 * La question a été posée : des nombres, ou des listes ? Les listes ont été
 * choisies, parce qu'un signalement ne se traite pas avec un total — il faut
 * pouvoir retrouver la personne dont on parle.
 *
 * Ce choix ouvre des données personnelles d'enfants à un écran de plus. Il
 * est donc tenu par trois choses, et pas par une : le rôle `ADMIN` vérifié à
 * chaque appel côté serveur, la **journalisation** de chaque liste ouverte —
 * qui, quand, laquelle — et une pagination à dix, parce qu'une liste qui
 * s'affiche d'un coup s'exporte d'un coup.
 *
 * Les totaux ne sont pas journalisés : compter n'est pas consulter, cet
 * écran se rafraîchit, et une trace qui se remplit à chaque coup d'œil noie
 * celles qui comptent.
 */
const LISTES: { clef: string; libelle: string }[] = [
  { clef: 'eleves', libelle: 'Élèves' },
  { clef: 'professeurs', libelle: 'Professeurs' },
  { clef: 'etablissements', libelle: 'Établissements' },
  { clef: 'groupes', libelle: 'Groupes' },
  { clef: 'cours', libelle: 'Cours vidéo' },
]

export function Supervision() {
  const totaux = useAsync(() => supervision.totaux(), [])
  const [ouverte, setOuverte] = useState<string>()
  const [page, setPage] = useState(1)

  const liste = useAsync(
    () => (ouverte ? supervision.liste(ouverte, page) : Promise.resolve(null)),
    [ouverte, page],
  )

  if (!serveurDisponible) {
    return (
      <>
        <AppBar title="Comptes" />
        <div className="screen">
          <Banner tone="attente">
            Cette page est indisponible pour le moment. Réessayez plus tard.
          </Banner>
        </div>
      </>
    )
  }

  const chiffres = Object.entries(totaux.data?.totaux ?? {})
  const corps = liste.data

  return (
    <>
      <AppBar title="Comptes" />
      <div className="screen stack stack--loose">
        <ChercherUnCompte />
        <CreerUnCompte />

        {totaux.loading ? (
          <Skeleton height={64} count={3} />
        ) : totaux.error ? (
          <Banner tone="attente">
            Les totaux n’ont pas pu être lus. Réessayez dans un instant.
          </Banner>
        ) : (
          /*
           * Le bandeau de chiffres du système, et non une métrique écrite ici.
           *
           * L'écran posait cinq `Card` avec un `fontSize: '1.4rem'` en ligne
           * — une taille qui n'est aucun pas de l'échelle — là où
           * `StatStrip` existe et tient déjà le rythme. Cinq cartes faisaient
           * aussi cinq objets à comparer pour une seule ligne de lecture.
           *
           * Un total manquant est dit, pas remplacé par zéro : « 0 élève »
           * ressemble à une plateforme vide.
           */
          <StatStrip
            plain
            stats={chiffres.map(([, t]) => ({
              value: t.total < 0 ? '—' : t.total,
              label: t.libelle,
            }))}
          />
        )}

        {/*
          * Des pastilles à bascule, et non cinq boutons principaux.
          *
          * L'écran posait cinq `Button variant="primary"` — cinq aplats de
          * violette sur une page, alors que la règle est un seul geste
          * principal par écran — et rien ne disait lequel était ouvert à qui
          * ne distingue pas les teintes. `aria-pressed` le dit.
          *
          * Ce n'est pas un `SegmentedToggle` : celui-ci garde toujours une
          * sélection, donc une liste s'ouvrirait au chargement. Or ouvrir une
          * liste est journalisé, parce qu'elle contient des données d'élèves.
          * On doit pouvoir tout refermer.
          */}
        <div className="tags" role="group" aria-label="La liste à consulter">
          {LISTES.map((l) => (
            <button
              key={l.clef}
              type="button"
              className="tag"
              aria-pressed={ouverte === l.clef}
              onClick={() => {
                setOuverte(ouverte === l.clef ? undefined : l.clef)
                setPage(1)
              }}
            >
              {l.libelle}
            </button>
          ))}
        </div>

        {ouverte ? (
          <>
            <p className="muted small">
              {/* Dit à l'écran, et pas seulement écrit dans le journal :
                  savoir qu'on laisse une trace change ce qu'on ouvre. */}
              Cette consultation est enregistrée à votre nom.
            </p>

            {liste.loading ? (
              <Skeleton height={48} count={5} />
            ) : !corps || corps.lignes.length === 0 ? (
              <EmptyState
                icon="user"
                title="Aucun compte dans cette liste"
                description="Elle se remplira dès la première inscription. Les autres listes sont peut-être renseignées."
              />
            ) : (
              <>
                <TableauDeLignes lignes={corps.lignes} />

                <div className="row" style={{ justifyContent: 'center' }}>
                  <Button
                    variant="ghost"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Précédent
                  </Button>
                  <span className="muted small">
                    {(page - 1) * corps.parPage + 1}–
                    {Math.min(page * corps.parPage, corps.total)} sur{' '}
                    {corps.total}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={page * corps.parPage >= corps.total}
                    onClick={() => setPage(page + 1)}
                  >
                    Suivant
                  </Button>
                </div>
              </>
            )}
          </>
        ) : null}
      </div>
    </>
  )
}

/**
 * Les lignes d'une liste de supervision, en tableau.
 *
 * =========================================================================
 * Pourquoi un tableau, et pourquoi ici seulement
 * =========================================================================
 *
 * Chaque enregistrement etait une carte, et ses colonnes une pile de paires
 * « clef — valeur ». Sur un ecran large, cela donne une carte pleine largeur
 * par enregistrement : pour comparer deux lignes, il faut les lire l'une
 * apres l'autre et retenir la premiere.
 *
 * Or c'est la seule page du site dont la donnee est reellement tabulaire —
 * des enregistrements qui portent tous les memes clefs, lus pour etre
 * compares. Un tableau est la forme attendue de cela sur un bureau, et
 * c'est pour cette raison qu'il n'apparait pas ailleurs : les listes de
 * cours ou de professeurs sont des fiches qu'on choisit, pas des lignes
 * qu'on compare.
 *
 * --- Les colonnes viennent de la donnee -------------------------------
 *
 * Les clefs ne sont pas connues d'avance : le serveur rend ce qu'il veut
 * selon la liste ouverte. On prend donc l'union des clefs, dans l'ordre ou
 * elles apparaissent, et une clef compte des qu'**une** ligne en porte une
 * valeur affichable — sinon une valeur absente sur la premiere ligne
 * supprimerait la colonne pour toutes les autres.
 *
 * Les objets et les tableaux sont ecartes : `[object Object]` dans une
 * cellule n'apprend rien, et cette page sert a lire.
 */
function TableauDeLignes({ lignes }: { lignes: Record<string, unknown>[] }) {
  const affichable = (v: unknown) => v !== null && typeof v !== 'object'

  const colonnes: string[] = []
  for (const ligne of lignes) {
    for (const [clef, valeur] of Object.entries(ligne)) {
      if (affichable(valeur) && !colonnes.includes(clef)) colonnes.push(clef)
    }
  }

  return (
    /*
     * Le defilement horizontal vit sur l'enveloppe, et non sur la page : un
     * tableau de douze colonnes ne rentre pas dans un telephone, et c'est le
     * tableau qui doit glisser, pas tout l'ecran.
     *
     * Pas de requete de largeur pour cela — le depot n'en autorise que deux
     * (600 et 1024), et un debordement se gere sans en ajouter une.
     */
    <div className="tableau">
      <table>
        <thead>
          <tr>
            {colonnes.map((clef) => (
              <th key={clef} scope="col">
                {clef}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne, rang) => (
            <tr key={String(ligne.id ?? rang)}>
              {colonnes.map((clef) => (
                <td key={clef}>
                  {/* Une cellule vide se dit par un tiret : une case blanche
                      se lit comme un defaut d'affichage. */}
                  {affichable(ligne[clef]) ? String(ligne[clef]) : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}


/**
 * Chercher un compte, et agir dessus.
 *
 * --- Pourquoi en tête de l'écran ---------------------------------------
 *
 * C'est le geste le plus fréquent de cet écran : quelqu'un appelle, donne
 * un numéro, et il faut le retrouver. Les listes en dessous répondent à
 * une autre question — « combien y en a-t-il » — qu'on se pose moins
 * souvent.
 *
 * --- Ce qui est montré, et ce qui ne l'est pas -------------------------
 *
 * La recherche rend le minimum pour reconnaître quelqu'un. La fiche, elle,
 * réunit ce qui est éparpillé : un compte peut être élève ET professeur, et
 * les listes séparées ne le montrent pas — on cherche dans l'une, on ne
 * trouve pas, on conclut que la personne n'existe pas.
 */
function ChercherUnCompte() {
  const [q, setQ] = useState('')
  const [resultats, setResultats] = useState<CompteTrouve[]>()
  const [erreur, setErreur] = useState<string>()
  const [occupe, setOccupe] = useState(false)
  const [ouvert, setOuvert] = useState<string>()
  const [supprime, setSupprime] = useState<string>()
  const [restes, setRestes] = useState(false)

  const chercher = async (event: React.FormEvent) => {
    event.preventDefault()
    setOccupe(true)
    setErreur(undefined)
    setOuvert(undefined)
    setSupprime(undefined)
    try {
      const { comptes } = await supervision.chercher(q.trim())
      setResultats(comptes)
    } catch (cause) {
      setResultats(undefined)
      setErreur(
        cause instanceof Error ? cause.message : 'La recherche n’a pas abouti. Réessayez.',
      )
    } finally {
      setOccupe(false)
    }
  }

  return (
    <Card>
      {/*
        Le formulaire s'arrête à son bouton (23/12). Les résultats et la fiche
        y vivaient aussi : dès qu'une fiche a porté ses propres formulaires
        (modifier, supprimer), ils se sont trouvés imbriqués dans celui-ci, et
        « Enregistrer » rechargeait la page sans rien envoyer.
      */}
      <div className="stack">
        <form className="stack" onSubmit={chercher}>
          <Field
            label="Chercher un compte"
            hint="Un numéro, un prénom ou un nom. Deux caractères au minimum."
          >
            <TextInput
              value={q}
              maxLength={60}
              placeholder="620 12 12 12, ou Mariama"
              onChange={(e) => setQ(e.target.value)}
            />
          </Field>

          <Button type="submit" disabled={occupe || q.trim().length < 2}
            occupe={occupe}
            libelleOccupe="Recherche…"
          >
            Chercher
          </Button>
        </form>

        {erreur ? <Banner tone="attente">{erreur}</Banner> : null}

        {supprime ? <Banner tone="violette">{supprime} est supprimé.</Banner> : null}
        {/* Le compte est parti, pas tout ce qui lui était attaché (24/12) : on le dit, et à qui le dire. */}
        {supprime && restes ? (
          <Banner tone="attente">
            Une partie de ses fichiers n’a pas pu être retirée. Elle est notée pour être purgée : prévenez l’équipe technique.
          </Banner>
        ) : null}

        {resultats?.length === 0 && !supprime ? (
          <Banner tone="neutre">
            Aucun compte ne correspond. Un numéro se cherche sur ses chiffres,
            avec ou sans espaces.
          </Banner>
        ) : null}

        {resultats?.map((compte) => (
          <div className="stack stack--tight" key={compte.id}>
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() =>
                setOuvert(ouvert === compte.id ? undefined : compte.id)
              }
            >
              <span className="row row--between">
                <span>
                  <strong>{compte.nom || 'Sans nom'}</strong>{' '}
                  <span className="muted small">{compte.phone}</span>
                </span>
                <span className="muted small">
                  {roleLabel(compte.role)}
                  {/* L'état se dit avec un mot : une ligne grise sans
                      raison se lit comme une panne. */}
                  {compte.suspendu ? ' · Suspendu' : ''}
                </span>
              </span>
            </button>

            {ouvert === compte.id ? (
              <Fiche
                id={compte.id}
                // La ligne au-dessus de la fiche dit la même chose qu'elle.
                onModifie={(nom, phone) =>
                  setResultats((liste) =>
                    liste?.map((ligne) => (ligne.id === compte.id ? { ...ligne, nom, phone } : ligne)),
                  )
                }
                onSupprime={(desRestes) => {
                  setResultats((liste) => liste?.filter((ligne) => ligne.id !== compte.id))
                  setOuvert(undefined)
                  setSupprime(compte.nom || compte.phone || 'Le compte')
                  setRestes(desRestes)
                }}
              />
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  )
}

/** La fiche d'un compte, et les gestes qu'on y fait. Partagée avec les fiches du panneau (25/12). */
export function Fiche({
  id,
  onModifie,
  onSupprime,
}: {
  id: string
  onModifie: (nom: string, phone: string) => void
  onSupprime: (desRestes: boolean) => void
}) {
  const [fiche, setFiche] = useState<FicheDeCompte>()
  const [erreur, setErreur] = useState<string>()
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState(false)

  const charge = useAsync(() => supervision.compte(id), [id])
  const vue = fiche ?? charge.data

  const basculer = async () => {
    if (!vue) return
    setOccupe(true)
    setErreur(undefined)
    try {
      await supervision.suspendre(id, !vue.suspendu, motif.trim() || undefined)
      setFiche({ ...vue, suspendu: !vue.suspendu })
      setMotif('')
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'La modification n’a pas pu être enregistrée.',
      )
    } finally {
      setOccupe(false)
    }
  }

  if (charge.loading) return <Skeleton height={120} />
  if (!vue) {
    return <Banner tone="attente">Cette fiche n’a pas pu être lue.</Banner>
  }

  return (
    <Card>
      <div className="stack stack--tight">
        <span className="muted small">
          Compte créé le {formatDate(vue.creeLe)} · abonnement {abonnementLabel(vue.formule)}
          {vue.formuleFinitLe
            ? ` jusqu’au ${formatDate(vue.formuleFinitLe)}`
            : ''}
        </span>

        {/* Les deux fiches, et non l'une ou l'autre : c'est tout l'intérêt
            de cet écran. */}
        {vue.eleve ? (
          <span className="small">
            Élève · {vue.eleve.niveau ?? 'classe non renseignée'}
            {vue.eleve.ecole ? ` · ${vue.eleve.ecole}` : ''} ·{' '}
            {vue.achatsPayes} cours payé{vue.achatsPayes === 1 ? '' : 's'} ·{' '}
            {vue.placesConfirmees} place
            {vue.placesConfirmees === 1 ? '' : 's'}
          </span>
        ) : null}

        {vue.professeur ? (
          <span className="small">
            Professeur · {vue.professeur.titre ?? 'sans titre'}
            {vue.professeur.ville ? ` · ${vue.professeur.ville}` : ''}
          </span>
        ) : null}

        {vue.etablissement ? (
          <span className="small">
            Établissement · {vue.etablissement.nom} · {institutionTypeLabel(vue.etablissement.type)}
            {vue.etablissement.ville ? ` · ${vue.etablissement.ville}` : ''}
          </span>
        ) : null}

        {!vue.eleve && !vue.professeur && !vue.etablissement ? (
          <span className="muted small">
            Ce compte n’a ni fiche élève, ni fiche professeur, ni établissement.
          </span>
        ) : null}

        {/*
          Le motif n'est demandé que pour suspendre.

          Une suspension sans raison écrite est une suspension que personne
          ne sait lever : six mois plus tard, on retrouve un compte fermé et
          plus personne ne se rappelle pourquoi. Le motif part dans le
          journal d'audit avec l'appel.

          Réactiver n'en demande pas : on rouvre une porte, on ne la ferme
          pas.
        */}
        {!vue.suspendu ? (
          <Field label="Pourquoi" hint="Écrit dans le journal, obligatoire.">
            <TextInput
              value={motif}
              maxLength={500}
              placeholder="Signalé par trois familles pour harcèlement."
              onChange={(e) => setMotif(e.target.value)}
            />
          </Field>
        ) : null}

        {erreur ? <Banner tone="attente">{erreur}</Banner> : null}

        <Button
          variant={vue.suspendu ? 'quiet' : 'ghost'}
          disabled={occupe || (!vue.suspendu && motif.trim().length === 0)}
          onClick={basculer}
        >
          {occupe
            ? 'Enregistrement…'
            : vue.suspendu
              ? 'Réactiver ce compte'
              : 'Suspendre ce compte'}
        </Button>

        {vue.suspendu ? null : <MotDePasseProvisoire id={id} />}

        {/* Un compte de l'équipe ne se modifie ni ne se supprime d'ici : le
            serveur le refuse, l'écran ne le propose pas. */}
        {vue.role === 'ADMIN' ? null : (
          <>
            <ModifierLeCompte
              compte={vue}
              onModifie={(rendu) => {
                setFiche({ ...vue, ...rendu })
                onModifie(rendu.nom, rendu.phone)
              }}
            />
            <SupprimerLeCompte compte={vue} onSupprime={onSupprime} />
          </>
        )}
      </div>
    </Card>
  )
}

const ROLES_CREABLES: { code: NouveauCompte['role']; mot: string }[] = [
  { code: 'STUDENT', mot: 'Élève' },
  { code: 'TEACHER', mot: 'Professeur' },
  { code: 'INSTITUTION', mot: 'Établissement' },
]

const TYPES_D_ETABLISSEMENT = ['SCHOOL', 'HIGH_SCHOOL', 'UNIVERSITY', 'INSTITUTE', 'TRAINING_CENTER', 'OTHER']

const MOTIF_MIN = 10

/** Neuf chiffres, avec ou sans indicatif : ce que le serveur gardera. */
const chiffresDuNumero = (saisi: string) => {
  const chiffres = saisi.replace(/\D/g, '')
  return chiffres.length > 9 && chiffres.startsWith('224') ? chiffres.slice(3) : chiffres
}

/**
 * Créer un compte (23/12) : un élève, un professeur ou un établissement.
 *
 * Pour une inscription prise au téléphone. Le mot de passe est provisoire et
 * s'affiche une fois : il se dicte, la personne le change depuis son profil.
 * Un compte de l'équipe ne se crée pas ici.
 */
function CreerUnCompte() {
  const [ouvert, setOuvert] = useState(false)
  const [role, setRole] = useState<NouveauCompte['role']>('STUDENT')
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [numero, setNumero] = useState('')
  const [ville, setVille] = useState('')
  const [etablissement, setEtablissement] = useState('')
  const [type, setType] = useState('SCHOOL')
  const [cree, setCree] = useState<{ identifiant: string; motDePasse: string }>()
  const [erreur, setErreur] = useState<string>()
  const [occupe, setOccupe] = useState(false)

  const fermer = () => {
    setOuvert(false)
    setPrenom('')
    setNom('')
    setNumero('')
    setVille('')
    setEtablissement('')
    setCree(undefined)
    setErreur(undefined)
  }

  const ecole = role === 'INSTITUTION'
  const incomplet =
    prenom.trim() === ''
    || nom.trim() === ''
    || chiffresDuNumero(numero).length !== 9
    || (ecole && etablissement.trim() === '')

  const creer = async (event: React.FormEvent) => {
    event.preventDefault()
    setOccupe(true)
    setErreur(undefined)
    try {
      const rendu = await supervision.creer({
        role,
        prenom: prenom.trim(),
        nom: nom.trim(),
        numero,
        ...(ville.trim() ? { ville: ville.trim() } : {}),
        ...(ecole ? { etablissement: etablissement.trim(), type } : {}),
      })
      setCree({ identifiant: rendu.identifiant, motDePasse: rendu.motDePasse })
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le compte n’a pas pu être créé. Réessayez.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <>
      <div className="row-actions">
        <Button variant="ghost" onClick={() => setOuvert(true)}>
          Créer un compte
        </Button>
      </div>
      {ouvert ? (
        <Dialogue titre={cree ? 'Compte créé' : 'Créer un compte'} onFermer={fermer}>
          {cree ? (
            <>
              <p>
                Dictez ces identifiants maintenant : le mot de passe ne s’affichera plus. La personne le change
                ensuite depuis son profil.
              </p>
              <p className="small">Numéro de connexion</p>
              <p className="chiffre">{cree.identifiant}</p>
              <p className="small">Mot de passe provisoire</p>
              <p className="chiffre">{cree.motDePasse}</p>
              <Button block onClick={fermer}>
                C’est noté
              </Button>
            </>
          ) : (
            <form className="stack" onSubmit={creer}>
              <Field label="Type de compte">
                <Select value={role} onChange={(e) => setRole(e.target.value as NouveauCompte['role'])}>
                  {ROLES_CREABLES.map((choix) => (
                    <option key={choix.code} value={choix.code}>
                      {choix.mot}
                    </option>
                  ))}
                </Select>
              </Field>
              {ecole ? (
                <>
                  <Field label="Nom de l’établissement">
                    <TextInput value={etablissement} maxLength={120} onChange={(e) => setEtablissement(e.target.value)} />
                  </Field>
                  <Field label="Type d’établissement">
                    <Select value={type} onChange={(e) => setType(e.target.value)}>
                      {TYPES_D_ETABLISSEMENT.map((code) => (
                        <option key={code} value={code}>
                          {institutionTypeLabel(code)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </>
              ) : null}
              <Field label={ecole ? 'Prénom du responsable' : 'Prénom'}>
                <TextInput value={prenom} maxLength={60} onChange={(e) => setPrenom(e.target.value)} />
              </Field>
              <Field label={ecole ? 'Nom du responsable' : 'Nom'}>
                <TextInput value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} />
              </Field>
              <Field label="Numéro de téléphone" hint="Neuf chiffres. C’est son identifiant de connexion.">
                <TextInput
                  value={numero}
                  inputMode="tel"
                  maxLength={20}
                  placeholder="620 12 12 12"
                  onChange={(e) => setNumero(e.target.value)}
                />
              </Field>
              <Field label="Ville" hint="Facultatif.">
                <TextInput value={ville} maxLength={60} onChange={(e) => setVille(e.target.value)} />
              </Field>
              {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
              <Button type="submit" block disabled={incomplet} occupe={occupe} libelleOccupe="Création…">
                Créer le compte
              </Button>
            </form>
          )}
        </Dialogue>
      ) : null}
    </>
  )
}

/**
 * Modifier le prénom, le nom ou le numéro d'un compte.
 *
 * Le numéro est l'identifiant de connexion : le changer se motive, et le
 * motif part au journal avec le nom de l'opérateur.
 */
function ModifierLeCompte({
  compte,
  onModifie,
}: {
  compte: FicheDeCompte
  onModifie: (rendu: { nom: string; prenom: string; nomDeFamille: string; phone: string }) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [prenom, setPrenom] = useState(compte.prenom)
  const [nom, setNom] = useState(compte.nomDeFamille)
  const [numero, setNumero] = useState(compte.phone ?? '')
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string>()
  const [occupe, setOccupe] = useState(false)

  const ouvrir = () => {
    setPrenom(compte.prenom)
    setNom(compte.nomDeFamille)
    setNumero(compte.phone ?? '')
    setMotif('')
    setErreur(undefined)
    setOuvert(true)
  }

  const incomplet =
    prenom.trim() === ''
    || nom.trim() === ''
    || chiffresDuNumero(numero).length !== 9
    || motif.trim().length < MOTIF_MIN

  const enregistrer = async (event: React.FormEvent) => {
    event.preventDefault()
    setOccupe(true)
    setErreur(undefined)
    try {
      const rendu = await supervision.modifier(compte.id, {
        prenom: prenom.trim(),
        nom: nom.trim(),
        numero,
        motif: motif.trim(),
      })
      onModifie(rendu)
      setOuvert(false)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'La modification n’a pas pu être enregistrée.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <>
      <Button variant="ghost" onClick={ouvrir}>
        Modifier ce compte
      </Button>
      {ouvert ? (
        <Dialogue titre="Modifier ce compte" onFermer={() => setOuvert(false)}>
          <form className="stack" onSubmit={enregistrer}>
            <Field label="Prénom">
              <TextInput value={prenom} maxLength={60} onChange={(e) => setPrenom(e.target.value)} />
            </Field>
            <Field label="Nom">
              <TextInput value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} />
            </Field>
            <Field
              label="Numéro de téléphone"
              hint="C’est son identifiant de connexion. Son mot de passe ne change pas."
            >
              <TextInput value={numero} inputMode="tel" maxLength={20} onChange={(e) => setNumero(e.target.value)} />
            </Field>
            <Field label="Pourquoi" hint="Écrit dans le journal, avec votre nom. Dix caractères au moins.">
              <TextInput
                value={motif}
                maxLength={500}
                placeholder="Numéro mal saisi à l’inscription."
                onChange={(e) => setMotif(e.target.value)}
              />
            </Field>
            {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
            <Button type="submit" block disabled={incomplet} occupe={occupe} libelleOccupe="Enregistrement…">
              Enregistrer les modifications
            </Button>
          </form>
        </Dialogue>
      ) : null}
    </>
  )
}

/**
 * Supprimer un compte, pour de bon.
 *
 * Tout ce que le compte a créé part avec lui. Un compte qui porte des
 * paiements se suspend donc, il ne se supprime pas : l'écran le dit avant le
 * formulaire, et le serveur le refuse de toute façon. Le numéro se retape :
 * une ligne voisine ne se supprime pas d'un clic.
 */
function SupprimerLeCompte({ compte, onSupprime }: { compte: FicheDeCompte; onSupprime: (desRestes: boolean) => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string>()
  const [occupe, setOccupe] = useState(false)

  const fermer = () => {
    setOuvert(false)
    setConfirmation('')
    setMotif('')
    setErreur(undefined)
  }

  const numero = (compte.phone ?? '').replace(/\D/g, '')
  const confirme = numero !== '' && confirmation.replace(/\D/g, '') === numero

  const supprimer = async (event: React.FormEvent) => {
    event.preventDefault()
    setOccupe(true)
    setErreur(undefined)
    try {
      const rendu = await supervision.supprimer(compte.id, { confirmation, motif: motif.trim() })
      onSupprime((rendu.restes?.pieces ?? 0) + (rendu.restes?.etablissements ?? 0) > 0)
    } catch (cause) {
      setErreur(cause instanceof Error ? cause.message : 'Le compte n’a pas pu être supprimé.')
      setOccupe(false)
    }
  }

  return (
    <>
      <Button variant="quiet" onClick={() => setOuvert(true)}>
        Supprimer ce compte
      </Button>
      {ouvert ? (
        <Dialogue titre={`Supprimer le compte de ${compte.nom || compte.phone || 'cette personne'}`} onFermer={fermer}>
          {compte.porteDeLArgent !== false ? (
            <>
              <p>
                {compte.porteDeLArgent
                  ? 'Ce compte porte des paiements. Le supprimer les effacerait, avec les cours et les présences qui en dépendent.'
                  : 'Les paiements de ce compte n’ont pas pu être lus. Rien ne se supprime dans le doute.'}
              </p>
              <p>{compte.porteDeLArgent ? 'Suspendez-le depuis sa fiche.' : 'Rouvrez la fiche dans un instant.'}</p>
              <Button block onClick={fermer}>
                Revenir à la fiche
              </Button>
            </>
          ) : (
            <form className="stack" onSubmit={supprimer}>
              <p>Le compte, sa fiche et tout ce qu’il a créé sont effacés pour de bon. Rien ne se récupère.</p>
              <Field label="Retapez son numéro pour confirmer" hint={`Le numéro du compte : ${compte.phone ?? 'aucun'}.`}>
                <TextInput
                  value={confirmation}
                  inputMode="tel"
                  maxLength={20}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </Field>
              <Field label="Pourquoi" hint="Écrit dans le journal, avec votre nom. Dix caractères au moins.">
                <TextInput
                  value={motif}
                  maxLength={500}
                  placeholder="Compte ouvert deux fois par erreur."
                  onChange={(e) => setMotif(e.target.value)}
                />
              </Field>
              {erreur ? <Banner tone="ko">{erreur}</Banner> : null}
              <Button
                type="submit"
                block
                disabled={!confirme || motif.trim().length < MOTIF_MIN}
                occupe={occupe}
                libelleOccupe="Suppression…"
              >
                Supprimer définitivement ce compte
              </Button>
              <Button variant="ghost" block onClick={fermer} disabled={occupe}>
                Garder ce compte
              </Button>
            </form>
          )}
        </Dialogue>
      ) : null}
    </>
  )
}

/**
 * Remettre un mot de passe provisoire à quelqu'un qui appelle.
 *
 * Pour un compte sans adresse de secours. Le motif dit ce qui a été vérifié ;
 * il part au journal avec le nom de l'opérateur. Le mot de passe s'affiche
 * une fois : il n'est gardé nulle part.
 */
function MotDePasseProvisoire({ id }: { id: string }) {
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const [remis, setRemis] = useState<string>()
  const [erreur, setErreur] = useState<string>()
  const [occupe, setOccupe] = useState(false)

  const fermer = () => {
    setOuvert(false)
    setMotif('')
    setRemis(undefined)
    setErreur(undefined)
  }

  const remettre = async () => {
    setOccupe(true)
    setErreur(undefined)
    try {
      const { motDePasse } = await supervision.motDePasseProvisoire(id, motif.trim())
      setRemis(motDePasse)
    } catch (cause) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Le mot de passe n’a pas pu être créé. Réessayez.',
      )
    } finally {
      setOccupe(false)
    }
  }

  return (
    <>
      <Button variant="ghost" onClick={() => setOuvert(true)}>
        Remettre un mot de passe provisoire
      </Button>
      {ouvert ? (
        <Dialogue titre="Mot de passe provisoire" onFermer={fermer}>
          {remis ? (
            <>
              <p>
                Dictez-le maintenant, il ne s’affichera plus. La personne le
                change ensuite depuis son profil.
              </p>
              <p className="chiffre">{remis}</p>
              <Button block onClick={fermer}>
                C’est noté
              </Button>
            </>
          ) : (
            <>
              <Field
                label="Comment avez-vous vérifié son identité ?"
                hint="Écrit dans le journal, avec votre nom."
                error={erreur}
              >
                <TextInput
                  value={motif}
                  maxLength={500}
                  placeholder="A donné son école, sa classe et son dernier cours."
                  onChange={(e) => setMotif(e.target.value)}
                />
              </Field>
              <p className="small">
                Son mot de passe actuel cessera de fonctionner.
              </p>
              <Button
                block
                disabled={motif.trim().length < 10}
                occupe={occupe}
                libelleOccupe="Un instant…"
                onClick={remettre}
              >
                Créer le mot de passe
              </Button>
            </>
          )}
        </Dialogue>
      ) : null}
    </>
  )
}
